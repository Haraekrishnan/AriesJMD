"use client";

import styles from "./register.module.css";
import { Fragment, useState, useMemo } from "react";
import { useAuth } from "@/contexts/auth-provider";
import { useInventory } from "@/contexts/inventory-provider";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  FileDown,
  Trash2,
  FileSpreadsheet,
  Edit,
  ListChecks,
  Clock,
  CircleCheck,
  ClipboardList,
  Unlock,
  Lock,
  AlertTriangle,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  generateTpCertExcel,
  generateTpCertPdf,
} from "@/components/tp-certification/generateTpCertReport";
import * as ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import type { TpCertList, TpCertChecklist, Role } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import GenerateTpCertDialog from "@/components/inventory/GenerateTpCertDialog";
import UpdateCertValidityDialog from "@/components/tp-certification/UpdateCertValidityDialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export default function TpCertificationPage() {
  const { user, users, can } = useAuth();
  const {
    tpCertLists,
    deleteTpCertList,
    inventoryItems,
    utMachines,
    dftMachines,
    digitalCameras,
    anemometers,
    otherEquipments,
    laptopsDesktops,
    mobileSims,
    weldingMachines,
    walkieTalkies,
    updateTpCertList,
  } = useInventory();

  const { toast } = useToast();
  const [editingList, setEditingList] = useState<TpCertList | null>(null);
  const [updatingValidityList, setUpdatingValidityList] =
    useState<TpCertList | null>(null);
  const [adminUnlockedLists, setAdminUnlockedLists] = useState<Set<string>>(
    new Set(),
  );

  const allItems = useMemo(
    () => [
      ...inventoryItems,
      ...utMachines,
      ...dftMachines,
      ...digitalCameras,
      ...anemometers,
      ...otherEquipments,
      ...laptopsDesktops,
      ...mobileSims,
      ...weldingMachines,
      ...walkieTalkies,
    ],
    [
      inventoryItems,
      utMachines,
      dftMachines,
      digitalCameras,
      anemometers,
      otherEquipments,
      laptopsDesktops,
      mobileSims,
      weldingMachines,
      walkieTalkies,
    ],
  );

  const checklistItems: {
    key: keyof TpCertChecklist;
    label: string;
    permissions: Role[];
  }[] = [
    {
      key: "sentForTesting",
      label: "Sent for Testing",
      permissions: [
        "Admin",
        "Project Coordinator",
        "Document Controller",
        "Store in Charge",
        "Assistant Store Incharge",
      ],
    },
    {
      key: "itemsReceived",
      label: "Items returned",
      permissions: [
        "Admin",
        "Project Coordinator",
        "Document Controller",
        "Store in Charge",
        "Assistant Store Incharge",
      ],
    },
    {
      key: "proformaReceived",
      label: "Proforma Received",
      permissions: ["Admin", "Project Coordinator", "Document Controller"],
    },
    {
      key: "poSent",
      label: "PO Sent",
      permissions: ["Admin", "Project Coordinator", "Document Controller"],
    },
    {
      key: "certsReceived",
      label: "Certificates received",
      permissions: [
        "Admin",
        "Project Coordinator",
        "Document Controller",
        "Store in Charge",
        "Assistant Store Incharge",
      ],
    },
    {
      key: "validityUpdated",
      label: "Scanned & validity updated",
      permissions: [
        "Admin",
        "Project Coordinator",
        "Document Controller",
        "Store in Charge",
        "Assistant Store Incharge",
      ],
    },
  ];

  const initial = {
    term: "",
    status: "All statuses",
    lock: "All",
    from: "",
    to: "",
  };
  const [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [descending, setDescending] = useState(true);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [itemsOpen, setItemsOpen] = useState<string[]>([]);
  const toggle = (ids: string[], id: string) =>
    ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  const statuses = ["Not started", "In progress", "Completed"];
  const next = [
    "Send for testing",
    "Return items",
    "Receive proforma",
    "Send PO",
    "Certificates review",
    "Scan & update validity",
  ];
  const rows = (tpCertLists || [])
    .filter((l) => l.createdAt)
    .map((list) => {
      const done = checklistItems.filter(
        ({ key }) => list.checklist?.[key],
      ).length;
      const stage = done === 6 ? 2 : done ? 1 : 0;
      return { list, done, stage, date: parseISO(list.createdAt) };
    });
  const term = filters.term.trim().toLowerCase();
  const matches = rows
    .filter(({ list, date, stage }) => {
      const day = format(date, "yyyy-MM-dd");
      return (
        (!filters.from || day >= filters.from) &&
        (!filters.to || day <= filters.to) &&
        (filters.status === initial.status ||
          filters.status === statuses[stage]) &&
        (filters.lock === "All" ||
          !!list.isLocked === (filters.lock === "Locked")) &&
        (!term ||
          list.name.toLowerCase().includes(term) ||
          list.items.some((i) =>
            [i.manufacturerSrNo, i.chestCrollNo].some((x) =>
              String(x ?? "")
                .toLowerCase()
                .includes(term),
            ),
          ))
      );
    })
    .sort(
      (a, b) => (b.date.getTime() - a.date.getTime()) * (descending ? 1 : -1),
    );
  const filteredLists = matches.map((r) => r.list);
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const current = Math.min(page, pages);
  const offset = (current - 1) * size;
  const first = Math.max(1, Math.min(current - 2, pages - 4));
  const change = (key: keyof typeof filters, value: string) => {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  };

  const handleGenerateWorkbook = async () => {
    if (filteredLists.length === 0) {
      toast({ title: "No lists to export.", variant: "destructive" });
      return;
    }

    const workbook = new ExcelJS.Workbook();

    for (const list of filteredLists) {
      await generateTpCertExcel(
        list.items,
        allItems,
        workbook,
        list.name,
        list.date,
      );
    }

    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), `TP_Cert_Master_Workbook.xlsx`);
  };

  const handleGenerateSingleFile = async (
    list: TpCertList,
    type: "excel" | "pdf",
  ) => {
    try {
      if (type === "excel") {
        await generateTpCertExcel(
          list.items,
          allItems,
          undefined,
          list.name,
          list.date,
        );
      } else {
        await generateTpCertPdf(list.items, allItems, list.date);
      }
      toast({ title: `${type.toUpperCase()} Generated` });
    } catch (error) {
      console.error(error);
      toast({
        title: "Export Failed",
        variant: "destructive",
        description: (error as Error).message,
      });
    }
  };

  const handleDeleteList = (listId: string) => {
    deleteTpCertList(listId);
    toast({ title: "List Deleted", variant: "destructive" });
  };

  const handleChecklistChange = (
    list: TpCertList,
    itemKey: keyof TpCertChecklist,
    checked: boolean,
  ) => {
    if (!user) return;

    const currentIndex = checklistItems.findIndex(
      (item) => item.key === itemKey,
    );
    const currentMaxIndex = list.checklistMaxIndex ?? -1;

    const canPerformAction =
      user.role === "Admin" ||
      checklistItems[currentIndex].permissions.includes(user.role);

    if (!canPerformAction) {
      toast({
        title: "Permission Denied",
        description: "You cannot modify this step.",
        variant: "destructive",
      });
      return;
    }

    const updatedChecklist = {
      ...(list.checklist || {}),
      [itemKey]: checked
        ? { userId: user.id, date: new Date().toISOString() }
        : null,
    };

    let newMaxIndex = currentMaxIndex;
    if (checked) {
      newMaxIndex = Math.max(currentMaxIndex, currentIndex);
    } else if (user.role === "Admin") {
      // Only admins can reduce the max index by unchecking
      const checkedIndices = Object.keys(updatedChecklist)
        .map((key) => {
          const item = checklistItems.find((item) => item.key === key);
          return item ? checklistItems.indexOf(item) : -1;
        })
        .filter(
          (index) =>
            index > -1 &&
            updatedChecklist[
              checklistItems[index].key as keyof TpCertChecklist
            ],
        );
      newMaxIndex =
        checkedIndices.length > 0 ? Math.max(...checkedIndices) : -1;
    }

    updateTpCertList({
      ...list,
      checklist: updatedChecklist,
      checklistMaxIndex: newMaxIndex,
      isLocked: list.isLocked || (itemKey === "sentForTesting" && checked),
    });
  };

  const handleUnlock = (list: TpCertList) => {
    updateTpCertList({ ...list, isLocked: false });
    toast({
      title: "List Unlocked",
      description: "The list items can now be edited.",
    });
  };

  const handleLock = (list: TpCertList) => {
    updateTpCertList({ ...list, isLocked: true });
    toast({
      title: "List Locked",
      description: "The list is now locked from editing.",
    });
  };

  const toggleAdminChecklistLock = (listId: string) => {
    setAdminUnlockedLists((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(listId)) {
        newSet.delete(listId);
      } else {
        newSet.add(listId);
      }
      return newSet;
    });
  };

  if (!can.manage_tp_certification) {
    return (
      <Card className="w-full max-w-md mx-auto mt-20">
        <CardHeader className="text-center items-center">
          <div className="mx-auto bg-destructive/10 p-3 rounded-full w-fit mb-4">
            <AlertTriangle className="h-10 w-10 text-destructive" />
          </div>
          <CardTitle>Access Denied</CardTitle>
          <CardDescription>
            You do not have permission to manage TP Certification lists.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <>
      <section className={styles.page}>
        <header>
          <h1>TP Certification Lists</h1>
          <Button disabled={!matches.length} onClick={handleGenerateWorkbook}>
            <FileSpreadsheet size={18} />
            Generate workbook
          </Button>
        </header>
        <div className={styles.cards}>
          {["Total lists", ...statuses].map((label, i) => {
            const Icon = [ClipboardList, Clock, ListChecks, CircleCheck][i];
            return (
              <button
                key={label}
                onClick={() =>
                  change("status", statuses[i - 1] || initial.status)
                }
              >
                <Icon size={22} />
                {label}
                <strong>
                  {i
                    ? rows.filter((r) => r.stage === i - 1).length
                    : rows.length}
                </strong>
              </button>
            );
          })}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
          }}
        >
          <label>
            Search
            <input
              placeholder="List name, serial no. or Chest Croll no."
              value={filters.term}
              onChange={(e) => change("term", e.target.value)}
            />
          </label>
          <label>
            Status
            <select
              value={filters.status}
              onChange={(e) => change("status", e.target.value)}
            >
              {[initial.status, ...statuses].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Lock
            <select
              value={filters.lock}
              onChange={(e) => change("lock", e.target.value)}
            >
              {["All", "Locked", "Unlocked"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {(["from", "to"] as const).map((k) => (
            <label key={k}>
              {k === "from" ? "From" : "To"}
              <input
                type="date"
                value={filters[k]}
                onChange={(e) => change(k, e.target.value)}
              />
            </label>
          ))}
          <Button type="submit">Search</Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setFilters(initial);
              setPage(1);
            }}
          >
            Reset
          </Button>
        </form>
        <div className={styles.scroll}>
          <table className={styles.grid}>
            <thead>
              <tr>
                <th>No.</th>
                <th>List name</th>
                <th aria-sort={descending ? "descending" : "ascending"}>
                  <button onClick={() => setDescending(!descending)}>
                    Created on {descending ? "↓" : "↑"}
                  </button>
                </th>
                <th>Created by</th>
                <th>Qty</th>
                <th>Checklist</th>
                <th>Next action</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {matches
                .slice(offset, offset + size)
                .map(({ list, date, done, stage }, idx) => {
                  const open = expanded.includes(list.id);
                  const showItems = itemsOpen.includes(list.id);
                  const expand = () => setExpanded(toggle(expanded, list.id));

                  const creator = users.find((u) => u.id === list.creatorId);
                  const itemSummary =
                    !showItems || !open
                      ? ({} as Record<string, number>)
                      : list.items.reduce(
                          (acc, item) => {
                            const original = inventoryItems.find(
                              (i) => i.id === item.itemId,
                            );
                            const length = original
                              ? original.length
                              : item.length;
                            const label =
                              item.materialName +
                              (length ? " · Length: " + length : "");
                            acc[label] = (acc[label] || 0) + 1;
                            return acc;
                          },
                          {} as Record<string, number>,
                        );
                  const totalQuantity = list.items.length;
                  const isLockedForEdit = list.isLocked;
                  const canUserUnlock =
                    user &&
                    (user.role === "Admin" ||
                      user.role === "Project Coordinator");

                  const isAdmin = user?.role === "Admin";
                  const isAdminOverrideActive =
                    isAdmin && adminUnlockedLists.has(list.id);
                  const checklist = list.checklist || {};
                  const maxIndex = list.checklistMaxIndex ?? -1;

                  const nextIndex = checklistItems.findIndex(
                    ({ key }) => !checklist[key],
                  );
                  return (
                    <Fragment key={list.id}>
                      <tr className={open ? styles.selected : ""}>
                        <td>{offset + idx + 1}</td>
                        <td>
                          <button
                            className={styles.name}
                            onClick={expand}
                            aria-expanded={open}
                          >
                            <span>{open ? "−" : "+"}</span>
                            {list.isLocked && <Lock size={16} />}
                            {list.name}
                          </button>
                        </td>
                        <td title={format(date, "PPpp")}>
                          {format(date, "dd MMM yyyy")}
                        </td>
                        <td>{creator?.name || "Unknown"}</td>
                        <td>{totalQuantity}</td>
                        <td>{done} / 6</td>
                        <td>{next[nextIndex] || "—"}</td>
                        <td className={styles.status} data-stage={stage}>
                          <span>{statuses[stage]}</span>
                        </td>
                        <td>
                          <div className={styles.links}>
                            <button onClick={expand}>
                              {open ? "Hide" : "View"}
                            </button>{" "}
                            |{" "}
                            <button
                              onClick={() => setUpdatingValidityList(list)}
                            >
                              Validity
                            </button>{" "}
                            |{" "}
                            <Popover>
                              <PopoverTrigger>More ▾</PopoverTrigger>
                              <PopoverContent
                                align="end"
                                className="grid w-48 gap-1 p-2"
                              >
                                {!isLockedForEdit && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => setEditingList(list)}
                                  >
                                    <Edit className="mr-2 h-4 w-4" /> Edit List
                                  </Button>
                                )}
                                {!isLockedForEdit && canUserUnlock && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleLock(list)}
                                  >
                                    <Lock className="mr-2 h-4 w-4" /> Lock
                                  </Button>
                                )}
                                {isLockedForEdit && canUserUnlock && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleUnlock(list)}
                                  >
                                    <Unlock className="mr-2 h-4 w-4" /> Unlock
                                  </Button>
                                )}
                                {isAdmin && maxIndex > -1 && (
                                  <Button
                                    size="sm"
                                    variant={
                                      adminUnlockedLists.has(list.id)
                                        ? "secondary"
                                        : "outline"
                                    }
                                    onClick={() =>
                                      toggleAdminChecklistLock(list.id)
                                    }
                                  >
                                    {adminUnlockedLists.has(list.id) ? (
                                      <Lock className="mr-2 h-4 w-4" />
                                    ) : (
                                      <Unlock className="mr-2 h-4 w-4" />
                                    )}
                                    Checklist
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleGenerateSingleFile(list, "excel");
                                  }}
                                >
                                  <FileDown className="mr-2 h-4 w-4" /> Excel
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleGenerateSingleFile(list, "pdf");
                                  }}
                                >
                                  <FileDown className="mr-2 h-4 w-4" /> PDF
                                </Button>
                                {user?.role === "Admin" && (
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button
                                        size="sm"
                                        variant="destructive"
                                        aria-label={`Delete ${list.name}`}
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <Trash2 className="h-4 w-4" /> Delete
                                        list
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>
                                          Delete this list?
                                        </AlertDialogTitle>
                                        <AlertDialogDescription>
                                          This action cannot be undone.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>
                                          Cancel
                                        </AlertDialogCancel>
                                        <AlertDialogAction
                                          onClick={() =>
                                            handleDeleteList(list.id)
                                          }
                                        >
                                          Delete
                                        </AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                              </PopoverContent>
                            </Popover>
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={9} className={styles.detail}>
                            <div className={styles.head}>
                              <b>Certification checklist — {list.name}</b>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setItemsOpen(toggle(itemsOpen, list.id))
                                }
                              >
                                {showItems ? "Hide" : "View"} items (
                                {totalQuantity})
                              </Button>

                              {!isLockedForEdit && canUserUnlock && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleLock(list)}
                                >
                                  <Lock className="mr-2 h-4 w-4" /> Lock
                                </Button>
                              )}
                              {isLockedForEdit && canUserUnlock && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleUnlock(list)}
                                >
                                  <Unlock className="mr-2 h-4 w-4" /> Unlock
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleGenerateSingleFile(list, "excel");
                                }}
                              >
                                <FileDown className="mr-2 h-4 w-4" /> Excel
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleGenerateSingleFile(list, "pdf");
                                }}
                              >
                                <FileDown className="mr-2 h-4 w-4" /> PDF
                              </Button>
                            </div>
                            <div className={styles.checklist}>
                              {checklistItems.map(
                                ({ key, label, permissions }, index) => {
                                  const checkData = checklist[key];
                                  const isChecked = !!checkData;
                                  const checkedByUser = isChecked
                                    ? users.find(
                                        (u) => u.id === checkData.userId,
                                      )
                                    : null;
                                  const canCheckPermission =
                                    user &&
                                    (user.role === "Admin" ||
                                      permissions.includes(user.role));

                                  const isFinalized =
                                    !!checklist[
                                      checklistItems[checklistItems.length - 1]
                                        .key
                                    ];
                                  const isLockedByProgress =
                                    isChecked && index < maxIndex;
                                  const isDisabledForNonAdminFinalized =
                                    isFinalized && !isAdmin;

                                  const isDisabled =
                                    !canCheckPermission ||
                                    (!isAdminOverrideActive &&
                                      (isLockedByProgress ||
                                        isDisabledForNonAdminFinalized));

                                  return (
                                    <div
                                      key={key}
                                      className={cn(
                                        "flex items-start space-x-2",
                                        isDisabled &&
                                          !isChecked &&
                                          "opacity-60",
                                      )}
                                    >
                                      <Checkbox
                                        id={`${list.id}-${key}`}
                                        checked={isChecked}
                                        onCheckedChange={(checked) =>
                                          handleChecklistChange(
                                            list,
                                            key,
                                            !!checked,
                                          )
                                        }
                                        disabled={isDisabled}
                                        className={cn(
                                          isDisabled && "cursor-not-allowed",
                                        )}
                                      />
                                      <div className="grid gap-1.5 leading-none">
                                        <Label
                                          htmlFor={`${list.id}-${key}`}
                                          className={cn(
                                            "text-sm font-medium leading-none",
                                            isDisabled
                                              ? "cursor-not-allowed"
                                              : "cursor-pointer",
                                          )}
                                        >
                                          {label}
                                        </Label>
                                        {checkedByUser && checkData?.date && (
                                          <div className="text-xs text-muted-foreground">
                                            <p>{checkedByUser.name} · </p>
                                            <p>
                                              {format(
                                                parseISO(checkData.date),
                                                "dd MMM, h:mm a",
                                              )}
                                            </p>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                },
                              )}
                            </div>
                            {showItems && (
                              <div className="max-h-96 overflow-auto bg-white">
                                <Table>
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead>Material Name</TableHead>
                                      <TableHead className="text-right">
                                        Quantity
                                      </TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {Object.entries(itemSummary).map(
                                      ([name, count]) => (
                                        <TableRow key={name}>
                                          <TableCell>{name}</TableCell>
                                          <TableCell className="text-right">
                                            {count}
                                          </TableCell>
                                        </TableRow>
                                      ),
                                    )}
                                    <TableRow className="bg-muted font-bold">
                                      <TableCell>Total</TableCell>
                                      <TableCell className="text-right">
                                        {totalQuantity}
                                      </TableCell>
                                    </TableRow>
                                  </TableBody>
                                </Table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              {!matches.length && (
                <tr>
                  <td colSpan={9}>No matching certification lists</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <footer>
          <b>
            Showing {matches.length ? offset + 1 : 0}–
            {Math.min(offset + size, matches.length)} of {matches.length} lists
          </b>
          <label>
            Rows per page{" "}
            <select
              value={size}
              onChange={(e) => {
                setSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {[10, 20, 25, 50, 100].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <nav>
            <button disabled={current === 1} onClick={() => setPage(1)}>
              First
            </button>
            <button
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              ‹ Previous
            </button>
            {Array.from(
              { length: Math.min(5, pages) },
              (_, i) => first + i,
            ).map((n) => (
              <button
                key={n}
                aria-current={current === n ? "page" : undefined}
                onClick={() => setPage(n)}
              >
                {n}
              </button>
            ))}
            <button
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              Next ›
            </button>
            <button disabled={current === pages} onClick={() => setPage(pages)}>
              Last
            </button>
          </nav>
        </footer>
      </section>
      {editingList && (
        <GenerateTpCertDialog
          isOpen={!!editingList}
          setIsOpen={() => setEditingList(null)}
          existingList={editingList}
        />
      )}
      {updatingValidityList && (
        <UpdateCertValidityDialog
          isOpen={!!updatingValidityList}
          setIsOpen={() => setUpdatingValidityList(null)}
          certList={updatingValidityList}
        />
      )}
    </>
  );
}
