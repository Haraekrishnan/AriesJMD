'use client';
import { type InwardDestination } from '@/components/inventory/inward-item-names';
import { equipmentCategories } from '@/components/requests/transfer-item-label';
import { inwardRecordItemIds } from '@/components/inventory/inward-record-items';

import React, { createContext, useContext, ReactNode, useState, useEffect, useCallback, useMemo } from 'react';
import { rtdb } from '@/lib/rtdb';
import { get, ref, onValue, set, push, remove, update } from 'firebase/database';
import { useAuth } from './auth-provider';
import { useGeneral } from './general-provider';
import { useToast } from '@/hooks/use-toast';
import type { InwardOutwardRecord, InventoryItem, User } from '@/lib/types';
import { useInventory } from './inventory-provider';

type BatchItem = { name: string; serialNumber: string; destination?: InwardDestination; [field: string]: unknown };

function createInwardAsset(item: BatchItem, projectId: string, now: string,
  updates: Record<string, unknown>, destinations: Record<string, InwardDestination>) {
  const { destination, ...fields } = item;
  const collection = destination?.source || 'inventoryItems';
  const id = push(ref(rtdb, collection)).key!;
  const asset = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
  updates[`${collection}/${id}`] = {
    ...asset, projectId, lastUpdated: now, isArchived: false,
    status: asset.status || (destination ? (collection === 'mobileSims' ? 'Standby' : 'Idle') : 'In Store'),
    ...(collection === 'mobileSims' && { type: destination?.categoryId === 'sims' ? 'SIM' : 'Mobile' }),
  };
  if (destination) {
    destinations[id] = destination;
    if (!equipmentCategories.some(category => category.id === destination.categoryId)) {
      updates[`equipmentOrganization/assignments/${collection}:${id}`] = destination.categoryId;
    }
  }
  return id;
}

type InwardOutwardContextType = {
  inwardOutwardRecords: InwardOutwardRecord[];
  pendingFinalizationCount: number;
  batchCreateAndLogItems: (items: BatchItem[], source: string, projectId: string, additionalRemarks?: string) => Promise<number>;
  finalizeInwardPurchase: (recordId: string, itemsData: Omit<InventoryItem, 'id' | 'lastUpdated' | 'status' | 'isArchived'>[], additionalRemarks?: string) => Promise<boolean>;
  updateInwardOutwardRecord: (record: InwardOutwardRecord, itemsData: (Partial<InventoryItem> & { destination?: InwardDestination })[], projectId: string) => Promise<void>;
  deleteInwardOutwardRecord: (recordId: string) => Promise<void>;
  lockInwardOutwardRecord: (recordId: string) => Promise<void>;
  unlockInwardOutwardRecord: (recordId: string) => Promise<void>;
  createOutwardRecord: (items: { itemId: string; itemType: string; name: string, serialNumber: string, ariesId?: string | null, length?: string }[], destination: string, reason: string, additionalRemarks?: string) => Promise<void>;
};

const InwardOutwardContext = createContext<InwardOutwardContextType | undefined>(undefined);

const createDataListener = (
    path: string,
    setData: React.Dispatch<React.SetStateAction<Record<string, any>>>,
) => {
    const dbRef = ref(rtdb, path);
    const listener = onValue(dbRef, (snapshot) => {
        const data = snapshot.val() || {};
        const processedData = Object.keys(data).reduce((acc, key) => {
            acc[key] = { ...data[key], id: key };
            return acc;
        }, {} as Record<string, any>);
        setData(processedData);
    });
    return listener;
};

