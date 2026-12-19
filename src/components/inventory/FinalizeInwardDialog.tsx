'use client';
import { Textarea } from '@/components/ui/textarea';

import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Label } from '../ui/label';
import { PlusCircle, Trash2 } from 'lucide-react';
import { ScrollArea } from '../ui/scroll-area';
import { useMemo, useEffect } from 'react';
import { DatePickerInput } from '../ui/date-picker-input';
import { Separator } from '../ui/separator';
import type { InwardOutwardRecord, InventoryItem } from '@/lib/types';
import { useInventory } from '@/contexts/inventory-provider';
import { useInwardOutward } from '@/contexts/inward-outward-provider';


const newItemSchema = z.object({
  id: z.string(), // This is a temp ID
  name: z.string().min(1, 'Name is required'),
  serialNumber: z.string().min(1, 'Serial is required'),
  length: z.string().trim().optional(),
  ariesId: z.string().optional(),
  erpId: z.string().optional(),
  certification: z.string().optional(),
  chestCrollNo: z.string().optional(),
  purchaseDate: z.date().optional().nullable(),
  remarks: z.string().optional(),
  inspectionDate: z.date().optional().nullable(),
  inspectionDueDate: z.date().optional().nullable(),
  tpInspectionDueDate: z.date().optional().nullable(),
  certificateUrl: z.string().url().optional().or(z.literal('')),
  inspectionCertificateUrl: z.string().url().optional().or(z.literal('')),
});

const finalizeSchema = z.object({
  additionalRemarks: z.string().optional(),
  items: z.array(newItemSchema).min(1, 'Add at least one item.'),
});

type FormValues = z.infer<typeof finalizeSchema>;

interface FinalizeInwardDialogProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  record: InwardOutwardRecord;
}

const generateNewItemFromRecord = (record: InwardOutwardRecord) => ({
    id: `item-${Date.now()}-${Math.random()}`,
    name: record.itemName,
    serialNumber: '',
    length: '',
    ariesId: '',
    erpId: '',
    certification: '',
    chestCrollNo: '',
    purchaseDate: record.date ? new Date(record.date) : null,
    remarks: '',
    inspectionDate: null,
    inspectionDueDate: null,
    tpInspectionDueDate: null,
    certificateUrl: '',
    inspectionCertificateUrl: '',
});

export default function FinalizeInwardDialog({ isOpen, setIsOpen, record }: FinalizeInwardDialogProps) {
  const { finalizeInwardPurchase } = useInwardOutward();
  const { inventoryItems } = useInventory();
  const { toast } = useToast();

  const itemNames = useMemo(() => Array.from(new Set(inventoryItems.map(item => item.name))), [inventoryItems]);

  const form = useForm<FormValues>({
    resolver: zodResolver(finalizeSchema),
    defaultValues: {
      items: [],
    },
  });

  const { fields, append, remove, replace } = useFieldArray({
    control: form.control,
    name: "items"
  });

  useEffect(() => {
    if (record && isOpen) {
      const newItems = Array.from({ length: record.quantity }, () => generateNewItemFromRecord(record));
      replace(newItems); form.setValue('additionalRemarks', record.additionalRemarks || '');
    }
  }, [record, isOpen, replace]);

  const onSubmit = async (data: FormValues) => {
    const itemsToCreate = data.items.map(item => ({
        name: item.name,
        serialNumber: item.serialNumber,
        length: item.length || '',
        ariesId: item.ariesId,
        erpId: item.erpId,
        certification: item.certification,
        chestCrollNo: item.chestCrollNo,
        remarks: item.remarks,
        purchaseDate: item.purchaseDate ? item.purchaseDate.toISOString() : null,
        inspectionDate: item.inspectionDate ? item.inspectionDate.toISOString() : null,
        inspectionDueDate: item.inspectionDueDate ? item.inspectionDueDate.toISOString() : null,
        tpInspectionDueDate: item.tpInspectionDueDate ? item.tpInspectionDueDate.toISOString() : null,
        certificateUrl: item.certificateUrl || null,
        inspectionCertificateUrl: item.inspectionCertificateUrl || null,
    }));
    if(await finalizeInwardPurchase(record.id, itemsToCreate, data.additionalRemarks)) setIsOpen(false);
  };
  
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      form.reset({ items: [] });
    }
    setIsOpen(open);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-4xl h-full flex flex-col sm:max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Finalize Inward Record</DialogTitle>
          <DialogDescription>
            Enter details for the {record.quantity} {record.itemName}(s) received from "{record.source}".
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex-1 flex flex-col overflow-hidden"><div className="space-y-2 px-1 py-2 shrink-0"><Label>Additional remarks (optional)</Label><Textarea {...form.register('additionalRemarks')} rows={2} placeholder="Additional details or items without serial numbers…" /><p className="text-xs text-muted-foreground">Notes only; these details do not change the item quantities.</p></div>
          <ScrollArea className="flex-1 px-4 -mx-4">
            <div className="space-y-4">
              <datalist id="item-names-list">
                {itemNames.map(n => <option key={n} value={n} />)}
              </datalist>
              {fields.map((field, index) => (
                <div key={field.id} className="p-4 border rounded-md relative bg-muted/30">
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="font-bold">Item {index + 1}</h4>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(index)}>
                        <Trash2 className="h-4 w-4 text-destructive"/>
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div className="space-y-2">
                          <Label>Item Name</Label>
                          <Input {...form.register(`items.${index}.name`)} placeholder="e.g., Harness" list="item-names-list" />
                          {form.formState.errors.items?.[index]?.name && <p className="text-xs text-destructive mt-1">{form.formState.errors.items[index]?.name?.message}</p>}
                      </div>
                      <div className="space-y-2">
                          <Label>Serial Number</Label>
                          <Input {...form.register(`items.${index}.serialNumber`)} placeholder="Serial Number" />
                          {form.formState.errors.items?.[index]?.serialNumber && <p className="text-xs text-destructive mt-1">{form.formState.errors.items[index]?.serialNumber?.message}</p>}
                      </div>
                      <div className="space-y-2"><Label>Length (optional)</Label><Input {...form.register(`items.${index}.length`)} placeholder="e.g. 50 m" /></div>
                        <div className="space-y-2">
                          <Label>Aries ID</Label>
                          <Input {...form.register(`items.${index}.ariesId`)} placeholder="Aries ID" />
                      </div>
                      <div className="space-y-2">
                          <Label>Chest Croll No.</Label>
                          <Input {...form.register(`items.${index}.chestCrollNo`)} placeholder="For Harness only" />
                      </div>
                       <div className="space-y-2">
                          <Label>ERP ID</Label>
                          <Input {...form.register(`items.${index}.erpId`)} placeholder="ERP ID" />
                      </div>
                      <div className="space-y-2">
                          <Label>Certification</Label>
                          <Input {...form.register(`items.${index}.certification`)} placeholder="Certification" />
                      </div>
                      <div className="space-y-2 md:col-span-2">
                          <Label>Purchase Date</Label>
                          <Controller name={`items.${index}.purchaseDate`} control={form.control} render={({field}) => <DatePickerInput value={field.value ?? undefined} onChange={field.onChange} />} />
                      </div>
                      <div className="space-y-2">
                          <Label>Inspection Date</Label>
                          <Controller name={`items.${index}.inspectionDate`} control={form.control} render={({field}) => <DatePickerInput value={field.value ?? undefined} onChange={field.onChange} />} />
                      </div>
                       <div className="space-y-2">
                          <Label>Inspection Due Date</Label>
                          <Controller name={`items.${index}.inspectionDueDate`} control={form.control} render={({field}) => <DatePickerInput value={field.value ?? undefined} onChange={field.onChange} />} />
                      </div>
                      <div className="space-y-2 md:col-span-2">
                          <Label>TP Inspection Due Date</Label>
                          <Controller name={`items.${index}.tpInspectionDueDate`} control={form.control} render={({field}) => <DatePickerInput value={field.value ?? undefined} onChange={field.onChange} />} />
                      </div>
                       <div className="space-y-2 md:col-span-2">
                          <Label>TP Certificate URL</Label>
                          <Input {...form.register(`items.${index}.certificateUrl`)} placeholder="https://..." />
                      </div>
                      <div className="space-y-2 md:col-span-2">
                          <Label>Inspection Certificate URL</Label>
                          <Input {...form.register(`items.${index}.inspectionCertificateUrl`)} placeholder="https://..." />
                      </div>
                      <div className="space-y-2 md:col-span-4">
                          <Label>Remarks</Label>
                          <Input {...form.register(`items.${index}.remarks`)} placeholder="Optional remarks" />
                      </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
          <div className="px-4 pt-4 shrink-0">
            <Button type="button" variant="outline" size="sm" onClick={() => append(generateNewItemFromRecord(record))}>
              <PlusCircle className="mr-2 h-4 w-4" />Add Row
            </Button>
            {form.formState.errors.items?.root && <p className="text-xs text-destructive pt-2">{form.formState.errors.items.root.message}</p>}
          </div>
          <DialogFooter className="pt-4 mt-auto border-t px-6 pb-6 shrink-0">
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting?"Saving…":"Finalize & Create Items"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