export function InwardOutwardProvider({ children }: { children: ReactNode }) {
  const { user, addActivityLog, can } = useAuth();
  const { projects } = useGeneral();
  const { toast } = useToast();
  const [inwardOutwardRecordsById, setInwardOutwardRecordsById] = useState<Record<string, InwardOutwardRecord>>({});
  const { inventoryItems } = useInventory();


  useEffect(() => {
    const listener = createDataListener('inwardOutwardRecords', setInwardOutwardRecordsById);
    return () => listener();
  }, []);
  
  const inwardOutwardRecords = useMemo(() => Object.values(inwardOutwardRecordsById), [inwardOutwardRecordsById]);

  const pendingFinalizationCount = useMemo(() => {
    if (!can.manage_inward_outward) return 0;
    return inwardOutwardRecords.filter(r => r.status === 'Pending Details' && inwardRecordItemIds(r, inventoryItems).length === 0).length;
  }, [inwardOutwardRecords, can.manage_inward_outward, inventoryItems]);

  const batchCreateAndLogItems = useCallback(async (itemsToCreate: BatchItem[], source: string, projectId: string, additionalRemarks?: string) => {
    if (!user) return 0;
    
    const updates: { [key: string]: any } = {};
    const now = new Date().toISOString();
    let totalQuantity = 0;
    const equipmentDestinations: Record<string, InwardDestination> = {};
    const createdItemIds: string[] = [];

    itemsToCreate.forEach(item => {
      createdItemIds.push(createInwardAsset(item, projectId, now, updates, equipmentDestinations));
      totalQuantity += 1;
    });

    if (totalQuantity > 0) {
      const newRecordRef = push(ref(rtdb, 'inwardOutwardRecords'));
      const record = {
        equipmentDestinations,
        type: 'Inward',
        quantity: totalQuantity,
        date: now,
        source: source,
        additionalRemarks: additionalRemarks?.trim() || '',
        userId: user.id,
        status: 'Completed',
        finalizedItemIds: createdItemIds,
        itemName: itemsToCreate.map(item => item.name).join(', '),
      };
      updates[`/inwardOutwardRecords/${newRecordRef.key}`] = record;
      
      try {
        await update(ref(rtdb), updates);
        addActivityLog(user.id, 'Batch Inward Created', `Logged ${totalQuantity} new items from source: ${source}`);
      } catch(error) {
        console.error(error);
        toast({ title: 'Error', description: 'Failed to create batch inward record.', variant: 'destructive' });
        throw error;
      }
    }
    return totalQuantity;
  }, [user, addActivityLog, projects, toast]);
  
  const finalizeInwardPurchase = useCallback(async (recordId: string, itemsData: Omit<InventoryItem, 'id' | 'lastUpdated' | 'status' | 'isArchived'>[], additionalRemarks?: string) => {
    if (!user) return false;
    const updates: { [key: string]: any } = {};
    const now = new Date().toISOString();
    const existingRecord = inwardOutwardRecordsById[recordId];
    if (!existingRecord || existingRecord.status!=='Pending Details' || existingRecord.isLocked || inwardRecordItemIds(existingRecord, inventoryItems).length) {
      toast({ title: 'Cannot finalize', description: 'This record is locked or already has inventory items. Use Edit for existing items.', variant: 'destructive' });
      return false;
    }
    const storeProject = projects.find(p => p.name === 'Store');
    const newFinalizedItemIds: string[] = [];

    itemsData.forEach(itemData => {
        const newRef = push(ref(rtdb, 'inventoryItems'));
        const newId = newRef.key!;
        updates[`/inventoryItems/${newId}`] = {
            ...Object.fromEntries(Object.entries(itemData).filter(([,v])=>v!==undefined)),
            isArchived: false,
            lastUpdated: now,
            status: 'In Store',
            projectId: storeProject?.id || projects[0]?.id,
        };
        newFinalizedItemIds.push(newId);
    });

    if (additionalRemarks !== undefined) updates[`inwardOutwardRecords/${recordId}/additionalRemarks`] = additionalRemarks.trim();
    updates[`inwardOutwardRecords/${recordId}/status`] = 'Completed';
    updates[`inwardOutwardRecords/${recordId}/finalizedItemIds`] = newFinalizedItemIds;
    updates[`inwardOutwardRecords/${recordId}/quantity`] = itemsData.length;

    try {
        const live=(await get(ref(rtdb,'inwardOutwardRecords/'+recordId))).val();
        if(!live||live.status!=='Pending Details'||live.isLocked||live.finalizedItemIds?.length||live.itemId||live.quantity!==existingRecord.quantity){
          toast({title:'Record changed. Refresh the register before continuing.',variant:'destructive'});
          return false;
        }
        const serials=new Set(inventoryItems.map(x=>x.serialNumber?.trim().toUpperCase()).filter(Boolean));
        for(const item of itemsData){
          const serial=item.serialNumber?.trim().toUpperCase();
          if(!serial||serials.has(serial)){
            toast({title:'Check serial numbers',description:'A serial number is blank, repeated or already in inventory. No items were created.',variant:'destructive'});
            return false;
          }
          serials.add(serial);
        }
        await update(ref(rtdb), updates);
        addActivityLog(user.id, 'Finalized Inward Purchase', `Record ID: ${recordId}`);
        toast({ title: 'Inward Record Finalized', description: `${itemsData.length} items have been created.` });
        return true;
    } catch(error) {
        console.error(error);
        toast({ title: 'Error', description: 'Failed to finalize inward record.', variant: 'destructive' });
        return false;
    }
  }, [user, addActivityLog, projects, toast, inwardOutwardRecordsById, inventoryItems]);
  
  const updateInwardOutwardRecord = useCallback(async (record: InwardOutwardRecord, itemsData: (Partial<InventoryItem> & { destination?: InwardDestination })[], projectId: string) => {
    if (!user) return;
    const updates: { [key: string]: any } = {};
    const now = new Date().toISOString();

    const originalRecord = inwardOutwardRecordsById[record.id];
    if (!originalRecord) return;
    if (originalRecord.isLocked) {
      toast({ title: "Record locked", description: "Unlock the record before editing.", variant: "destructive" });
      return;
    }
    
    const finalizedItemIds: string[] = [];

    const equipmentDestinations = { ...originalRecord.equipmentDestinations };
    for (const itemUpdate of itemsData) {
        const { id, destination: newDestination, ...updatePayload } = itemUpdate;

        const sanitizedPayload: { [key: string]: any } = {};
        for (const key in updatePayload) {
            const value = (updatePayload as any)[key];
            sanitizedPayload[key] = value === undefined ? null : value;
        }

        if (id && !id.startsWith('new-')) {
            const itemId = id;
            finalizedItemIds.push(itemId);
            const destination = originalRecord.equipmentDestinations?.[itemId];
            if (destination) {
                const changes = { ...sanitizedPayload, projectId, lastUpdated: now };
                for (const [key, value] of Object.entries(changes)) {
                    updates[`${destination.source}/${itemId}/${key}`] = value;
                }
                continue;
            }
            const itemPath = `inventoryItems/${itemId}`;
            const existingItemData = inventoryItems.find(i => i.id === itemId) || {};
            updates[itemPath] = {
                ...existingItemData,
                ...sanitizedPayload,
                projectId: projectId,
                lastUpdated: now,
            };
        } else {
            finalizedItemIds.push(createInwardAsset({
              ...sanitizedPayload, name: sanitizedPayload.name, serialNumber: sanitizedPayload.serialNumber,
              destination: newDestination,
            }, projectId, now, updates, equipmentDestinations));
        }
    }

    const updatedRecordData: Partial<InwardOutwardRecord> = {
        ...record,
        equipmentDestinations,
        finalizedItemIds,
        quantity: finalizedItemIds.length,
        itemName: itemsData.map(i => i.name).filter(Boolean).join(', '),
        status: 'Completed'
    };
    delete (updatedRecordData as any).id;

    updates[`inwardOutwardRecords/${record.id}`] = updatedRecordData;

    try {
        await update(ref(rtdb), updates);
        addActivityLog(user.id, "Updated Inward/Outward Record", `Record ID: ${record.id}`);
        toast({ title: 'Record and Items Updated' });
    } catch (error) {
        console.error(error);
        throw error;
    }
  }, [user, addActivityLog, inwardOutwardRecordsById, projects, toast, inventoryItems]);

  const deleteInwardOutwardRecord = useCallback(async (recordId: string) => {
    if (!user || user.role !== 'Admin') return;
    try {
        await remove(ref(rtdb, `inwardOutwardRecords/${recordId}`));
        toast({ title: 'Record Deleted', variant: 'destructive' });
        addActivityLog(user.id, 'Inward/Outward Record Deleted', `Record ID: ${recordId}`);
    } catch (error) {
        console.error(error);
        toast({ title: 'Error', description: 'Failed to delete record.', variant: 'destructive' });
    }
  }, [user, toast, addActivityLog]);

  const lockInwardOutwardRecord = useCallback(async (recordId: string) => {
    if (!user || !can.manage_inward_outward) {
        toast({ title: 'Permission Denied', variant: 'destructive' });
        return;
    }
    try {
        await update(ref(rtdb, `inwardOutwardRecords/${recordId}`), { isLocked: true });
        toast({ title: 'Record Locked' });
    } catch (error) {
        console.error(error);
        toast({ title: 'Error', description: 'Failed to lock the record.', variant: 'destructive' });
    }
  }, [user, can.manage_inward_outward, toast]);

  const unlockInwardOutwardRecord = useCallback(async (recordId: string) => {
      if (!user || user.role !== 'Admin') {
          toast({ title: 'Permission Denied', description: 'Only Admins can unlock records.', variant: 'destructive' });
          return;
      }
      try {
          await update(ref(rtdb, `inwardOutwardRecords/${recordId}`), { isLocked: false });
          toast({ title: 'Record Unlocked' });
      } catch (error) {
          console.error(error);
          toast({ title: 'Error', description: 'Failed to unlock the record.', variant: 'destructive' });
      }
  }, [user, toast]);

  const createOutwardRecord = useCallback(async (items: { itemId: string; itemType: string; name: string, serialNumber: string, ariesId?: string | null, length?: string }[], destination: string, reason: string, additionalRemarks?: string) => {
    if (!user) return;

    const updates: { [key: string]: any } = {};
    const now = new Date().toISOString();

    // 1. Create the outward record with snapshots of item details
    const newRecordRef = push(ref(rtdb, 'inwardOutwardRecords'));
    const record: Omit<InwardOutwardRecord, 'id'> = {
        type: 'Outward',
        quantity: items.length,
        date: now,
        source: `Moved to ${destination}`,
        remarks: reason,
        additionalRemarks: additionalRemarks?.trim() || '',
        userId: user.id,
        status: 'Completed',
        itemName: items.map(i => i.name).join(', '),
        finalizedItemIds: items.map(i => i.itemId),
        movedItemsDetails: items.map(i => ({
            name: i.name,
            serialNumber: i.serialNumber,
            length: i.length || '',
            ariesId: i.ariesId || null
        })),
    };
    updates[`/inwardOutwardRecords/${newRecordRef.key}`] = record;

    // 2. DELETE each inventory item from its collection as it's no longer part of THIS project fleet
    items.forEach(item => {
        let itemPathPrefix: string | null = null;
        switch (item.itemType) {
            case 'Inventory': itemPathPrefix = 'inventoryItems'; break;
            case 'UTMachine': itemPathPrefix = 'utMachines'; break;
            case 'DftMachine': itemPathPrefix = 'dftMachines'; break;
            case 'DigitalCamera': itemPathPrefix = 'digitalCameras'; break;
            case 'Anemometer': itemPathPrefix = 'anemometers'; break;
            case 'OtherEquipment': itemPathPrefix = 'otherEquipments'; break;
            case 'LaptopDesktop': itemPathPrefix = 'laptopsDesktops'; break;
            case 'MobileSim': itemPathPrefix = 'mobileSims'; break;
            case 'WeldingMachine': itemPathPrefix = 'weldingMachines'; break;
            case 'WalkieTalkie': itemPathPrefix = 'walkieTalkies'; break;
            case 'PneumaticDrillingMachine': itemPathPrefix = 'pneumaticDrillingMachines'; break;
            case 'PneumaticAngleGrinder': itemPathPrefix = 'pneumaticAngleGrinders'; break;
            case 'WiredDrillingMachine': itemPathPrefix = 'wiredDrillingMachines'; break;
            case 'CordlessDrillingMachine': itemPathPrefix = 'cordlessDrillingMachines'; break;
            case 'WiredAngleGrinder': itemPathPrefix = 'wiredAngleGrinders'; break;
            case 'CordlessAngleGrinder': itemPathPrefix = 'cordlessAngleGrinders'; break;
            case 'CordlessReciprocatingSaw': itemPathPrefix = 'cordlessReciprocatingSaws'; break;
        }
        
        if (itemPathPrefix) {
            updates[`/${itemPathPrefix}/${item.itemId}`] = null;
        }
    });

    try {
        await update(ref(rtdb), updates);
        addActivityLog(user.id, 'Created Outward Record & Removed Items', `Moved ${items.length} items to ${destination}. Items removed from active inventory.`);
        toast({ title: 'Outward Record Created', description: `${items.length} items moved and removed from active inventory.` });
    } catch (error) {
        console.error("Error creating outward record:", error);
        toast({ title: 'Error', description: 'Failed to complete outward transfer.', variant: 'destructive' });
    }
  }, [user, addActivityLog, toast]);

  const contextValue: InwardOutwardContextType = {
    inwardOutwardRecords,
    pendingFinalizationCount,
    batchCreateAndLogItems,
    finalizeInwardPurchase,
    updateInwardOutwardRecord,
    deleteInwardOutwardRecord,
    lockInwardOutwardRecord,
    unlockInwardOutwardRecord,
    createOutwardRecord,
  };

  return <InwardOutwardContext.Provider value={contextValue}>{children}</InwardOutwardContext.Provider>;
}

export const useInwardOutward = (): InwardOutwardContextType => {
  const context = useContext(InwardOutwardContext);
  if (context === undefined) {
    throw new Error('useInwardOutward must be used within an InwardOutwardProvider');
  }
  return context;
};
