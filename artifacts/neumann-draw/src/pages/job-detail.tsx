import { useState, useRef, useCallback, useEffect, type Dispatch, type SetStateAction } from "react";
import { useRoute, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useJob, useUpdateJobDetails, useDeleteLineItem, useReorderLineItems } from "@/hooks/use-jobs";
import {
  DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useBulkAssignLineItems } from "@/hooks/use-line-items";
import { useContractors } from "@/hooks/use-contractors";
import { useAuth } from "@/hooks/use-auth";
import { useLineItemBudgets } from "@/hooks/use-draw-requests";
import { useTemplates, useLoadTemplate } from "@/hooks/use-templates";
import { useAllRenovationTypes } from "@/hooks/use-renovation-types";
import { useTrades } from "@/hooks/use-trades";
import { Navbar } from "@/components/layout/navbar";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from "@/components/ui/command";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  ArrowLeft, Plus, HardHat, FileSpreadsheet, Building, Loader2,
  TrendingUp, ChevronDown, ChevronRight, ChevronUp, GitBranch, AlertTriangle,
  Users, X, CheckSquare, FileDiff, FolderPlus, Send, CheckCircle2, LayoutTemplate, Trash2,
  Package, DollarSign, Pencil, Ruler, GripVertical, Check, Clock,
} from "lucide-react";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { AnimatePresence, motion } from "framer-motion";
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const getAuthHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

type MobileSheetState =
  | { type: "editChild"; item: LineItemWithChildren }
  | { type: "addChild"; parentId: number; parentTrade: string }
  | { type: "addParent" }
  | null;

interface LineItemWithChildren {
  id: number;
  jobId: number;
  parentLineItemId: number | null;
  isGroup: boolean;
  trade: string;
  name: string | null;
  description: string;
  laborDescription: string | null;
  constructionMaterialsDescription: string | null;
  designMaterialsDescription: string | null;
  quantity: string;
  unit: string;
  pricePerUnit: string;
  totalBudgeted: string;
  // Construction materials (labeled "Construction Materials" in UI)
  materialsQuantity: string | null;
  materialsUnit: string | null;
  materialsCostPerUnit: string | null;
  materialsTotal: string | null;
  constructionMaterialsPurchaserType: string;
  constructionMaterialsPurchasedBy: number | null;
  // Design materials
  designMaterialsQuantity: string | null;
  designMaterialsUnit: string | null;
  designMaterialsCostPerUnit: string | null;
  designMaterialsTotal: string | null;
  designMaterialsPurchaserType: string;
  designMaterialsPurchasedBy: number | null;
  assignedToUserId: number | null;
  laborAssignedToUserId: number | null;
  assignedToUserName: string | null;
  placeholderName: string | null;
  displayOrder: number;
  wasMissingFromSow: boolean | null;
  postSowAddition: boolean | null;
  createdAt: string;
  children: LineItemWithChildren[];
}

interface NewChildRow {
  tempId: string;
  parentLineItemId: number | null;
  trade: string;
  description: string;
  quantity: string;
  unit: string;
  pricePerUnit: string;
  postSowReason?: string;
}

const formatMoney = (amount: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(amount));

let _tempIdCounter = 0;
const tempId = () => `new-${++_tempIdCounter}`;

function NewChildRowForm({
  row,
  setNewChildRows,
  createChildItem,
  isPostSow,
}: {
  row: NewChildRow;
  setNewChildRows: Dispatch<SetStateAction<NewChildRow[]>>;
  createChildItem: (data: Omit<NewChildRow, "tempId">) => Promise<void>;
  isPostSow?: boolean;
}) {
  const { toast } = useToast();
  const [trade, setTrade] = useState(row.trade);
  const [description, setDescription] = useState(row.description);
  const [quantity, setQuantity] = useState(row.quantity);
  const [unit, setUnit] = useState(row.unit || "lot");
  const [pricePerUnit, setPricePerUnit] = useState(row.pricePerUnit);
  const [saving, setSaving] = useState(false);
  const [reasonDialog, setReasonDialog] = useState(false);
  const [pendingReason, setPendingReason] = useState("");
  const [pendingData, setPendingData] = useState<null | { trade: string; description: string; quantity: string; unit: string; pricePerUnit: string }>(null);
  const rowRef = useRef<HTMLTableRowElement>(null);
  const total = (parseFloat(quantity) || 0) * (parseFloat(pricePerUnit) || 0);
  const reasonLen = pendingReason.trim().length;

  const discard = useCallback(() => {
    setNewChildRows(p => p.filter(r => r.tempId !== row.tempId));
  }, [row.tempId, setNewChildRows]);

  const doSave = useCallback(async (data: { trade: string; description: string; quantity: string; unit: string; pricePerUnit: string }, reason?: string) => {
    setSaving(true);
    try {
      await createChildItem({
        parentLineItemId: row.parentLineItemId,
        ...data,
        ...(reason ? { postSowReason: reason } : {}),
      });
      setNewChildRows(p => p.filter(r => r.tempId !== row.tempId));
    } catch (e: unknown) {
      setSaving(false);
      toast({ title: "Failed to create item", description: e instanceof Error ? e.message : "", variant: "destructive" });
    }
  }, [row.parentLineItemId, createChildItem, setNewChildRows, toast]);

  const save = useCallback(async () => {
    if (reasonDialog) return; // dialog already open — wait for user input
    const hasData = trade.trim() || description.trim() || quantity || pricePerUnit;
    if (!hasData) { discard(); return; }
    const data = { trade, description, quantity, unit, pricePerUnit };
    if (isPostSow) {
      // Collect reason at save time — not before entering the form
      setPendingData(data);
      setPendingReason("");
      setReasonDialog(true);
      return;
    }
    await doSave(data);
  }, [trade, description, quantity, unit, pricePerUnit, isPostSow, reasonDialog, discard, doSave]);

  const handleBlur = useCallback(() => {
    setTimeout(() => {
      if (reasonDialog) return; // dialog is open, don't re-trigger
      if (rowRef.current?.contains(document.activeElement)) return;
      save();
    }, 150);
  }, [save, reasonDialog]);

  return (
    <>
      <tr ref={rowRef} className="bg-primary/5 border-l-2 border-primary/40">
        <td className="py-2 pl-10 pr-2 align-top">
          <div className="space-y-1">
            <input
              autoFocus
              value={trade} onChange={e => setTrade(e.target.value)} onBlur={handleBlur}
              onKeyDown={e => e.key === "Escape" && discard()}
              placeholder="Item name" disabled={saving}
              className="border border-primary/40 rounded px-2 py-1 text-sm w-full outline-none focus:ring-2 focus:ring-primary/20 bg-white"
            />
            <input
              value={description} onChange={e => setDescription(e.target.value)} onBlur={handleBlur}
              placeholder="Description (optional)" disabled={saving}
              className="border border-slate-200 rounded px-2 py-0.5 text-xs w-full outline-none focus:ring-1 focus:ring-primary/20 bg-white text-slate-600"
            />
          </div>
        </td>
        <td className="px-2 py-2 align-top hidden sm:table-cell">
          <div className="flex items-center gap-1">
            <input value={quantity} onChange={e => setQuantity(e.target.value)} onBlur={handleBlur}
              type="number" placeholder="Qty" disabled={saving}
              className="border border-slate-200 rounded px-2 py-1 text-xs w-16 outline-none focus:ring-1 focus:ring-primary/20 bg-white"
            />
            <input value={unit} onChange={e => setUnit(e.target.value)} onBlur={handleBlur}
              placeholder="unit" disabled={saving}
              className="border border-slate-200 rounded px-2 py-1 text-xs w-14 outline-none focus:ring-1 focus:ring-primary/20 bg-white"
            />
            <span className="text-slate-300 text-xs">×</span>
            <input value={pricePerUnit} onChange={e => setPricePerUnit(e.target.value)} onBlur={handleBlur}
              type="number" placeholder="Price" disabled={saving}
              className="border border-slate-200 rounded px-2 py-1 text-xs w-20 outline-none focus:ring-1 focus:ring-primary/20 bg-white"
            />
          </div>
        </td>
        <td className="px-4 py-2 align-top text-right font-semibold text-slate-700 text-sm">
          {total > 0 ? formatMoney(total) : "—"}
        </td>
        <td className="px-4 py-2 align-top">
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
          ) : (
            <span className="text-slate-400 text-xs italic">Set after save</span>
          )}
        </td>
      </tr>

      {/* Reason dialog — appears once when the user finishes filling in the form */}
      <Dialog open={reasonDialog} onOpenChange={open => { if (!open) { setReasonDialog(false); setPendingData(null); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Why is this item being added?</DialogTitle>
            <DialogDescription>Provide a brief reason for adding this line item after the SOW was submitted (min. 20 characters).</DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-2">
            <Textarea
              autoFocus
              value={pendingReason}
              onChange={e => setPendingReason(e.target.value)}
              placeholder="e.g., Discovered additional scope during demo phase…"
              rows={3}
            />
            <p className={`text-xs font-medium ${reasonLen >= 20 ? "text-green-600" : "text-amber-600"}`}>
              {reasonLen >= 20 ? "✓ Good to go" : `${20 - reasonLen} more character${20 - reasonLen === 1 ? "" : "s"} needed`}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReasonDialog(false); setPendingData(null); }}>Cancel</Button>
            <Button
              disabled={reasonLen < 20 || saving}
              onClick={async () => {
                if (!pendingData) return;
                setReasonDialog(false);
                await doSave(pendingData, pendingReason.trim());
                setPendingData(null);
              }}
            >
              {saving ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Saving…</> : "Save Line Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function JobDetail() {
  const [, params] = useRoute("/jobs/:id");
  const jobId = parseInt(params?.id || "0");
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: job, isLoading, error } = useJob(jobId);
  const { data: contractors } = useContractors();
  const bulkAssign = useBulkAssignLineItems(jobId);

  const isContractor = user?.role === "contractor";
  const { data: budgets } = useLineItemBudgets(jobId);
  const isPrivileged = user?.role === "pm" || user?.role === "owner" || user?.role === "ops";
  const canEdit = user?.role === "pm" || user?.role === "owner";

  const jobTyped = job as { status?: string; sowSubmittedAt?: string | null; id?: number; address?: string; sqft?: number | null; renovationType?: string | null } | undefined;
  const jobStatus = jobTyped?.status;
  const sowSubmittedAt = jobTyped?.sowSubmittedAt ?? null;
  const isPostSow = jobStatus === "active" || jobStatus === "complete";
  const updateJobDetails = useUpdateJobDetails();
  const { data: renovationTypes = [] } = useAllRenovationTypes();

  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [sqftEdit, setSqftEdit] = useState("");
  const [renovationTypeEdit, setRenovationTypeEdit] = useState("");

  // ── flash rows (green/red on save) ──────────────────────────────────
  const [flashRows, setFlashRows] = useState<Record<string, "success" | "error">>({});
  const flashRow = useCallback((id: string, type: "success" | "error") => {
    setFlashRows(p => ({ ...p, [id]: type }));
    setTimeout(() => setFlashRows(p => { const n = { ...p }; delete n[id]; return n; }), 1400);
  }, []);

  // ── inline new child rows ────────────────────────────────────────────
  const [newChildRows, setNewChildRows] = useState<NewChildRow[]>([]);
  const [addingParent, setAddingParent] = useState(false);
  const [newParentName, setNewParentName] = useState("");
  const [editingParent, setEditingParent] = useState<{ id: number; value: string } | null>(null);

  // ── post-SOW reason dialog ───────────────────────────────────────────
  const [postSowDialog, setPostSowDialog] = useState<{ parentLineItemId: number } | null>(null);
  const [postSowReason, setPostSowReason] = useState("");
  const [postSowPending, setPostSowPending] = useState(false);
  const reasonLen = postSowReason.trim().length;

  // ── SOW submission ───────────────────────────────────────────────────
  const [sowConfirmOpen, setSowConfirmOpen] = useState(false);
  const [sowSubmitting, setSowSubmitting] = useState(false);

  // ── Load Template ────────────────────────────────────────────────────
  const [loadTemplateOpen, setLoadTemplateOpen] = useState(false);
  const [loadTemplateSelected, setLoadTemplateSelected] = useState<number | null>(null);
  const [loadTemplateMode, setLoadTemplateMode] = useState<"add" | "replace" | null>(null);
  const { data: templateList } = useTemplates();
  const loadTemplateMutation = useLoadTemplate(jobId);

  // ── PM amount edit (post-SOW) ────────────────────────────────────────
  const [pmEditDialog, setPmEditDialog] = useState<{
    itemId: number; field: "quantity" | "pricePerUnit"; newValue: string;
  } | null>(null);
  const [pmEditReason, setPmEditReason] = useState("");
  const [pmEditPending, setPmEditPending] = useState(false);
  const pmEditReasonLen = pmEditReason.trim().length;

  // ── bulk assign ──────────────────────────────────────────────────────
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [expandedParents, setExpandedParents] = useState<Set<number>>(new Set());
  const [bulkAssignDialog, setBulkAssignDialog] = useState(false);
  const [bulkAssignMode, setBulkAssignMode] = useState<"contractor" | "placeholder">("contractor");
  const [bulkContractor, setBulkContractor] = useState("");
  const [bulkPlaceholder, setBulkPlaceholder] = useState("");
  const [bulkPending, setBulkPending] = useState(false);

  // ── materials spending ───────────────────────────────────────────────
  const [matSpendOpen, setMatSpendOpen] = useState(false);

  // ── mobile SOW state ─────────────────────────────────────────────────
  const [mobileSheet, setMobileSheet] = useState<MobileSheetState>(null);
  const [mobileExpandedCards, setMobileExpandedCards] = useState<Set<number>>(new Set());

  // ── drag-and-drop + delete line items ────────────────────────────────
  const deleteLineItem = useDeleteLineItem(jobId);
  const reorderLineItems = useReorderLineItems(jobId);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; trade: string; isGroup: boolean } | null>(null);
  const [isDraggingRow, setIsDraggingRow] = useState(false);
  const [localRootItems, setLocalRootItems] = useState<LineItemWithChildren[]>([]);
  const localRootItemsRef = useRef<LineItemWithChildren[]>([]);
  const [localChildMap, setLocalChildMap] = useState<Record<number, LineItemWithChildren[]>>({});
  const localChildMapRef = useRef<Record<number, LineItemWithChildren[]>>({});
  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // ── API helpers ──────────────────────────────────────────────────────
  const apiPatch = useCallback(async (url: string, body: Record<string, unknown>) => {
    const res = await fetch(`${BASE}${url}`, {
      method: "PATCH",
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Request failed");
    }
    return res.json();
  }, []);

  const apiPost = useCallback(async (url: string, body: Record<string, unknown>) => {
    const res = await fetch(`${BASE}${url}`, {
      method: "POST",
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Request failed");
    }
    return res.json();
  }, []);

  const apiDelete = useCallback(async (url: string) => {
    const res = await fetch(`${BASE}${url}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as { error?: string }).error || "Request failed");
    }
  }, []);

  const invalidateJob = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: [`/api/jobs/${jobId}`] });
  }, [queryClient, jobId]);

  // Initialize all mobile trade group cards as expanded on load
  useEffect(() => {
    if (!job?.lineItems) return;
    const parentIds = (job.lineItems as LineItemWithChildren[])
      .filter(i => i.isGroup || (i.children?.length ?? 0) > 0)
      .map(i => i.id);
    setMobileExpandedCards(prev => {
      if (parentIds.every(id => prev.has(id))) return prev;
      return new Set([...prev, ...parentIds]);
    });
  }, [job?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSowSubmit = useCallback(async () => {
    setSowSubmitting(true);
    try {
      await apiPost(`/api/jobs/${jobId}/submit-sow`, {});
      invalidateJob();
      setSowConfirmOpen(false);
      toast({ title: "SOW submitted and job is now active" });
    } catch (e: unknown) {
      toast({ title: "Failed to submit SOW", description: e instanceof Error ? e.message : "", variant: "destructive" });
    } finally {
      setSowSubmitting(false);
    }
  }, [apiPost, jobId, invalidateJob, toast]);

  const handlePmEditConfirm = useCallback(async () => {
    if (!pmEditDialog || pmEditReasonLen < 20) return;
    setPmEditPending(true);
    try {
      await apiPost(`/api/jobs/${jobId}/line-items/${pmEditDialog.itemId}/pm-edit`, {
        field: pmEditDialog.field,
        value: pmEditDialog.newValue,
        reason: pmEditReason.trim(),
      });
      invalidateJob();
      flashRow(String(pmEditDialog.itemId), "success");
      setPmEditDialog(null);
      setPmEditReason("");
      toast({ title: "Line item updated and change order logged" });
    } catch (e: unknown) {
      flashRow(String(pmEditDialog.itemId), "error");
      toast({ title: "Failed to update amount", description: e instanceof Error ? e.message : "", variant: "destructive" });
    } finally {
      setPmEditPending(false);
    }
  }, [pmEditDialog, pmEditReason, pmEditReasonLen, apiPost, jobId, invalidateJob, flashRow, toast]);

  const saveField = useCallback(async (itemId: number, field: string, value: unknown) => {
    try {
      await apiPatch(`/api/line-items/${itemId}`, { [field]: value });
      invalidateJob();
      flashRow(String(itemId), "success");
    } catch (e: unknown) {
      flashRow(String(itemId), "error");
      toast({ title: "Failed to save", description: e instanceof Error ? e.message : "Unknown error", variant: "destructive" });
      throw e;
    }
  }, [apiPatch, invalidateJob, flashRow, toast]);

  const saveAssignment = useCallback(async (itemId: number, payload: { assignedToUserId: number | null; placeholderName: string | null }) => {
    try {
      await apiPatch(`/api/line-items/${itemId}`, payload);
      invalidateJob();
      flashRow(String(itemId), "success");
    } catch (e: unknown) {
      flashRow(String(itemId), "error");
      toast({ title: "Failed to update assignment", variant: "destructive" });
    }
  }, [apiPatch, invalidateJob, flashRow, toast]);

  const createChildItem = useCallback(async (data: Omit<NewChildRow, "tempId"> & { 
    postSowReason?: string;
    materialsQuantity?: string | null;
    materialsUnit?: string | null;
    materialsCostPerUnit?: string | null;
    constructionMaterialsPurchaserType?: string;
    designMaterialsQuantity?: string | null;
    designMaterialsUnit?: string | null;
    designMaterialsCostPerUnit?: string | null;
    designMaterialsPurchaserType?: string;
    laborDescription?: string | null;
    constructionMaterialsDescription?: string | null;
    designMaterialsDescription?: string | null;
  }) => {
    await apiPost(`/api/jobs/${jobId}/line-items`, {
      trade: data.trade || "New Item",
      description: "",
      laborDescription: data.laborDescription || null,
      constructionMaterialsDescription: data.constructionMaterialsDescription || null,
      designMaterialsDescription: data.designMaterialsDescription || null,
      quantity: data.quantity || "1",
      unit: data.unit || "lot",
      pricePerUnit: data.pricePerUnit || "0",
      parentLineItemId: data.parentLineItemId ?? undefined,
      placeholderName: "TBD",
      materialsQuantity: data.materialsQuantity || null,
      materialsUnit: data.materialsUnit || null,
      materialsCostPerUnit: data.materialsCostPerUnit || null,
      constructionMaterialsPurchaserType: data.constructionMaterialsPurchaserType,
      designMaterialsQuantity: data.designMaterialsQuantity || null,
      designMaterialsUnit: data.designMaterialsUnit || null,
      designMaterialsCostPerUnit: data.designMaterialsCostPerUnit || null,
      designMaterialsPurchaserType: data.designMaterialsPurchaserType,
      ...(data.postSowReason ? { postSowReason: data.postSowReason } : {}),
    });
    invalidateJob();
  }, [apiPost, jobId, invalidateJob]);

  const createParentItem = useCallback(async (trade: string) => {
    await apiPost(`/api/jobs/${jobId}/line-items`, {
      trade,
      description: "",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "0",
      placeholderName: null,
      assignedToUserId: null,
    });
    invalidateJob();
  }, [apiPost, jobId, invalidateJob]);

  // ── parent expand/select helpers ─────────────────────────────────────
  const toggleParent = (id: number) => {
    setExpandedParents(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  };
  const toggleItem = (id: number) => {
    setSelectedIds(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  };
  const toggleParentChildren = (children: LineItemWithChildren[]) => {
    const ids = children.map(c => c.id);
    const allSelected = ids.every(id => selectedIds.has(id));
    setSelectedIds(p => {
      const n = new Set(p);
      allSelected ? ids.forEach(id => n.delete(id)) : ids.forEach(id => n.add(id));
      return n;
    });
  };

  // Sync server line items → local drag state (skip if currently dragging)
  useEffect(() => {
    if (isDraggingRow) return;
    const items = ((job as { lineItems?: LineItemWithChildren[] })?.lineItems || []) as LineItemWithChildren[];
    localRootItemsRef.current = items;
    setLocalRootItems(items);
    const childMap: Record<number, LineItemWithChildren[]> = {};
    for (const item of items) {
      if (item.children && item.children.length > 0) childMap[item.id] = item.children;
    }
    localChildMapRef.current = childMap;
    setLocalChildMap(childMap);
  }, [job, isDraggingRow]); // eslint-disable-line react-hooks/exhaustive-deps

  // Root items drag-end handler
  const handleRootDragEnd = useCallback((event: DragEndEvent) => {
    setIsDraggingRow(false);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const prev = localRootItemsRef.current;
    const oldIdx = prev.findIndex(i => i.id === Number(active.id));
    const newIdx = prev.findIndex(i => i.id === Number(over.id));
    if (oldIdx === -1 || newIdx === -1) return;
    const reordered = arrayMove(prev, oldIdx, newIdx);
    localRootItemsRef.current = reordered;
    setLocalRootItems(reordered);
    reorderLineItems.mutate(reordered.map((item, idx) => ({ id: item.id, displayOrder: (idx + 1) * 10 })));
  }, [reorderLineItems]);

  // Child items drag-end handler (per parent)
  const handleChildDragEnd = useCallback((parentId: number, event: DragEndEvent) => {
    setIsDraggingRow(false);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const prevChildren = localChildMapRef.current[parentId] || [];
    const oldIdx = prevChildren.findIndex(i => i.id === Number(active.id));
    const newIdx = prevChildren.findIndex(i => i.id === Number(over.id));
    if (oldIdx === -1 || newIdx === -1) return;
    const reordered = arrayMove(prevChildren, oldIdx, newIdx);
    localChildMapRef.current = { ...localChildMapRef.current, [parentId]: reordered };
    setLocalChildMap(prev => ({ ...prev, [parentId]: reordered }));
    reorderLineItems.mutate(reordered.map((item, idx) => ({ id: item.id, displayOrder: (idx + 1) * 10 })));
  }, [reorderLineItems]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-green-100 text-green-800 border-green-200";
      case "complete": return "bg-slate-100 text-slate-800 border-slate-200";
      case "under_contract": return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "under_renovation": return "bg-blue-100 text-blue-800 border-blue-200";
      case "listed": return "bg-purple-100 text-purple-800 border-purple-200";
      case "closed": return "bg-green-100 text-green-800 border-green-200";
      case "archived": return "bg-slate-100 text-slate-600 border-slate-200";
      default: return "bg-slate-100 text-slate-800";
    }
  };

  if (isLoading) return (
    <div className="min-h-screen flex flex-col bg-slate-50"><Navbar />
      <div className="flex-1 flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
    </div>
  );
  if (error || !job) return (
    <div className="min-h-screen flex flex-col bg-slate-50"><Navbar />
      <div className="p-8 text-center text-red-600">Failed to load job details.</div>
    </div>
  );

  const lineItems = (job.lineItems || []) as LineItemWithChildren[];

  const budgetByItemId = Object.fromEntries((budgets || []).map(b => [b.lineItemId, b]));

  const getTotalBudgeted = (items: LineItemWithChildren[]): number => {
    let total = 0;
    for (const item of items) {
      if (item.children?.length > 0) total += getTotalBudgeted(item.children);
      else {
        const b = budgetByItemId[item.id];
        total += b ? b.totalAuthorized : Number(item.totalBudgeted);
      }
    }
    return total;
  };
  const getTotalLaborCost = (items: LineItemWithChildren[]): number => {
    let total = 0;
    for (const item of items) {
      if (item.children?.length > 0) total += getTotalLaborCost(item.children);
      else {
        total += (Number(item.quantity) || 0) * (Number(item.pricePerUnit) || 0);
      }
    }
    return total;
  };
  const getTotalConstructionMaterialsCost = (items: LineItemWithChildren[]): number => {
    let total = 0;
    for (const item of items) {
      if (item.children?.length > 0) total += getTotalConstructionMaterialsCost(item.children);
      else {
        total += (Number(item.materialsQuantity) || 0) * (Number(item.materialsCostPerUnit) || 0);
      }
    }
    return total;
  };
  const getTotalDesignMaterialsCost = (items: LineItemWithChildren[]): number => {
    let total = 0;
    for (const item of items) {
      if (item.children?.length > 0) total += getTotalDesignMaterialsCost(item.children);
      else {
        total += (Number(item.designMaterialsQuantity) || 0) * (Number(item.designMaterialsCostPerUnit) || 0);
      }
    }
    return total;
  };
  const totalBudgeted = getTotalBudgeted(lineItems);
  const totalLaborCost = getTotalLaborCost(lineItems);
  const totalConstructionMaterialsCost = getTotalConstructionMaterialsCost(lineItems);
  const totalDesignMaterialsCost = getTotalDesignMaterialsCost(lineItems);
  const countAllItems = (items: LineItemWithChildren[]): number =>
    items.reduce((s, i) => s + 1 + countAllItems(i.children || []), 0);

  // ── Inline cell component ────────────────────────────────────────────
  function InlineCell({
    value, onSave, type = "text", className = "", placeholder = "—", onDraftChange,
  }: {
    value: string; onSave: (v: string) => void; type?: string;
    className?: string; placeholder?: string; onDraftChange?: (v: string) => void;
  }) {
    const [editing, setEditing] = useState(false);
    const [local, setLocal] = useState(value);
    const ref = useRef<HTMLInputElement>(null);

    useEffect(() => { if (!editing) setLocal(value); }, [value, editing]);
    useEffect(() => { if (editing) { ref.current?.focus(); ref.current?.select(); } }, [editing]);

    const commit = () => {
      setEditing(false);
      if (local !== value) onSave(local);
    };

    return editing ? (
      <input
        ref={ref}
        type={type}
        value={local}
        onChange={e => { setLocal(e.target.value); onDraftChange?.(e.target.value); }}
        onBlur={commit}
        onKeyDown={e => { if (e.key === "Enter") ref.current?.blur(); if (e.key === "Escape") { setLocal(value); setEditing(false); } }}
        className={`border border-primary/50 rounded px-2 py-0.5 text-sm outline-none focus:ring-2 focus:ring-primary/20 bg-white min-w-0 ${className}`}
      />
    ) : (
      <span
        onClick={() => canEdit && setEditing(true)}
        className={`rounded px-1 py-0.5 inline-block min-h-[1.5rem] min-w-[2rem] transition-colors ${canEdit ? "cursor-pointer hover:bg-primary/5" : ""} ${!value ? "text-slate-300 italic text-xs" : ""} ${className}`}
      >
        {value || (canEdit ? placeholder : "—")}
      </span>
    );
  }

  // ── Inline assignee dropdown ─────────────────────────────────────────
  function InlineAssignee({ item }: { item: LineItemWithChildren }) {
    const [settingPlaceholder, setSettingPlaceholder] = useState(false);
    const [draft, setDraft] = useState(item.placeholderName || "");

    const handleSelect = async (val: string) => {
      if (val === "__placeholder__") { setDraft(item.placeholderName || "TBD"); setSettingPlaceholder(true); return; }
      if (val === "__clear__") { await saveAssignment(item.id, { assignedToUserId: null, placeholderName: null }); return; }
      await saveAssignment(item.id, { assignedToUserId: parseInt(val), placeholderName: null });
    };

    const savePlaceholder = async () => {
      setSettingPlaceholder(false);
      await saveAssignment(item.id, { assignedToUserId: null, placeholderName: draft.trim() || "TBD" });
    };

    if (settingPlaceholder) return (
      <input
        autoFocus value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={savePlaceholder}
        onKeyDown={e => { if (e.key === "Enter") savePlaceholder(); if (e.key === "Escape") setSettingPlaceholder(false); }}
        className="border border-primary/40 rounded px-2 py-1 text-sm w-40 outline-none focus:ring-2 focus:ring-primary/20"
        placeholder="e.g. TBD Plumber"
      />
    );

    return (
      <Select onValueChange={handleSelect}>
        <SelectTrigger className="h-8 w-44 text-xs border-transparent hover:border-slate-300 bg-transparent shadow-none focus:ring-0">
          {item.assignedToUserId ? (
            <span className="flex items-center gap-1.5 text-blue-700 font-medium">
              <HardHat className="w-3.5 h-3.5 text-blue-500" />{item.assignedToUserName}
            </span>
          ) : item.placeholderName ? (
            <span className="text-slate-500 italic">{item.placeholderName}</span>
          ) : (
            <span className="text-red-500 text-xs font-medium">Unassigned</span>
          )}
        </SelectTrigger>
        <SelectContent>
          {(item.assignedToUserId || item.placeholderName) && (
            <SelectItem value="__clear__"><span className="text-slate-500">— Clear —</span></SelectItem>
          )}
          {contractors?.map(c => (
            <SelectItem key={c.id} value={String(c.id)}>
              <span className="flex items-center gap-2"><HardHat className="w-3.5 h-3.5 text-slate-400" />{c.name}</span>
            </SelectItem>
          ))}
          <SelectItem value="__placeholder__"><span className="italic text-slate-500">Set placeholder…</span></SelectItem>
        </SelectContent>
      </Select>
    );
  }

  // ── Inline leaf row ──────────────────────────────────────────────────
  function InlineLeafRow({ item, isChild = false, index = 0 }: { item: LineItemWithChildren; isChild?: boolean; index?: number }) {
    const {
      attributes: leafAttr, listeners: leafListeners, setNodeRef: leafRef,
      transform: leafTransform, transition: leafTransition, isDragging: isLeafDragging,
    } = useSortable({ id: item.id, disabled: !canEdit || bulkMode || !isChild });
    const leafDragStyle = {
      transform: CSS.Transform.toString(leafTransform),
      transition: leafTransition,
      opacity: isLeafDragging ? 0.4 : 1,
    };

    const [draftQty, setDraftQty] = useState<string | null>(null);
    const [draftPpu, setDraftPpu] = useState<string | null>(null);
    const [draftMatQty, setDraftMatQty] = useState<string | null>(null);
    const [draftMatCpu, setDraftMatCpu] = useState<string | null>(null);
    const [draftDesQty, setDraftDesQty] = useState<string | null>(null);
    const [draftDesCpu, setDraftDesCpu] = useState<string | null>(null);
    const [isLeafExpanded, setIsLeafExpanded] = useState(true);
    const [constMatOpen, setConstMatOpen] = useState(false);
    const [desMatOpen, setDesMatOpen] = useState(false);

    const liveLabor = ((parseFloat(draftQty ?? item.quantity) || 0) * (parseFloat(draftPpu ?? item.pricePerUnit) || 0));
    const liveConstr = ((parseFloat(draftMatQty ?? item.materialsQuantity ?? "0") || 0) * (parseFloat(draftMatCpu ?? item.materialsCostPerUnit ?? "0") || 0));
    const liveDes = ((parseFloat(draftDesQty ?? item.designMaterialsQuantity ?? "0") || 0) * (parseFloat(draftDesCpu ?? item.designMaterialsCostPerUnit ?? "0") || 0));
    const liveTotal = liveLabor + liveConstr + liveDes;
    const displayTotal = liveTotal > 0 ? liveTotal : Number(item.totalBudgeted);

    const flash = flashRows[String(item.id)];
    const isSelected = selectedIds.has(item.id);
    const hasLaborData = !!(item.quantity || item.pricePerUnit);
    const hasConstrMaterials = !!(item.materialsQuantity || item.materialsCostPerUnit || item.materialsTotal);
    const hasDesMaterials = !!(item.designMaterialsQuantity || item.designMaterialsCostPerUnit || item.designMaterialsTotal);
    const showLaborRow = canEdit || hasLaborData;
    const showMatRow = canEdit || hasConstrMaterials;
    const showDesRow = canEdit || hasDesMaterials;

    const purchaserInitials = (type: string) => type === "contractor" ? "C" : "NH";
    const purchaserLabel = (type: string) => type === "contractor" ? "Contractor" : "Neumann Homes";

    const altBg = index % 2 === 0 ? "" : "bg-slate-50/50";
    const headerRowBase = `transition-colors duration-700 group ${flash === "success" ? "bg-green-50" : flash === "error" ? "bg-red-50" : isSelected ? "bg-primary/5" : `${altBg} hover:bg-slate-50/60`}`;
    const subRowBg = flash === "success" ? "bg-green-50" : flash === "error" ? "bg-red-50" : altBg;
    const subIndent = isChild ? "pl-14 pr-4" : "pl-10 pr-4";

    return (
      <>
        {/* Header row — label + total only, no qty/cost/assignee fields */}
        <tr
          ref={leafRef}
          style={{ cursor: bulkMode ? "default" : "pointer", ...leafDragStyle }}
          className={headerRowBase}
          onClick={() => bulkMode ? toggleItem(item.id) : setIsLeafExpanded(v => !v)}
        >
          {/* Drag handle for child items */}
          {canEdit && !bulkMode && isChild && (
            <td className="pl-2 py-3 align-top w-7" onClick={e => e.stopPropagation()}>
              <div
                {...leafAttr}
                {...leafListeners}
                className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 flex items-center justify-center pt-0.5"
                title="Drag to reorder"
              >
                <GripVertical className="w-4 h-4" />
              </div>
            </td>
          )}
          {/* Spacer for root leaf rows to align with parent drag handle column */}
          {canEdit && !bulkMode && !isChild && (
            <td className="pl-2 py-3 align-top w-7" />
          )}
          {bulkMode && (
            <td className="pl-4 py-3 align-top w-8">
              <input type="checkbox" checked={isSelected} readOnly onClick={e => e.stopPropagation()}
                className="w-4 h-4 accent-primary cursor-pointer" />
            </td>
          )}
          <td className={`py-3 align-top ${isChild ? "pl-10 pr-4" : bulkMode ? "pr-4" : canEdit ? "pl-1 pr-4" : "px-6"}`}>
            <div className="flex items-start gap-2">
              {!bulkMode && (
                <span className="flex-shrink-0 mt-0.5">
                  {isLeafExpanded
                    ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                </span>
              )}
              <div className="flex-1 min-w-0" onClick={e => e.stopPropagation()}>
                {isChild && !bulkMode && <span className="inline-block w-3 h-3 mr-2 border-l-2 border-b-2 border-slate-300 rounded-bl" />}
                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                  {item.name
                    ? <span className="font-semibold text-slate-900">{item.name}</span>
                    : <InlineCell value={item.trade || item.description} placeholder="Item name"
                        onSave={v => saveField(item.id, "trade", v)}
                        className="font-semibold text-slate-900" />
                  }
                  {item.wasMissingFromSow && (
                    <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-full font-medium">
                      <AlertTriangle className="w-3 h-3" /> Missing from Original SOW
                    </span>
                  )}
                </div>
                {item.description && item.description !== item.trade && (
                  <p className="text-xs text-slate-500 leading-snug">{item.description}</p>
                )}
              </div>
            </div>
          </td>
          <td className="px-4 py-3 align-top hidden sm:table-cell">
            {!isLeafExpanded && !bulkMode && (
              <span className="text-[10px] text-slate-300 italic">click to expand</span>
            )}
          </td>
          <td className="px-4 py-3 align-top text-right">
            {(() => {
              const b = budgetByItemId[item.id];
              if (b && b.approvedChangeOrderTotal !== 0) {
                return (
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="font-semibold text-slate-900">{formatMoney(b.totalAuthorized)}</span>
                    <span className="text-xs text-slate-400">
                      <span className="mr-1">Original:</span>
                      <span className="line-through">{formatMoney(b.totalBudgeted)}</span>
                    </span>
                    {b.generalCOTotal !== 0 && (
                      <span className="inline-flex items-center text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full font-medium">+{formatMoney(b.generalCOTotal)} CO</span>
                    )}
                    {b.laborCOTotal !== 0 && (
                      <span className="inline-flex items-center text-xs text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-full font-medium">+{formatMoney(b.laborCOTotal)} Labor CO</span>
                    )}
                    {b.constructionMaterialsCOTotal !== 0 && (
                      <span className="inline-flex items-center text-xs text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full font-medium">+{formatMoney(b.constructionMaterialsCOTotal)} Const. Mat. CO</span>
                    )}
                    {b.designMaterialsCOTotal !== 0 && (
                      <span className="inline-flex items-center text-xs text-purple-700 bg-purple-50 border border-purple-200 px-1.5 py-0.5 rounded-full font-medium">+{formatMoney(b.designMaterialsCOTotal)} Design Mat. CO</span>
                    )}
                  </div>
                );
              }
              return <span className="font-semibold text-slate-900">{formatMoney(displayTotal)}</span>;
            })()}
          </td>
          <td className="px-4 py-3 align-top">
            {bulkMode ? (
              <span className={`text-xs ${isSelected ? "text-primary font-medium" : "text-slate-400"}`}>
                {isSelected ? "Selected" : "Click to select"}
              </span>
            ) : canEdit ? (
              <button
                onClick={e => { e.stopPropagation(); setDeleteTarget({ id: item.id, trade: item.trade, isGroup: false }); }}
                className="opacity-0 group-hover:opacity-100 p-1 text-slate-300 hover:text-red-500 rounded transition-colors"
                title="Delete line item"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </td>
        </tr>

        {/* Sub-rows — only when expanded and not in bulk mode */}
        {isLeafExpanded && !bulkMode && (
          <>
            {/* LABOR sub-row */}
            {showLaborRow && (
              <tr className={`${subRowBg} border-t border-slate-100`}>
                {canEdit && <td className="w-7" />}
                <td className={`py-1.5 align-top ${subIndent} border-l-2 border-slate-200`}>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 uppercase tracking-wide whitespace-nowrap">
                    <HardHat className="w-3 h-3 text-blue-400" /> Labor
                  </span>
                  {(canEdit || item.laborDescription) && (
                    <div className="mt-1">
                      <InlineCell
                        value={item.laborDescription ?? ""}
                        placeholder="Add description…"
                        onSave={v => saveField(item.id, "laborDescription", v)}
                        className="text-[11px] text-blue-500 italic max-w-[220px]"
                      />
                    </div>
                  )}
                </td>
                <td className="px-4 py-1.5 align-middle hidden sm:table-cell">
                  <div className="flex items-center gap-1 flex-wrap">
                    <InlineCell value={item.quantity} type="number" placeholder="qty"
                      onSave={v => {
                        if (isPostSow && canEdit && !item.postSowAddition) {
                          setPmEditDialog({ itemId: item.id, field: "quantity", newValue: v });
                          setPmEditReason("");
                        } else {
                          saveField(item.id, "quantity", v);
                        }
                      }}
                      onDraftChange={v => setDraftQty(v)}
                      className="w-14 text-blue-700" />
                    <InlineCell value={item.unit} placeholder="unit"
                      onSave={v => saveField(item.id, "unit", v)}
                      className="w-12 text-blue-600 text-xs" />
                    <span className="text-slate-300 text-xs">×</span>
                    <InlineCell value={item.pricePerUnit} type="number" placeholder="price"
                      onSave={v => {
                        if (isPostSow && canEdit && !item.postSowAddition) {
                          setPmEditDialog({ itemId: item.id, field: "pricePerUnit", newValue: v });
                          setPmEditReason("");
                        } else {
                          saveField(item.id, "pricePerUnit", v);
                        }
                      }}
                      onDraftChange={v => setDraftPpu(v)}
                      className="w-20 text-blue-700" />
                  </div>
                </td>
                <td className="px-4 py-1.5 align-middle text-right">
                  {liveLabor > 0 || Number(item.totalBudgeted) > 0 ? (
                    <span className="text-sm font-semibold text-blue-700">
                      {formatMoney(liveLabor > 0 ? liveLabor : Number(item.quantity) * Number(item.pricePerUnit))}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-300 italic">—</span>
                  )}
                </td>
                <td className="px-4 py-1.5 align-middle">
                  <InlineAssignee item={item} />
                </td>
              </tr>
            )}

            {/* CONST. MATERIALS sub-row */}
            {showMatRow && (
              <tr className={`${subRowBg} border-t border-slate-100`}>
                {canEdit && <td className="w-7" />}
                <td className={`py-1.5 align-top ${subIndent} border-l-2 border-slate-200`}>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 uppercase tracking-wide whitespace-nowrap">
                      <Package className="w-3 h-3 text-violet-400" /> Const. Mat.
                    </span>
                    {canEdit ? (
                      <div className="relative">
                        <button
                          title={purchaserLabel(item.constructionMaterialsPurchaserType ?? "neumann_homes")}
                          onBlur={() => setTimeout(() => setConstMatOpen(false), 150)}
                          onClick={e => { e.stopPropagation(); setConstMatOpen(v => !v); }}
                          className="h-5 min-w-[22px] px-1 rounded-full bg-slate-100 hover:bg-violet-100 text-slate-500 text-[9px] font-bold flex items-center justify-center transition-colors"
                        >
                          {purchaserInitials(item.constructionMaterialsPurchaserType ?? "neumann_homes")}
                        </button>
                        {constMatOpen && (
                          <div className="absolute left-0 top-6 z-50 bg-white border border-slate-200 rounded-lg shadow-lg p-1 min-w-[130px]">
                            {["neumann_homes", "contractor"].map(v => (
                              <button
                                key={v}
                                onMouseDown={() => { saveField(item.id, "constructionMaterialsPurchaserType", v); setConstMatOpen(false); }}
                                className={`w-full text-left px-3 py-1.5 text-xs rounded hover:bg-slate-50 ${(item.constructionMaterialsPurchaserType ?? "neumann_homes") === v ? "text-violet-700 font-medium" : "text-slate-600"}`}
                              >
                                {purchaserLabel(v)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-400">{purchaserLabel(item.constructionMaterialsPurchaserType ?? "neumann_homes")}</span>
                    )}
                  </div>
                  {(canEdit || item.constructionMaterialsDescription) && (
                    <div className="mt-1">
                      <InlineCell
                        value={item.constructionMaterialsDescription ?? ""}
                        placeholder="Add description…"
                        onSave={v => saveField(item.id, "constructionMaterialsDescription", v)}
                        className="text-[11px] text-violet-500 italic max-w-[220px]"
                      />
                    </div>
                  )}
                </td>
                <td className="px-4 py-1.5 align-middle hidden sm:table-cell">
                  <div className="flex items-center gap-1 flex-wrap">
                    <InlineCell value={item.materialsQuantity ?? ""} type="number" placeholder="qty"
                      onSave={v => saveField(item.id, "materialsQuantity", v)}
                      onDraftChange={v => setDraftMatQty(v)}
                      className="w-14 text-violet-700" />
                    <InlineCell value={item.materialsUnit ?? ""} placeholder="unit"
                      onSave={v => saveField(item.id, "materialsUnit", v)}
                      className="w-12 text-violet-600 text-xs" />
                    <span className="text-slate-300 text-xs">×</span>
                    <InlineCell value={item.materialsCostPerUnit ?? ""} type="number" placeholder="$/unit"
                      onSave={v => saveField(item.id, "materialsCostPerUnit", v)}
                      onDraftChange={v => setDraftMatCpu(v)}
                      className="w-20 text-violet-700" />
                  </div>
                </td>
                <td className="px-4 py-1.5 align-middle text-right">
                  {hasConstrMaterials || liveConstr > 0 ? (
                    <span className="text-sm font-semibold text-violet-700">
                      {formatMoney(liveConstr > 0 ? liveConstr : parseFloat(item.materialsTotal ?? "0"))}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-300 italic">—</span>
                  )}
                </td>
                <td className="px-4 py-1.5 align-middle" />
              </tr>
            )}

            {/* DESIGN MATERIALS sub-row */}
            {showDesRow && (
              <tr className={`${subRowBg} border-t border-slate-100`}>
                {canEdit && <td className="w-7" />}
                <td className={`py-1.5 align-top ${subIndent} border-l-2 border-slate-200`}>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 uppercase tracking-wide whitespace-nowrap">
                      <Package className="w-3 h-3 text-teal-400" /> Design Mat.
                    </span>
                    {canEdit ? (
                      <div className="relative">
                        <button
                          title={purchaserLabel(item.designMaterialsPurchaserType ?? "neumann_homes")}
                          onBlur={() => setTimeout(() => setDesMatOpen(false), 150)}
                          onClick={e => { e.stopPropagation(); setDesMatOpen(v => !v); }}
                          className="h-5 min-w-[22px] px-1 rounded-full bg-slate-100 hover:bg-teal-100 text-slate-500 text-[9px] font-bold flex items-center justify-center transition-colors"
                        >
                          {purchaserInitials(item.designMaterialsPurchaserType ?? "neumann_homes")}
                        </button>
                        {desMatOpen && (
                          <div className="absolute left-0 top-6 z-50 bg-white border border-slate-200 rounded-lg shadow-lg p-1 min-w-[130px]">
                            {["neumann_homes", "contractor"].map(v => (
                              <button
                                key={v}
                                onMouseDown={() => { saveField(item.id, "designMaterialsPurchaserType", v); setDesMatOpen(false); }}
                                className={`w-full text-left px-3 py-1.5 text-xs rounded hover:bg-slate-50 ${(item.designMaterialsPurchaserType ?? "neumann_homes") === v ? "text-teal-700 font-medium" : "text-slate-600"}`}
                              >
                                {purchaserLabel(v)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-400">{purchaserLabel(item.designMaterialsPurchaserType ?? "neumann_homes")}</span>
                    )}
                  </div>
                  {(canEdit || item.designMaterialsDescription) && (
                    <div className="mt-1">
                      <InlineCell
                        value={item.designMaterialsDescription ?? ""}
                        placeholder="Add description…"
                        onSave={v => saveField(item.id, "designMaterialsDescription", v)}
                        className="text-[11px] text-teal-500 italic max-w-[220px]"
                      />
                    </div>
                  )}
                </td>
                <td className="px-4 py-1.5 align-middle hidden sm:table-cell">
                  <div className="flex items-center gap-1 flex-wrap">
                    <InlineCell value={item.designMaterialsQuantity ?? ""} type="number" placeholder="qty"
                      onSave={v => saveField(item.id, "designMaterialsQuantity", v)}
                      onDraftChange={v => setDraftDesQty(v)}
                      className="w-14 text-teal-700" />
                    <InlineCell value={item.designMaterialsUnit ?? ""} placeholder="unit"
                      onSave={v => saveField(item.id, "designMaterialsUnit", v)}
                      className="w-12 text-teal-600 text-xs" />
                    <span className="text-slate-300 text-xs">×</span>
                    <InlineCell value={item.designMaterialsCostPerUnit ?? ""} type="number" placeholder="$/unit"
                      onSave={v => saveField(item.id, "designMaterialsCostPerUnit", v)}
                      onDraftChange={v => setDraftDesCpu(v)}
                      className="w-20 text-teal-700" />
                  </div>
                </td>
                <td className="px-4 py-1.5 align-middle text-right">
                  {hasDesMaterials || liveDes > 0 ? (
                    <span className="text-sm font-semibold text-teal-700">
                      {formatMoney(liveDes > 0 ? liveDes : parseFloat(item.designMaterialsTotal ?? "0"))}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-300 italic">—</span>
                  )}
                </td>
                <td className="px-4 py-1.5 align-middle" />
              </tr>
            )}
          </>
        )}
      </>
    );
  }

  // ── Inline parent row ────────────────────────────────────────────────
  function InlineParentRow({ item }: { item: LineItemWithChildren }) {
    const {
      attributes, listeners, setNodeRef, transform, transition, isDragging: isSortableDragging,
    } = useSortable({ id: item.id, disabled: !canEdit || bulkMode });
    const dragStyle = {
      transform: CSS.Transform.toString(transform),
      transition,
      opacity: isSortableDragging ? 0.4 : 1,
      zIndex: isSortableDragging ? 50 : undefined,
    };

    const children = localChildMap[item.id] ?? item.children;
    const isExpanded = expandedParents.has(item.id) || bulkMode;
    const childTotal = children.reduce((s, c) => {
      const cb = budgetByItemId[c.id];
      return s + (cb ? cb.totalAuthorized : Number(c.totalBudgeted));
    }, 0);
    const childIds = children.map(c => c.id);
    const allSelected = childIds.length > 0 && childIds.every(id => selectedIds.has(id));
    const someSelected = childIds.some(id => selectedIds.has(id)) && !allSelected;
    const flash = flashRows[String(item.id)];
    const newRowsForThisParent = newChildRows.filter(r => r.parentLineItemId === item.id);
    const isEditingName = editingParent?.id === item.id;

    const saveName = async () => {
      const val = editingParent?.value.trim() || "";
      setEditingParent(null);
      if (val && val !== item.trade) {
        try {
          await apiPatch(`/api/line-items/${item.id}`, { trade: val });
          invalidateJob();
          flashRow(String(item.id), "success");
        } catch {
          flashRow(String(item.id), "error");
          toast({ title: "Failed to save trade group name", variant: "destructive" });
        }
      }
    };

    const handleAddChild = (e: React.MouseEvent) => {
      e.stopPropagation();
      // Always show the form immediately; reason is collected at save time
      const newRow: NewChildRow = { tempId: tempId(), parentLineItemId: item.id, trade: "", description: "", quantity: "", unit: "lot", pricePerUnit: "" };
      setNewChildRows(p => [...p, newRow]);
      if (!expandedParents.has(item.id)) setExpandedParents(p => { const n = new Set(p); n.add(item.id); return n; });
    };

    return (
      <>
        <tr
          ref={setNodeRef}
          style={dragStyle}
          className={`border-b border-slate-200 transition-colors duration-700 ${flash === "success" ? "bg-green-50" : flash === "error" ? "bg-red-50" : "bg-slate-50"} ${bulkMode ? "cursor-pointer hover:bg-slate-100/80" : "cursor-pointer hover:bg-slate-100/80"}`}
          onClick={() => bulkMode ? toggleParentChildren(children) : toggleParent(item.id)}
        >
          {/* Drag handle — only when canEdit and not in bulk mode */}
          {canEdit && !bulkMode && (
            <td className="pl-2 py-3 align-middle w-7" onClick={e => e.stopPropagation()}>
              <div
                {...attributes}
                {...listeners}
                className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 flex items-center justify-center"
                title="Drag to reorder"
              >
                <GripVertical className="w-4 h-4" />
              </div>
            </td>
          )}
          {bulkMode && (
            <td className="pl-4 py-3 align-middle w-8">
              <input type="checkbox" checked={allSelected}
                ref={el => { if (el) el.indeterminate = someSelected; }}
                readOnly onClick={e => e.stopPropagation()}
                className="w-4 h-4 accent-primary cursor-pointer" />
            </td>
          )}
          <td className={`${bulkMode ? "pr-4" : canEdit ? "pl-1 pr-4" : "px-6"} py-3 align-middle`}>
            <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
              {!bulkMode && (
                <span onClick={() => toggleParent(item.id)}>
                  {isExpanded
                    ? <ChevronDown className="w-4 h-4 text-slate-500 flex-shrink-0 cursor-pointer" />
                    : <ChevronRight className="w-4 h-4 text-slate-500 flex-shrink-0 cursor-pointer" />}
                </span>
              )}
              <GitBranch className="w-4 h-4 text-primary/60 flex-shrink-0" />
              {isEditingName ? (
                <input
                  autoFocus
                  value={editingParent?.value ?? item.trade}
                  onChange={e => setEditingParent(p => p ? { ...p, value: e.target.value } : null)}
                  onBlur={saveName}
                  onKeyDown={e => { if (e.key === "Enter") saveName(); if (e.key === "Escape") setEditingParent(null); }}
                  className="border border-primary/50 rounded px-2 py-0.5 text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20 bg-white"
                  onClick={e => e.stopPropagation()}
                />
              ) : (
                <span
                  className={`font-bold text-slate-900 text-base ${canEdit ? "cursor-pointer hover:bg-primary/5 px-1 rounded" : ""}`}
                  onClick={e => { e.stopPropagation(); if (canEdit) setEditingParent({ id: item.id, value: item.trade }); }}
                >
                  {item.trade}
                </span>
              )}
              <span className="text-xs text-slate-400 bg-slate-200 px-2 py-0.5 rounded-full flex-shrink-0">
                {children.length} sub-item{children.length !== 1 ? "s" : ""}
              </span>
              {someSelected && <span className="text-xs text-primary font-medium bg-primary/10 px-2 py-0.5 rounded-full">{childIds.filter(id => selectedIds.has(id)).length} selected</span>}
            </div>
          </td>
          <td className="px-4 py-3 align-middle hidden sm:table-cell text-slate-400 text-sm italic">— sub-items</td>
          <td className="px-4 py-3 align-middle text-right font-semibold text-slate-700">{formatMoney(childTotal)}</td>
          <td className="px-4 py-3 align-middle">
            {!bulkMode && canEdit && (
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" onClick={handleAddChild}
                  className="h-7 text-xs bg-white border-primary/30 text-primary hover:bg-primary/5">
                  <Plus className="w-3 h-3 mr-1" /> Add Line Item
                </Button>
                <button
                  onClick={e => { e.stopPropagation(); setDeleteTarget({ id: item.id, trade: item.trade, isGroup: true }); }}
                  className="p-1 text-slate-300 hover:text-red-500 rounded transition-colors"
                  title="Delete trade group"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </td>
        </tr>
        {isExpanded && (
          <>
            <DndContext
              sensors={dndSensors}
              collisionDetection={closestCenter}
              onDragStart={() => setIsDraggingRow(true)}
              onDragEnd={(e) => handleChildDragEnd(item.id, e)}
            >
              <SortableContext items={children.map(c => c.id)} strategy={verticalListSortingStrategy}>
                {children.map((child, idx) => <InlineLeafRow key={child.id} item={child} isChild index={idx} />)}
              </SortableContext>
            </DndContext>
            {newRowsForThisParent.map(r => <NewChildRowForm key={r.tempId} row={r} setNewChildRows={setNewChildRows} createChildItem={createChildItem} isPostSow={isPostSow} />)}
          </>
        )}
      </>
    );
  }

  // ── new parent row input ─────────────────────────────────────────────
  function NewParentRowInput() {
    const [open, setOpen] = useState(true);
    const { data: trades = [] } = useTrades();

    const cancel = () => { setAddingParent(false); setNewParentName(""); };

    const handleSelect = async (tradeName: string) => {
      setAddingParent(false);
      setNewParentName("");
      if (!tradeName.trim()) return;
      try {
        await createParentItem(tradeName.trim());
      } catch (e: unknown) {
        toast({ title: "Failed to create trade group", description: e instanceof Error ? e.message : "", variant: "destructive" });
      }
    };

    return (
      <tr className="bg-primary/5 border-l-2 border-primary/40">
        <td className="px-6 py-3" colSpan={4}>
          <div className="flex items-center gap-3">
            <GitBranch className="w-4 h-4 text-primary/60 flex-shrink-0" />
            <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) cancel(); }}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="border border-primary/50 rounded px-3 py-1.5 text-sm font-semibold w-full max-w-md text-left bg-white hover:bg-slate-50 flex items-center justify-between"
                >
                  <span className="text-slate-400 font-normal">Select trade group…</span>
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="p-0 w-80" align="start">
                <Command>
                  <CommandInput placeholder="Search trade groups…" autoFocus />
                  <CommandList>
                    <CommandEmpty>
                      <span className="text-xs text-slate-500">No matches. Add trade groups in <strong>Settings → Trade Groups</strong>.</span>
                    </CommandEmpty>
                    {trades.map(t => (
                      <CommandItem key={t.id} value={t.name} onSelect={() => handleSelect(t.name)}>
                        {t.name}
                      </CommandItem>
                    ))}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            <button type="button" onClick={cancel} className="text-xs text-slate-400 hover:text-slate-600 shrink-0">Cancel</button>
          </div>
        </td>
      </tr>
    );
  }

  // ── Mobile: Edit Line Item bottom sheet ─────────────────────────────
  function EditLineItemSheet({ item }: { item: LineItemWithChildren }) {
    const [itemName, setItemName] = useState(item.trade);
    const [nameTouched, setNameTouched] = useState(false);
    const [laborDesc, setLaborDesc] = useState(item.laborDescription ?? "");
    const [cmDesc, setCmDesc] = useState(item.constructionMaterialsDescription ?? "");
    const [dmDesc, setDmDesc] = useState(item.designMaterialsDescription ?? "");
    const [quantity, setQuantity] = useState(item.quantity);
    const [unit, setUnit] = useState(item.unit);
    const [pricePerUnit, setPricePerUnit] = useState(item.pricePerUnit);
    const [matQty, setMatQty] = useState(item.materialsQuantity ?? "");
    const [matUnit, setMatUnit] = useState(item.materialsUnit ?? "");
    const [matCpu, setMatCpu] = useState(item.materialsCostPerUnit ?? "");
    const [constrPurchaser, setConstrPurchaser] = useState(item.constructionMaterialsPurchaserType ?? "neumann_homes");
    const [desQty, setDesQty] = useState(item.designMaterialsQuantity ?? "");
    const [desUnit, setDesUnit] = useState(item.designMaterialsUnit ?? "");
    const [desCpu, setDesCpu] = useState(item.designMaterialsCostPerUnit ?? "");
    const [desPurchaser, setDesPurchaser] = useState(item.designMaterialsPurchaserType ?? "neumann_homes");
    const [contractorVal, setContractorVal] = useState<string>(
      item.assignedToUserId ? String(item.assignedToUserId) : item.placeholderName ? "__placeholder__" : ""
    );
    const [placeholderInput, setPlaceholderInput] = useState(item.placeholderName || "");
    const [deleteConfirm, setDeleteConfirm] = useState(false);
    const [saving, setSavingLocal] = useState(false);
    const [localReason, setLocalReason] = useState("");
    const [contractorTouched, setContractorTouched] = useState(false);
    const [contractorOpen, setContractorOpen] = useState(false);

    const qtyChanged = quantity !== item.quantity;
    const contractorError = contractorTouched && contractorVal === "";
    const ppuChanged = pricePerUnit !== item.pricePerUnit;
    // postSowAddition items already carry a reason from creation — don't ask again
    const needsReason = isPostSow && canEdit && !item.postSowAddition && (qtyChanged || ppuChanged);
    const reasonLen = localReason.trim().length;
    const nameError = nameTouched && !itemName.trim();
    const laborTotal = (parseFloat(quantity) || 0) * (parseFloat(pricePerUnit) || 0);
    const matsTotal = (parseFloat(matQty) || 0) * (parseFloat(matCpu) || 0);
    const desTotal = (parseFloat(desQty) || 0) * (parseFloat(desCpu) || 0);
    const total = laborTotal + matsTotal + desTotal;

    const handleSave = async () => {
      if (!itemName.trim()) { setNameTouched(true); return; }
      if (contractorVal === "") { setContractorTouched(true); return; }
      setSavingLocal(true);
      try {
        if (itemName !== item.trade) await saveField(item.id, "trade", itemName);
        if (laborDesc !== (item.laborDescription ?? "")) await saveField(item.id, "laborDescription", laborDesc);
        if (unit !== item.unit) await saveField(item.id, "unit", unit);
        if (qtyChanged) {
          // postSowAddition items don't need a pm-edit audit — they already have one from creation
          if (isPostSow && canEdit && !item.postSowAddition) {
            await apiPost(`/api/jobs/${jobId}/line-items/${item.id}/pm-edit`, { field: "quantity", value: quantity, reason: localReason.trim() });
            invalidateJob();
          } else {
            await saveField(item.id, "quantity", quantity);
          }
        }
        if (ppuChanged) {
          if (isPostSow && canEdit && !item.postSowAddition) {
            await apiPost(`/api/jobs/${jobId}/line-items/${item.id}/pm-edit`, { field: "pricePerUnit", value: pricePerUnit, reason: localReason.trim() });
            invalidateJob();
          } else {
            await saveField(item.id, "pricePerUnit", pricePerUnit);
          }
        }
        if (isPrivileged && !isContractor) {
          const matQtyChanged = matQty !== (item.materialsQuantity ?? "");
          const matUnitChanged = matUnit !== (item.materialsUnit ?? "");
          const matCpuChanged = matCpu !== (item.materialsCostPerUnit ?? "");
          const constrPurchaserChanged = constrPurchaser !== (item.constructionMaterialsPurchaserType ?? "neumann_homes");
          const desQtyChanged = desQty !== (item.designMaterialsQuantity ?? "");
          const desUnitChanged = desUnit !== (item.designMaterialsUnit ?? "");
          const desCpuChanged = desCpu !== (item.designMaterialsCostPerUnit ?? "");
          const desPurchaserChanged = desPurchaser !== (item.designMaterialsPurchaserType ?? "neumann_homes");
          const cmDescChanged = cmDesc !== (item.constructionMaterialsDescription ?? "");
          const dmDescChanged = dmDesc !== (item.designMaterialsDescription ?? "");

          const needsPatch = matQtyChanged || matUnitChanged || matCpuChanged || constrPurchaserChanged
            || desQtyChanged || desUnitChanged || desCpuChanged || desPurchaserChanged
            || cmDescChanged || dmDescChanged;

          if (needsPatch) {
            await apiPatch(`/api/line-items/${item.id}`, {
              materialsQuantity: matQty || null,
              materialsUnit: matUnit || null,
              materialsCostPerUnit: matCpu || null,
              constructionMaterialsPurchaserType: constrPurchaser,
              designMaterialsQuantity: desQty || null,
              designMaterialsUnit: desUnit || null,
              designMaterialsCostPerUnit: desCpu || null,
              designMaterialsPurchaserType: desPurchaser,
              constructionMaterialsDescription: cmDesc || null,
              designMaterialsDescription: dmDesc || null,
            });
            invalidateJob();
          }
        }
        if (contractorVal === "__clear__") {
          await saveAssignment(item.id, { assignedToUserId: null, placeholderName: null });
        } else if (contractorVal === "__placeholder__") {
          await saveAssignment(item.id, { assignedToUserId: null, placeholderName: placeholderInput.trim() || "TBD" });
        } else if (contractorVal && contractorVal !== String(item.assignedToUserId)) {
          await saveAssignment(item.id, { assignedToUserId: parseInt(contractorVal), placeholderName: null });
        }
        flashRow(String(item.id), "success");
        setMobileSheet(null);
        toast({ title: "Line item updated" });
      } catch {
        flashRow(String(item.id), "error");
      } finally {
        setSavingLocal(false);
      }
    };

    const handleDelete = async () => {
      if (!deleteConfirm) { setDeleteConfirm(true); return; }
      setSavingLocal(true);
      try {
        await deleteLineItem.mutateAsync(item.id);
        setMobileSheet(null);
        toast({ title: "Line item deleted" });
      } finally {
        setSavingLocal(false);
      }
    };

    return (
      <BottomSheet
        open
        onClose={() => setMobileSheet(null)}
        title="Edit Line Item"
        footer={
          <>
            <Button className="w-full h-12" onClick={handleSave} disabled={saving || contractorError || (needsReason && reasonLen < 20)}>
              {saving ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Saving…</> : "Save"}
            </Button>
            {canEdit && (
              <Button
                variant="outline"
                className={`w-full h-11 ${deleteConfirm ? "border-red-400 text-red-600 bg-red-50 hover:bg-red-100" : "border-red-200 text-red-500 hover:bg-red-50"}`}
                onClick={handleDelete}
                disabled={saving}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                {deleteConfirm ? "Tap again to confirm delete" : "Delete Line Item"}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <Label className="text-sm font-medium text-slate-700">
              Line Item Name <span className="text-red-500">*</span>
            </Label>
            <Input
              value={itemName}
              onChange={e => setItemName(e.target.value)}
              onBlur={() => setNameTouched(true)}
              className={`mt-1 h-11 ${nameError ? "border-red-400 focus-visible:ring-red-300" : ""}`}
              placeholder="e.g. Framing Labor"
            />
            {nameError && <p className="mt-1 text-xs text-red-500 font-medium">Name is required</p>}
          </div>

          {/* Labor section */}
          <div className="border border-blue-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-blue-50 border-b border-blue-100 flex items-center gap-2">
              <HardHat className="w-3.5 h-3.5 text-blue-600" />
              <span className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Labor</span>
            </div>
            <div className="px-4 py-3 grid grid-cols-3 gap-2">
              <div>
                <Label className="text-xs font-medium text-blue-700">Qty</Label>
                <Input type="number" value={quantity} onChange={e => setQuantity(e.target.value)} className="mt-1 h-11 text-sm" placeholder="1" />
                {isPostSow && canEdit && !item.postSowAddition && qtyChanged && (
                  <p className="text-xs text-amber-600 mt-1 leading-tight">Creates CO</p>
                )}
              </div>
              <div>
                <Label className="text-xs font-medium text-blue-700">Unit</Label>
                <Input value={unit} onChange={e => setUnit(e.target.value)} className="mt-1 h-11 text-sm" placeholder="sqft" />
              </div>
              <div>
                <Label className="text-xs font-medium text-blue-700">$/Unit</Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-400 text-sm pointer-events-none">$</span>
                  <Input type="number" value={pricePerUnit} onChange={e => setPricePerUnit(e.target.value)} className="pl-6 h-11 text-sm" placeholder="0.00" />
                </div>
                {isPostSow && canEdit && !item.postSowAddition && ppuChanged && (
                  <p className="text-xs text-amber-600 mt-1 leading-tight">Creates CO</p>
                )}
              </div>
            </div>
            <div className="px-4 pb-3 flex justify-between items-center">
              <span className="text-xs text-blue-600">Labor total</span>
              <span className="font-semibold text-blue-900">{formatMoney(laborTotal)}</span>
            </div>
            <div className="px-4 pb-3 border-t border-blue-100 pt-2">
              <Label className="text-xs font-medium text-blue-600">Description <span className="text-blue-300 font-normal">(optional)</span></Label>
              <Input value={laborDesc} onChange={e => setLaborDesc(e.target.value)} className="mt-1 h-9 text-sm border-blue-200" placeholder="e.g. frame exterior walls" />
            </div>
            <div className="px-4 pb-3 border-t border-blue-100 pt-3">
              <Label className="text-xs font-medium text-blue-700">Contractor (Labor) <span className="text-red-500">*</span></Label>
              <Popover open={contractorOpen} onOpenChange={setContractorOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={`mt-1 h-11 w-full flex items-center justify-between px-3 border rounded-md text-sm bg-white hover:bg-slate-50 transition-colors ${contractorError ? "border-red-400" : "border-input"}`}
                  >
                    <span className={!contractorVal || contractorVal === "__clear__" ? "text-slate-400" : "text-slate-900"}>
                      {!contractorVal || contractorVal === "__clear__"
                        ? "Assign contractor…"
                        : contractorVal === "__placeholder__"
                          ? "Set placeholder name…"
                          : contractors?.find(c => String(c.id) === contractorVal)?.name ?? "Assign contractor…"}
                    </span>
                    <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="p-0" style={{ width: "var(--radix-popover-trigger-width)" }} align="start">
                  <Command>
                    <CommandInput placeholder="Search contractor…" />
                    <CommandList>
                      <CommandEmpty>No contractor found.</CommandEmpty>
                      <CommandItem value="__clear__" onSelect={() => { setContractorVal("__clear__"); setContractorTouched(true); setContractorOpen(false); }}>
                        — TBD / Unassigned —
                        {contractorVal === "__clear__" && <Check className="ml-auto h-4 w-4 text-primary" />}
                      </CommandItem>
                      {contractors?.map(c => (
                        <CommandItem key={c.id} value={c.name ?? ""} onSelect={() => { setContractorVal(String(c.id)); setContractorTouched(true); setContractorOpen(false); }}>
                          {c.name}
                          {String(c.id) === contractorVal && <Check className="ml-auto h-4 w-4 text-primary" />}
                        </CommandItem>
                      ))}
                      <CommandItem value="set-placeholder" onSelect={() => { setContractorVal("__placeholder__"); setContractorTouched(true); setPlaceholderInput(item.placeholderName || ""); setContractorOpen(false); }}>
                        Set placeholder name…
                        {contractorVal === "__placeholder__" && <Check className="ml-auto h-4 w-4 text-primary" />}
                      </CommandItem>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              {contractorError && <p className="mt-1 text-xs text-red-500 font-medium">Contractor is required</p>}
              {contractorVal === "__placeholder__" && (
                <Input value={placeholderInput} onChange={e => setPlaceholderInput(e.target.value)} placeholder="e.g. TBD Plumber" className="mt-2 h-10 text-sm" />
              )}
            </div>
          </div>

          {/* Construction Materials section — privileged non-contractor only */}
          {isPrivileged && !isContractor && (
            <div className="border border-violet-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-violet-50 border-b border-violet-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-violet-600" />
                  <span className="text-xs font-semibold text-violet-700 uppercase tracking-wide">Construction Materials</span>
                </div>
                <select
                  value={constrPurchaser}
                  onChange={e => setConstrPurchaser(e.target.value)}
                  className="text-[11px] text-slate-600 bg-white border border-violet-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-violet-300"
                >
                  <option value="neumann_homes">Neumann Homes</option>
                  <option value="contractor">Contractor</option>
                </select>
              </div>
              <div className="px-4 py-3 grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs font-medium text-violet-700">Qty</Label>
                  <Input type="number" value={matQty} onChange={e => setMatQty(e.target.value)} className="mt-1 h-11 text-sm border-violet-200" placeholder="0" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-violet-700">Unit</Label>
                  <Input value={matUnit} onChange={e => setMatUnit(e.target.value)} className="mt-1 h-11 text-sm border-violet-200" placeholder="each" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-violet-700">$/Unit</Label>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-violet-400 text-sm pointer-events-none">$</span>
                    <Input type="number" value={matCpu} onChange={e => setMatCpu(e.target.value)} className="pl-6 h-11 text-sm border-violet-200" placeholder="0.00" />
                  </div>
                </div>
              </div>
              <div className="px-4 pb-3 flex justify-between items-center">
                <span className="text-xs text-slate-500">Const. materials total</span>
                <span className="font-semibold text-violet-700">{formatMoney(matsTotal)}</span>
              </div>
              <div className="px-4 pb-3 border-t border-violet-100 pt-2">
                <Label className="text-xs font-medium text-violet-500">Description <span className="text-violet-300 font-normal">(optional)</span></Label>
                <Input value={cmDesc} onChange={e => setCmDesc(e.target.value)} className="mt-1 h-9 text-sm border-violet-200" placeholder="e.g. cedar siding boards" />
              </div>
            </div>
          )}

          {/* Design Materials section — privileged non-contractor only */}
          {isPrivileged && !isContractor && (
            <div className="border border-teal-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-teal-50 border-b border-teal-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-teal-600" />
                  <span className="text-xs font-semibold text-teal-700 uppercase tracking-wide">Design Materials</span>
                </div>
                <select
                  value={desPurchaser}
                  onChange={e => setDesPurchaser(e.target.value)}
                  className="text-[11px] text-slate-600 bg-white border border-teal-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-teal-300"
                >
                  <option value="neumann_homes">Neumann Homes</option>
                  <option value="contractor">Contractor</option>
                </select>
              </div>
              <div className="px-4 py-3 grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs font-medium text-teal-700">Qty</Label>
                  <Input type="number" value={desQty} onChange={e => setDesQty(e.target.value)} className="mt-1 h-11 text-sm border-teal-200" placeholder="0" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-teal-700">Unit</Label>
                  <Input value={desUnit} onChange={e => setDesUnit(e.target.value)} className="mt-1 h-11 text-sm border-teal-200" placeholder="each" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-teal-700">$/Unit</Label>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-teal-400 text-sm pointer-events-none">$</span>
                    <Input type="number" value={desCpu} onChange={e => setDesCpu(e.target.value)} className="pl-6 h-11 text-sm border-teal-200" placeholder="0.00" />
                  </div>
                </div>
              </div>
              <div className="px-4 pb-3 flex justify-between items-center">
                <span className="text-xs text-slate-500">Design materials total</span>
                <span className="font-semibold text-teal-700">{formatMoney(desTotal)}</span>
              </div>
              <div className="px-4 pb-3 border-t border-teal-100 pt-2">
                <Label className="text-xs font-medium text-teal-500">Description <span className="text-teal-300 font-normal">(optional)</span></Label>
                <Input value={dmDesc} onChange={e => setDmDesc(e.target.value)} className="mt-1 h-9 text-sm border-teal-200" placeholder="e.g. paint color TBD" />
              </div>
            </div>
          )}

          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex justify-between items-center">
            <span className="text-sm font-medium text-slate-600">Total Budget</span>
            <span className="text-xl font-bold text-slate-900">{formatMoney(total)}</span>
          </div>

          {needsReason && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-xs font-semibold text-amber-800">This job's SOW has been submitted. Saving will create a change order.</p>
              </div>
              <textarea
                value={localReason}
                onChange={e => setLocalReason(e.target.value)}
                placeholder="Reason for change (min 20 characters)…"
                rows={2}
                className="w-full resize-none border border-amber-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-200 bg-white"
              />
              <p className={`text-xs font-medium ${reasonLen >= 20 ? "text-green-600" : "text-amber-600"}`}>
                {reasonLen >= 20 ? "✓ Minimum met" : `${20 - reasonLen} more chars needed`}
              </p>
            </div>
          )}
        </div>
      </BottomSheet>
    );
  }

  // ── Mobile: Add Line Item bottom sheet ───────────────────────────────
  function AddLineItemSheet({ parentId, parentTrade }: { parentId: number; parentTrade: string }) {
    const [itemName, setItemName] = useState("");
    const [nameTouched, setNameTouched] = useState(false);
    const [laborDesc, setLaborDesc] = useState("");
    const [cmDesc, setCmDesc] = useState("");
    const [dmDesc, setDmDesc] = useState("");
    const [quantity, setQuantity] = useState("");
    const [unit, setUnit] = useState("lot");
    const [pricePerUnit, setPricePerUnit] = useState("");
    const [matQty, setMatQty] = useState("");
    const [matUnit, setMatUnit] = useState("");
    const [matCpu, setMatCpu] = useState("");
    const [constrPurchaser, setConstrPurchaser] = useState("neumann_homes");
    const [desQty, setDesQty] = useState("");
    const [desUnit, setDesUnit] = useState("");
    const [desCpu, setDesCpu] = useState("");
    const [desPurchaser, setDesPurchaser] = useState("neumann_homes");
    const [contractorVal, setContractorVal] = useState("");
    const [placeholderInput, setPlaceholderInput] = useState("");
    const [pendingReason, setPendingReason] = useState("");
    const [reasonDialog, setReasonDialog] = useState(false);
    const [saving, setSavingLocal] = useState(false);
    const [contractorTouched, setContractorTouched] = useState(false);
    const [contractorOpen, setContractorOpen] = useState(false);

    const laborTotal = (parseFloat(quantity) || 0) * (parseFloat(pricePerUnit) || 0);
    const contractorError = contractorTouched && contractorVal === "";
    const matsTotal = (parseFloat(matQty) || 0) * (parseFloat(matCpu) || 0);
    const desTotal = (parseFloat(desQty) || 0) * (parseFloat(desCpu) || 0);
    const total = laborTotal + matsTotal + desTotal;
    const reasonLen = pendingReason.trim().length;
    const nameError = nameTouched && !itemName.trim();

    const doAdd = async (reason: string) => {
      setSavingLocal(true);
      try {
        await createChildItem({
          parentLineItemId: parentId,
          trade: itemName.trim(),
          description: "",
          laborDescription: laborDesc || null,
          constructionMaterialsDescription: (isPrivileged && !isContractor && cmDesc) ? cmDesc : null,
          designMaterialsDescription: (isPrivileged && !isContractor && dmDesc) ? dmDesc : null,
          quantity: quantity || "1",
          unit,
          pricePerUnit: pricePerUnit || "0",
          materialsQuantity: (isPrivileged && !isContractor && matQty) ? matQty : null,
          materialsUnit: (isPrivileged && !isContractor && matUnit) ? matUnit : null,
          materialsCostPerUnit: (isPrivileged && !isContractor && matCpu) ? matCpu : null,
          constructionMaterialsPurchaserType: constrPurchaser,
          designMaterialsQuantity: (isPrivileged && !isContractor && desQty) ? desQty : null,
          designMaterialsUnit: (isPrivileged && !isContractor && desUnit) ? desUnit : null,
          designMaterialsCostPerUnit: (isPrivileged && !isContractor && desCpu) ? desCpu : null,
          designMaterialsPurchaserType: desPurchaser,
          ...(isPostSow && canEdit ? { postSowReason: reason } : {}),
        });
        setMobileSheet(null);
        toast({ title: "Line item added" });
      } catch (e: unknown) {
        setReasonDialog(false);
        toast({ title: "Failed to add line item", description: e instanceof Error ? e.message : "", variant: "destructive" });
      } finally {
        setSavingLocal(false);
      }
    };

    const handleAdd = () => {
      if (!itemName.trim()) { setNameTouched(true); return; }
      if (contractorVal === "") { setContractorTouched(true); return; }
      if (isPostSow && canEdit) {
        setPendingReason("");
        setReasonDialog(true);
        return;
      }
      doAdd("");
    };

    return (
      <>
      <BottomSheet
        open
        onClose={() => setMobileSheet(null)}
        title="Add Line Item"
        footer={
          <>
            <Button className="w-full h-12" onClick={handleAdd} disabled={saving || contractorError}>
              {saving ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Adding…</> : "Add Line Item"}
            </Button>
            <Button variant="outline" className="w-full h-11" onClick={() => setMobileSheet(null)}>Cancel</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="bg-primary/5 border border-primary/20 rounded-xl px-3 py-2.5">
            <p className="text-xs text-slate-500 mb-0.5">Adding to:</p>
            <p className="text-sm font-bold text-slate-800">{parentTrade}</p>
          </div>
          {isPostSow && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <p className="text-xs font-semibold text-amber-800">Post-SOW addition — you'll provide a reason before saving.</p>
            </div>
          )}
          <div>
            <Label className="text-sm font-medium text-slate-700">
              Line Item Name <span className="text-red-500">*</span>
            </Label>
            <Input
              autoFocus
              value={itemName}
              onChange={e => { setItemName(e.target.value); }}
              onBlur={() => setNameTouched(true)}
              className={`mt-1 h-11 ${nameError ? "border-red-400 focus-visible:ring-red-300" : ""}`}
              placeholder="e.g. Framing Labor, Electrical Rough-In"
            />
            {nameError && <p className="mt-1 text-xs text-red-500 font-medium">Name is required</p>}
          </div>

          {/* Labor section */}
          <div className="border border-blue-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-blue-50 border-b border-blue-100">
              <span className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Labor</span>
            </div>
            <div className="px-4 py-3 grid grid-cols-3 gap-2">
              <div>
                <Label className="text-xs font-medium text-blue-700">Qty</Label>
                <Input type="number" value={quantity} onChange={e => setQuantity(e.target.value)} className="mt-1 h-11 text-sm" placeholder="1" />
              </div>
              <div>
                <Label className="text-xs font-medium text-blue-700">Unit</Label>
                <Input value={unit} onChange={e => setUnit(e.target.value)} className="mt-1 h-11 text-sm" placeholder="sqft" />
              </div>
              <div>
                <Label className="text-xs font-medium text-blue-700">$/Unit</Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-400 text-sm pointer-events-none">$</span>
                  <Input type="number" value={pricePerUnit} onChange={e => setPricePerUnit(e.target.value)} className="pl-6 h-11 text-sm" placeholder="0.00" />
                </div>
              </div>
            </div>
            <div className="px-4 pb-3 border-t border-blue-100 pt-2">
              <Label className="text-xs font-medium text-blue-600">Description <span className="text-blue-300 font-normal">(optional)</span></Label>
              <Input value={laborDesc} onChange={e => setLaborDesc(e.target.value)} className="mt-1 h-9 text-sm border-blue-200" placeholder="e.g. frame exterior walls" />
            </div>
          </div>

          {/* Construction Materials section — privileged non-contractor only */}
          {isPrivileged && !isContractor && (
            <div className="border border-violet-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-violet-50 border-b border-violet-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-violet-600" />
                  <span className="text-xs font-semibold text-violet-700 uppercase tracking-wide">Const. Materials (optional)</span>
                </div>
                <select
                  value={constrPurchaser}
                  onChange={e => setConstrPurchaser(e.target.value)}
                  className="text-[11px] text-slate-600 bg-white border border-violet-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-violet-300"
                >
                  <option value="neumann_homes">Neumann Homes</option>
                  <option value="contractor">Contractor</option>
                </select>
              </div>
              <div className="px-4 py-3 grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs font-medium text-violet-700">Qty</Label>
                  <Input type="number" value={matQty} onChange={e => setMatQty(e.target.value)} className="mt-1 h-11 text-sm border-violet-200" placeholder="0" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-violet-700">Unit</Label>
                  <Input value={matUnit} onChange={e => setMatUnit(e.target.value)} className="mt-1 h-11 text-sm border-violet-200" placeholder="each" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-violet-700">$/Unit</Label>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-violet-400 text-sm pointer-events-none">$</span>
                    <Input type="number" value={matCpu} onChange={e => setMatCpu(e.target.value)} className="pl-6 h-11 text-sm border-violet-200" placeholder="0.00" />
                  </div>
                </div>
              </div>
              <div className="px-4 pb-3 border-t border-violet-100 pt-2">
                <Label className="text-xs font-medium text-violet-500">Description <span className="text-violet-300 font-normal">(optional)</span></Label>
                <Input value={cmDesc} onChange={e => setCmDesc(e.target.value)} className="mt-1 h-9 text-sm border-violet-200" placeholder="e.g. cedar siding boards" />
              </div>
            </div>
          )}

          {/* Design Materials section — privileged non-contractor only */}
          {isPrivileged && !isContractor && (
            <div className="border border-teal-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-teal-50 border-b border-teal-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-teal-600" />
                  <span className="text-xs font-semibold text-teal-700 uppercase tracking-wide">Design Materials (optional)</span>
                </div>
                <select
                  value={desPurchaser}
                  onChange={e => setDesPurchaser(e.target.value)}
                  className="text-[11px] text-slate-600 bg-white border border-teal-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-teal-300"
                >
                  <option value="neumann_homes">Neumann Homes</option>
                  <option value="contractor">Contractor</option>
                </select>
              </div>
              <div className="px-4 py-3 grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs font-medium text-teal-700">Qty</Label>
                  <Input type="number" value={desQty} onChange={e => setDesQty(e.target.value)} className="mt-1 h-11 text-sm border-teal-200" placeholder="0" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-teal-700">Unit</Label>
                  <Input value={desUnit} onChange={e => setDesUnit(e.target.value)} className="mt-1 h-11 text-sm border-teal-200" placeholder="each" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-teal-700">$/Unit</Label>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-teal-400 text-sm pointer-events-none">$</span>
                    <Input type="number" value={desCpu} onChange={e => setDesCpu(e.target.value)} className="pl-6 h-11 text-sm border-teal-200" placeholder="0.00" />
                  </div>
                </div>
              </div>
              <div className="px-4 pb-3 border-t border-teal-100 pt-2">
                <Label className="text-xs font-medium text-teal-500">Description <span className="text-teal-300 font-normal">(optional)</span></Label>
                <Input value={dmDesc} onChange={e => setDmDesc(e.target.value)} className="mt-1 h-9 text-sm border-teal-200" placeholder="e.g. paint color TBD" />
              </div>
            </div>
          )}

          {total > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex justify-between items-center">
              <span className="text-sm font-medium text-slate-600">Total Budget</span>
              <span className="text-xl font-bold text-slate-900">{formatMoney(total)}</span>
            </div>
          )}
          <div>
            <Label className="text-sm font-medium text-slate-700">Contractor <span className="text-red-500">*</span></Label>
            <Popover open={contractorOpen} onOpenChange={setContractorOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={`mt-1 h-11 w-full flex items-center justify-between px-3 border rounded-md text-sm bg-white hover:bg-slate-50 transition-colors ${contractorError ? "border-red-400" : "border-input"}`}
                >
                  <span className={!contractorVal ? "text-slate-400" : "text-slate-900"}>
                    {!contractorVal
                      ? "Assign contractor…"
                      : contractorVal === "__placeholder__"
                        ? "Set placeholder name…"
                        : contractors?.find(c => String(c.id) === contractorVal)?.name ?? "Assign contractor…"}
                  </span>
                  <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="p-0" style={{ width: "var(--radix-popover-trigger-width)" }} align="start">
                <Command>
                  <CommandInput placeholder="Search contractor…" />
                  <CommandList>
                    <CommandEmpty>No contractor found.</CommandEmpty>
                    {contractors?.map(c => (
                      <CommandItem key={c.id} value={c.name ?? ""} onSelect={() => { setContractorVal(String(c.id)); setContractorTouched(true); setPlaceholderInput(""); setContractorOpen(false); }}>
                        {c.name}
                        {String(c.id) === contractorVal && <Check className="ml-auto h-4 w-4 text-primary" />}
                      </CommandItem>
                    ))}
                    <CommandItem value="set-placeholder" onSelect={() => { setContractorVal("__placeholder__"); setContractorTouched(true); setContractorOpen(false); }}>
                      Set placeholder name (TBD)…
                      {contractorVal === "__placeholder__" && <Check className="ml-auto h-4 w-4 text-primary" />}
                    </CommandItem>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {contractorError && <p className="mt-1 text-xs text-red-500 font-medium">Contractor is required</p>}
            {contractorVal === "__placeholder__" && (
              <Input value={placeholderInput} onChange={e => setPlaceholderInput(e.target.value)} placeholder="e.g. TBD Plumber" className="mt-2 h-10 text-sm" />
            )}
          </div>
        </div>
      </BottomSheet>

      {/* Post-SOW reason dialog — shown after user taps "Add Line Item" */}
      <Dialog open={reasonDialog} onOpenChange={open => !open && setReasonDialog(false)}>
        <DialogContent className="max-w-sm mx-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="w-5 h-5" />
              Why is this being added?
            </DialogTitle>
          </DialogHeader>
          <div className="py-3 space-y-3">
            <p className="text-sm text-slate-600">This item is being added after the SOW was submitted. Provide a brief justification.</p>
            <Textarea
              autoFocus
              value={pendingReason}
              onChange={e => setPendingReason(e.target.value)}
              placeholder="Explain why this wasn't in the original scope…"
              rows={3}
              className="resize-none"
            />
            <p className={`text-xs font-medium ${reasonLen >= 20 ? "text-green-600" : "text-amber-600"}`}>
              {reasonLen >= 20 ? "✓ Good to go" : `${20 - reasonLen} more character${20 - reasonLen === 1 ? "" : "s"} needed`}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReasonDialog(false)} disabled={saving}>Cancel</Button>
            <Button
              onClick={() => doAdd(pendingReason.trim())}
              disabled={reasonLen < 20 || saving}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Line Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>
    );
  }

  // ── Mobile: Add Trade Group bottom sheet ─────────────────────────────
  function AddTradeGroupSheet() {
    const [selected, setSelected] = useState("");
    const [search, setSearch] = useState("");
    const [saving, setSavingLocal] = useState(false);
    const { data: trades = [] } = useTrades();

    const filtered = trades.filter(t => t.name.toLowerCase().includes(search.toLowerCase()));

    const handleAdd = async (tradeName: string) => {
      if (!tradeName.trim()) return;
      setSavingLocal(true);
      try {
        await createParentItem(tradeName.trim());
        setMobileSheet(null);
        toast({ title: "Trade group added" });
      } catch (e: unknown) {
        toast({ title: "Failed to add trade group", description: e instanceof Error ? e.message : "", variant: "destructive" });
      } finally {
        setSavingLocal(false);
      }
    };

    return (
      <BottomSheet
        open
        onClose={() => setMobileSheet(null)}
        title="Add Trade Group"
        footer={
          <>
            <Button className="w-full h-12" onClick={() => handleAdd(selected)} disabled={saving || !selected.trim()}>
              {saving ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Adding…</> : "Add Trade Group"}
            </Button>
            <Button variant="outline" className="w-full h-11" onClick={() => setMobileSheet(null)}>Cancel</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label className="text-sm font-medium text-slate-700">Trade group</Label>
            <Input
              autoFocus
              value={search}
              onChange={e => { setSearch(e.target.value); setSelected(""); }}
              className="mt-1 h-12 text-base"
              placeholder="Search trade groups…"
            />
          </div>
          {trades.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-4">No trade groups configured. Add them in <strong>Settings → Trade Groups</strong>.</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-2">No matches found.</p>
          ) : (
            <div className="border rounded-lg divide-y max-h-60 overflow-y-auto">
              {filtered.map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setSelected(t.name); setSearch(t.name); }}
                  className={`w-full text-left px-4 py-3 text-sm font-medium transition-colors ${selected === t.name ? "bg-primary/10 text-primary" : "hover:bg-slate-50 text-slate-800"}`}
                >
                  {selected === t.name && <Check className="inline w-4 h-4 mr-2 text-primary" />}
                  {t.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>
    );
  }

  // ── Mobile: Stacked trade group cards ────────────────────────────────
  function MobileSowCards() {
    return (
      <div className="space-y-3">
        {lineItems.map(item => {
          if (!item.isGroup && !(item.children?.length > 0)) return null;
          const isExpanded = mobileExpandedCards.has(item.id);
          const childTotal = item.children.reduce((s, c) => {
            const cb = budgetByItemId[c.id];
            return s + (cb ? cb.totalAuthorized : Number(c.totalBudgeted));
          }, 0);

          return (
            <div key={item.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <button
                className="w-full px-4 py-3.5 flex items-center justify-between bg-slate-50 active:bg-slate-100 transition-colors text-left"
                onClick={() => setMobileExpandedCards(prev => {
                  const n = new Set(prev);
                  n.has(item.id) ? n.delete(item.id) : n.add(item.id);
                  return n;
                })}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <GitBranch className="w-4 h-4 text-primary/60 flex-shrink-0" />
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900 text-sm">{item.trade}</span>
                    <span className="text-xs text-slate-400 ml-2">{item.children.length} item{item.children.length !== 1 ? "s" : ""}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 flex-shrink-0 ml-2">
                  <span className="font-semibold text-slate-900 text-sm">{formatMoney(childTotal)}</span>
                  {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                </div>
              </button>

              {isExpanded && (
                <div className="divide-y divide-slate-100">
                  {item.children.map(child => {
                    const cb = budgetByItemId[child.id];
                    const displayTotal = cb ? cb.totalAuthorized : Number(child.totalBudgeted);
                    const flash = flashRows[String(child.id)];
                    const contractorName = child.assignedToUserId ? child.assignedToUserName : child.placeholderName ?? null;

                    return (
                      <button
                        key={child.id}
                        className={`w-full px-4 py-3 text-left transition-colors duration-700 ${flash === "success" ? "bg-green-50" : flash === "error" ? "bg-red-50" : "active:bg-slate-50"} ${canEdit ? "cursor-pointer" : "cursor-default"}`}
                        onClick={() => { if (canEdit) setMobileSheet({ type: "editChild", item: child }); }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                              <span className="font-medium text-slate-900 text-sm leading-snug">{child.name || child.trade || child.description}</span>
                              {child.postSowAddition && (
                                <span className="text-xs bg-orange-100 text-orange-700 border border-orange-200 px-1.5 py-0.5 rounded-full font-medium flex-shrink-0">Post-SOW</span>
                              )}
                            </div>
                            {child.description && child.description !== child.trade && (
                              <p className="text-xs text-slate-500 mt-0.5 leading-snug">{child.description}</p>
                            )}
                            <p className="text-xs text-blue-600 mt-0.5">
                              <span className="font-medium">Labor:</span> {child.quantity} {child.unit} × {formatMoney(child.pricePerUnit)}
                            </p>
                            {child.materialsQuantity && child.materialsCostPerUnit && (
                              <p className="text-xs text-violet-600 mt-0.5">
                                <span className="font-medium">CM:</span> {child.materialsQuantity} {child.materialsUnit} × {formatMoney(child.materialsCostPerUnit)}
                              </p>
                            )}
                            {child.designMaterialsQuantity && child.designMaterialsCostPerUnit && (
                              <p className="text-xs text-teal-600 mt-0.5">
                                <span className="font-medium">DM:</span> {child.designMaterialsQuantity} {child.designMaterialsUnit} × {formatMoney(child.designMaterialsCostPerUnit)}
                              </p>
                            )}
                            {contractorName ? (
                              <p className="text-xs text-slate-500 mt-0.5">{contractorName}</p>
                            ) : (
                              <p className="text-xs text-red-500 font-medium mt-0.5">TBD</p>
                            )}
                          </div>
                          <div className="text-right flex-shrink-0">
                            {cb && cb.approvedChangeOrderTotal !== 0 ? (
                              <div className="flex flex-col items-end gap-0.5">
                                <div className="font-semibold text-slate-900 text-sm">{formatMoney(cb.totalAuthorized)}</div>
                                {cb.generalCOTotal !== 0 && <div className="text-xs text-emerald-600">+{formatMoney(cb.generalCOTotal)} CO</div>}
                                {cb.laborCOTotal !== 0 && <div className="text-xs text-blue-600">+{formatMoney(cb.laborCOTotal)} Labor CO</div>}
                                {cb.constructionMaterialsCOTotal !== 0 && <div className="text-xs text-amber-600">+{formatMoney(cb.constructionMaterialsCOTotal)} Const. Mat.</div>}
                                {cb.designMaterialsCOTotal !== 0 && <div className="text-xs text-purple-600">+{formatMoney(cb.designMaterialsCOTotal)} Design Mat.</div>}
                              </div>
                            ) : (
                              <span className="font-semibold text-slate-900 text-sm">{formatMoney(displayTotal)}</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  {canEdit && (
                    <button
                      className="w-full px-4 py-3.5 flex items-center gap-2 text-primary text-sm font-medium active:bg-primary/5 transition-colors"
                      onClick={() => setMobileSheet({ type: "addChild", parentId: item.id, parentTrade: item.trade })}
                    >
                      <Plus className="w-4 h-4" />Add Line Item
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {canEdit && (
          <button
            className="w-full h-12 rounded-2xl border-2 border-dashed border-primary/25 text-primary text-sm font-medium flex items-center justify-center gap-2 active:bg-primary/5 transition-colors"
            onClick={() => setMobileSheet({ type: "addParent" })}
          >
            <FolderPlus className="w-4 h-4" />Add Trade Group
          </button>
        )}

        {mobileSheet?.type === "editChild" && <EditLineItemSheet item={mobileSheet.item} />}
        {mobileSheet?.type === "addChild" && <AddLineItemSheet parentId={mobileSheet.parentId} parentTrade={mobileSheet.parentTrade} />}
        {mobileSheet?.type === "addParent" && <AddTradeGroupSheet />}
      </div>
    );
  }

  // ── bulk assign ──────────────────────────────────────────────────────
  const handleBulkAssign = async () => {
    const ids = Array.from(selectedIds);
    const count = ids.length;
    const payload = bulkAssignMode === "contractor"
      ? { assignedToUserId: parseInt(bulkContractor), placeholderName: null }
      : { assignedToUserId: null, placeholderName: bulkPlaceholder };
    setBulkPending(true);
    try {
      await bulkAssign.mutateAsync({ lineItemIds: ids, ...payload });
      setBulkAssignDialog(false);
      setSelectedIds(new Set());
      setBulkMode(false);
      toast({ title: `${count} item${count !== 1 ? "s" : ""} assigned successfully` });
    } catch (e: unknown) {
      toast({ title: "Failed to assign", variant: "destructive" });
    } finally {
      setBulkPending(false);
    }
  };

  // ── post-SOW confirm handler ─────────────────────────────────────────
  const handlePostSowConfirm = async () => {
    if (!postSowDialog || reasonLen < 20) return;
    setPostSowPending(true);
    try {
      const newRow: NewChildRow = {
        tempId: tempId(),
        parentLineItemId: postSowDialog.parentLineItemId,
        trade: "", description: "", quantity: "", unit: "lot", pricePerUnit: "",
        postSowReason: postSowReason.trim(),
      };
      setNewChildRows(p => [...p, newRow]);
      const pid = postSowDialog.parentLineItemId;
      if (pid !== null && !expandedParents.has(pid)) {
        setExpandedParents(p => { const n = new Set(p); n.add(pid); return n; });
      }
      setPostSowDialog(null);
      setPostSowReason("");
    } finally {
      setPostSowPending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-28">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link href="/jobs" className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-primary mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4 mr-1" />Back to Jobs
        </Link>

        {/* Job Header */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 mb-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none">
            <Building className="w-48 h-48" />
          </div>
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 relative z-10">
            <div>
              <Badge variant="outline" className={`${getStatusColor(job.status)} mb-3`}>
                {job.status.replace(/_/g, " ").toUpperCase()}
              </Badge>
              <h1 className="text-3xl sm:text-4xl font-display font-bold text-slate-900 tracking-tight leading-tight">{job.address}</h1>
              <p className="text-slate-500 mt-2 font-medium">Job ID #{job.id}</p>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                {jobTyped?.sqft && (
                  <span className="inline-flex items-center gap-1 text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full font-medium">
                    <Ruler className="w-3 h-3" />{jobTyped.sqft.toLocaleString()} sqft
                  </span>
                )}
                {jobTyped?.renovationType && (
                  <span className="inline-flex items-center text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full font-medium capitalize">
                    {jobTyped.renovationType.replace(/_/g, " ")}
                  </span>
                )}
                {canEdit && (
                  <button
                    onClick={() => {
                      setSqftEdit(jobTyped?.sqft?.toString() ?? "");
                      setRenovationTypeEdit(jobTyped?.renovationType ?? "");
                      setDetailsDialogOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-primary transition-colors"
                  >
                    <Pencil className="w-3 h-3" />
                    {jobTyped?.sqft || jobTyped?.renovationType ? "Edit" : "Add sqft / type"}
                  </button>
                )}
              </div>
            </div>
            <div className="bg-slate-50 rounded-xl p-5 border border-slate-100">
              <div className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">Total Budgeted</div>
              <div className="text-3xl font-display font-bold text-primary mb-4">{formatMoney(totalBudgeted)}</div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-blue-600 font-medium">Labor:</span>
                  <span className="text-blue-600 font-semibold">{formatMoney(totalLaborCost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-violet-600 font-medium">Construction Materials:</span>
                  <span className="text-violet-600 font-semibold">{formatMoney(totalConstructionMaterialsCost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-teal-600 font-medium">Design Materials:</span>
                  <span className="text-teal-600 font-semibold">{formatMoney(totalDesignMaterialsCost)}</span>
                </div>
              </div>
            </div>
          </div>
          {isPrivileged && (
            <div className="flex flex-wrap gap-3 mt-8 pt-6 border-t border-slate-100">
              <Link href={`/jobs/${job.id}/import`}>
                <Button variant="outline" className="bg-white">
                  <FileSpreadsheet className="w-4 h-4 mr-2" />Import CSV
                </Button>
              </Link>
            </div>
          )}
        </div>

        {/* Statement of Work */}
        <div className="flex items-center justify-between mb-4 px-1">
          <h2 className="text-xl font-display font-bold text-slate-900">
            Statement of Work ({countAllItems(lineItems)})
          </h2>
          {isPrivileged && lineItems.length > 0 && !isContractor && (
            <Button
              variant={bulkMode ? "default" : "outline"} size="sm"
              className={bulkMode ? "bg-primary text-white" : "bg-white"}
              onClick={() => { setBulkMode(!bulkMode); setSelectedIds(new Set()); if (!bulkMode) setExpandedParents(new Set(lineItems.filter(i => i.children?.length > 0).map(i => i.id))); }}
            >
              {bulkMode ? <><X className="w-4 h-4 mr-2" />Exit Bulk Select</> : <><CheckSquare className="w-4 h-4 mr-2" />Bulk Assign</>}
            </Button>
          )}
        </div>

        {lineItems.length === 0 && newChildRows.length === 0 && !addingParent ? (
          <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-12 text-center flex flex-col items-center">
            <FileSpreadsheet className="w-12 h-12 text-slate-300 mb-4" />
            <h3 className="text-lg font-bold text-slate-800">No line items yet</h3>
            <p className="text-slate-500 mb-6 max-w-sm">Import a CSV or add a trade group to build out the statement of work.</p>
            {canEdit && (
              <div className="flex gap-4">
                <Button onClick={() => setAddingParent(true)}><FolderPlus className="w-4 h-4 mr-2" />Add Trade Group</Button>
                <Link href={`/jobs/${job.id}/import`}><Button variant="outline">Import CSV</Button></Link>
              </div>
            )}
          </div>
        ) : isContractor ? (
          /* ── Contractor view ── */
          <div className="space-y-4">
            {lineItems.map(item => {
              const b = budgetByItemId[item.id];
              const isMissing = item.wasMissingFromSow;
              return (
                <Card key={item.id} className={`shadow-sm ${isMissing ? "border-amber-200 bg-amber-50/20" : "border-slate-200"}`}>
                  <CardContent className="p-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <span className="font-bold text-slate-900 text-base">{item.name || item.trade || item.description}</span>
                          {isMissing && (
                            <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full font-semibold">
                              <AlertTriangle className="w-3 h-3" /> Missing from Original SOW
                            </span>
                          )}
                          {b && (b.pendingAmount ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full font-semibold">
                              <Clock className="w-3 h-3" /> Payment Pending
                            </span>
                          )}
                        </div>
                        {item.description && item.description !== item.trade && (
                          <div className="text-sm text-slate-500 mt-0.5">{item.description}</div>
                        )}
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-0.5">Authorized</div>
                        <div className="font-bold text-slate-900">{b ? formatMoney(b.totalAuthorized) : formatMoney(item.totalBudgeted)}</div>
                      </div>
                    </div>
                    {b && (
                      <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden text-sm mb-4">
                        <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50"><span className="text-slate-500">Original budget</span><span className="font-medium text-slate-800">{formatMoney(Number(item.totalBudgeted))}</span></div>
                        <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50"><span className="text-slate-500">Approved change orders</span><span className="font-medium text-slate-800">+{formatMoney(b.approvedChangeOrderTotal)}</span></div>
                        <div className="flex justify-between items-center px-4 py-2.5 bg-white"><span className="font-semibold text-slate-700">Total authorized</span><span className="font-bold text-slate-900">{formatMoney(b.totalAuthorized)}</span></div>
                        <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50"><span className="text-slate-500">Drawn to date</span><span className="font-medium text-slate-700">{formatMoney(b.totalDrawn)}<span className="text-slate-400 text-xs ml-1.5">({b.percentDrawn.toFixed(0)}%)</span></span></div>
                        {(b.pendingAmount ?? 0) > 0 && (
                          <div className="flex justify-between items-center px-4 py-2.5 bg-amber-50 border-l-2 border-amber-300">
                            <span className="text-amber-700 font-medium flex items-center gap-1.5"><Clock className="w-3 h-3" />Pending review</span>
                            <span className="font-semibold text-amber-700">{formatMoney(b.pendingAmount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50"><span className="text-slate-500">Remaining</span><span className={`font-semibold ${b.remaining <= 0 ? "text-red-600" : "text-green-600"}`}>{formatMoney(b.remaining)}</span></div>
                      </div>
                    )}
                    <Link href={`/change-orders/new?jobId=${job.id}&lineItemId=${item.id}&trade=${encodeURIComponent(item.trade)}`}>
                      <Button variant="outline" size="sm" className="w-full border-primary/30 text-primary hover:bg-primary/5">
                        <FileDiff className="w-4 h-4 mr-1.5" />Request Change Order
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
            <div className="pt-4 flex flex-col gap-3">
              <Link href={`/jobs/${job.id}/draw-request/new`}>
                <Button className="w-full h-12 text-base font-semibold shadow-md hover:shadow-lg transition-all">
                  <TrendingUp className="w-5 h-5 mr-2" />Submit Payment Request
                </Button>
              </Link>
              <Link href="/missing-line-item-request/new">
                <Button variant="outline" className="w-full h-11 border-amber-200 text-amber-700 hover:bg-amber-50">
                  <AlertTriangle className="w-4 h-4 mr-2" />Report a Missing Line Item
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          /* ── Privileged view (mobile cards + desktop table) ── */
          <>
          <div className="md:hidden">
            <MobileSowCards />
          </div>
          <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            {bulkMode && (
              <div className="px-6 py-3 bg-primary/5 border-b border-primary/10 text-sm text-primary font-medium flex items-center gap-2">
                <CheckSquare className="w-4 h-4" />Click a trade group to select all its sub-items, or check individual items.
              </div>
            )}
            {canEdit && !bulkMode && (
              <div className="px-6 py-2.5 border-b border-slate-100 bg-slate-50/50 text-xs text-slate-400 flex items-center gap-1.5">
                <span>Click any cell to edit inline.</span>
                <span className="text-slate-300">·</span>
                <span>Changes save automatically when you click away.</span>
              </div>
            )}
            <DndContext
              sensors={dndSensors}
              collisionDetection={closestCenter}
              onDragStart={() => setIsDraggingRow(true)}
              onDragEnd={handleRootDragEnd}
            >
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium uppercase tracking-wider text-xs">
                  <tr>
                    {canEdit && !bulkMode && <th className="pl-2 py-3 w-7" />}
                    {bulkMode && <th className="pl-4 py-3 w-8" />}
                    <th className={canEdit && !bulkMode ? "pl-1 pr-4 py-3" : "px-6 py-3"}>Trade / Description</th>
                    <th className="px-4 py-3 hidden sm:table-cell">Qty · Unit · $/Unit</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Assignee</th>
                  </tr>
                </thead>
                <SortableContext items={localRootItems.map(i => i.id)} strategy={verticalListSortingStrategy}>
                  <tbody className="divide-y divide-slate-100">
                    {localRootItems.map((item, i) => {
                      if (item.isGroup || item.children?.length > 0) return <InlineParentRow key={item.id} item={item} />;
                      return <InlineLeafRow key={item.id} item={item} index={i} />;
                    })}
                    {/* New rows for root-level items */}
                    {newChildRows.filter(r => r.parentLineItemId === null).map(r => <NewChildRowForm key={r.tempId} row={r} setNewChildRows={setNewChildRows} createChildItem={createChildItem} />)}
                    {addingParent && <NewParentRowInput />}
                  </tbody>
                </SortableContext>
              </table>
            </div>
            </DndContext>
            {/* Bottom actions */}
            {canEdit && !bulkMode && (
              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/30">
                <Button
                  variant="ghost" size="sm"
                  onClick={() => { setAddingParent(true); setNewParentName(""); }}
                  className="text-primary hover:bg-primary/5 font-medium"
                >
                  <FolderPlus className="w-4 h-4 mr-2" />Add Trade Group
                </Button>
              </div>
            )}
          </div>
          </>
        )}

        {/* Materials Spending Section — privileged non-contractor only */}
        {isPrivileged && !isContractor && (() => {
          const allLeafItems = lineItems.flatMap(i => i.children?.length > 0 ? i.children : [i]);
          const totalMatBudget = allLeafItems.reduce((s, i) =>
            s + parseFloat(i.materialsTotal ?? "0") + parseFloat(i.designMaterialsTotal ?? "0"), 0);
          const totalMatSpent = (parseFloat(job?.constructionMaterialsActuals ?? "0") || 0) + (parseFloat(job?.designMaterialsActuals ?? "0") || 0);
          const matRemaining = totalMatBudget - totalMatSpent;
          const matPct = totalMatBudget > 0 ? Math.min((totalMatSpent / totalMatBudget) * 100, 100) : 0;
          const isMatOver = totalMatSpent > totalMatBudget && totalMatBudget > 0;

          return (
            <div className="mt-8">
              <button
                className="flex items-center gap-2 mb-3 text-left group w-full"
                onClick={() => setMatSpendOpen(v => !v)}
              >
                <Package className="w-5 h-5 text-violet-600 flex-shrink-0" />
                <h2 className="text-xl font-display font-bold text-slate-900">Materials Spending</h2>
                <div className="flex-1 h-px bg-slate-200 mx-2" />
                {matSpendOpen
                  ? <ChevronUp className="w-4 h-4 text-slate-400" />
                  : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              <AnimatePresence>
                {matSpendOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    {/* Summary bar */}
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 mb-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                        <div>
                          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Budgeted</div>
                          <div className="text-2xl font-display font-bold text-slate-900">{formatMoney(totalMatBudget)}</div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Spent</div>
                          <div className={`text-2xl font-display font-bold ${isMatOver ? "text-red-600" : "text-violet-600"}`}>{formatMoney(totalMatSpent)}</div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Remaining</div>
                          <div className={`text-2xl font-display font-bold ${matRemaining < 0 ? "text-red-600" : "text-emerald-600"}`}>{formatMoney(matRemaining)}</div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">% Used</div>
                          <div className={`text-2xl font-display font-bold ${isMatOver ? "text-red-600" : matPct >= 80 ? "text-yellow-600" : "text-slate-700"}`}>
                            {matPct.toFixed(0)}%
                          </div>
                        </div>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${isMatOver ? "bg-red-500" : matPct >= 80 ? "bg-yellow-400" : "bg-violet-500"}`}
                          style={{ width: `${matPct}%` }}
                        />
                      </div>
                      {totalMatBudget === 0 && (
                        <p className="mt-3 text-sm text-slate-400 italic">Set a materials budget by adding Labor and Materials splits to your line items in the SOW table above.</p>
                      )}
                    </div>

                    {/* Current spending inputs */}
                    {canEdit && (
                      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="text-sm font-semibold text-slate-700 mb-2 block">
                              Construction Materials Spend
                            </label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                value={job?.constructionMaterialsActuals ?? ""}
                                onChange={async (e) => {
                                  try {
                                    await updateJobDetails.mutateAsync({
                                      jobId,
                                      data: { constructionMaterialsActuals: e.target.value || "0" },
                                    });
                                  } catch (err) {
                                    toast({ title: "Failed to update", variant: "destructive" });
                                  }
                                }}
                                className="pl-7"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-sm font-semibold text-slate-700 mb-2 block">
                              Design Materials Spend
                            </label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                value={job?.designMaterialsActuals ?? ""}
                                onChange={async (e) => {
                                  try {
                                    await updateJobDetails.mutateAsync({
                                      jobId,
                                      data: { designMaterialsActuals: e.target.value || "0" },
                                    });
                                  } catch (err) {
                                    toast({ title: "Failed to update", variant: "destructive" });
                                  }
                                }}
                                className="pl-7"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })()}

        {/* SOW Submit button / submitted badge */}
        {canEdit && !isContractor && jobStatus === "under_contract" && (
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              className="w-full sm:w-auto h-12 px-8 text-base font-semibold bg-green-600 hover:bg-green-700 text-white shadow-sm"
              onClick={() => setSowConfirmOpen(true)}
            >
              <Send className="w-5 h-5 mr-2" />
              Submit Budget and SOW
            </Button>
            <Button
              variant="outline"
              className="w-full sm:w-auto h-12 px-6 text-base font-semibold border-primary/30 text-primary hover:bg-primary/5"
              onClick={() => { setLoadTemplateSelected(null); setLoadTemplateMode(null); setLoadTemplateOpen(true); }}
            >
              <LayoutTemplate className="w-5 h-5 mr-2" />
              Load Template
            </Button>
          </div>
        )}
        {!isContractor && isPrivileged && jobStatus !== "under_contract" && canEdit && (
          <div className="mt-6">
            <Button
              variant="outline"
              className="h-10 px-5 text-sm font-semibold border-primary/30 text-primary hover:bg-primary/5"
              onClick={() => { setLoadTemplateSelected(null); setLoadTemplateMode(null); setLoadTemplateOpen(true); }}
            >
              <LayoutTemplate className="w-4 h-4 mr-2" />
              Load Template
            </Button>
          </div>
        )}
        {canEdit && !isContractor && sowSubmittedAt && (
          <div className="mt-6">
            <div className="inline-flex items-center gap-2 bg-green-50 border border-green-200 text-green-800 px-4 py-2.5 rounded-xl font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
              SOW Submitted —{" "}
              {new Date(sowSubmittedAt).toLocaleString("en-US", {
                month: "short", day: "numeric", year: "numeric",
                hour: "numeric", minute: "2-digit",
              })}
            </div>
          </div>
        )}
      </main>

      {/* Bulk assign floating bar */}
      <AnimatePresence>
        {bulkMode && selectedIds.size > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50"
          >
            <div className="flex items-center gap-3 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold">{selectedIds.size}</div>
                <span className="text-sm font-medium">{selectedIds.size} item{selectedIds.size !== 1 ? "s" : ""} selected</span>
              </div>
              <div className="w-px h-5 bg-slate-600" />
              <Button size="sm" className="bg-primary hover:bg-primary/90 text-white h-8 px-4"
                onClick={() => { setBulkAssignDialog(true); setBulkAssignMode("contractor"); setBulkContractor(""); setBulkPlaceholder(""); }}>
                <Users className="w-3.5 h-3.5 mr-1.5" />Assign All
              </Button>
              <button className="text-slate-400 hover:text-white transition-colors" onClick={() => setSelectedIds(new Set())} title="Clear selection">
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk assign dialog */}
      <Dialog open={bulkAssignDialog} onOpenChange={open => !open && setBulkAssignDialog(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bulk Assign</DialogTitle>
            <DialogDescription>Assign {selectedIds.size} selected item{selectedIds.size !== 1 ? "s" : ""} to a contractor or set a placeholder.</DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-6">
            <div className="flex p-1 bg-slate-100 rounded-lg">
              <button className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${bulkAssignMode === "contractor" ? "bg-white shadow-sm text-slate-900" : "text-slate-500 hover:text-slate-700"}`} onClick={() => setBulkAssignMode("contractor")}>Existing Contractor</button>
              <button className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${bulkAssignMode === "placeholder" ? "bg-white shadow-sm text-slate-900" : "text-slate-500 hover:text-slate-700"}`} onClick={() => setBulkAssignMode("placeholder")}>Placeholder Name</button>
            </div>
            {bulkAssignMode === "contractor" ? (
              <div className="space-y-3">
                <Label>Select Contractor</Label>
                <Select value={bulkContractor} onValueChange={setBulkContractor}>
                  <SelectTrigger><SelectValue placeholder="Select from list…" /></SelectTrigger>
                  <SelectContent>
                    {contractors?.map(c => <SelectItem key={c.id} value={c.id.toString()}>{c.name} {c.companyName ? `(${c.companyName})` : ""}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-3">
                <Label>Placeholder Name</Label>
                <Input placeholder="e.g., TBD Plumber" value={bulkPlaceholder} onChange={e => setBulkPlaceholder(e.target.value)} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkAssignDialog(false)}>Cancel</Button>
            <Button onClick={handleBulkAssign} disabled={bulkPending || (bulkAssignMode === "contractor" ? !bulkContractor : !bulkPlaceholder.trim())}>
              {bulkPending ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Saving…</> : `Assign ${selectedIds.size} Items`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Job details edit dialog (sqft + renovationType) */}
      <Dialog open={detailsDialogOpen} onOpenChange={open => !open && setDetailsDialogOpen(false)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ruler className="w-4 h-4 text-primary" />
              Job Details
            </DialogTitle>
            <DialogDescription>Update square footage and renovation type for analytics.</DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-4">
            <div>
              <Label className="text-sm font-medium mb-1.5 block">Square Footage</Label>
              <Input
                type="number"
                placeholder="e.g. 2400"
                value={sqftEdit}
                onChange={e => setSqftEdit(e.target.value)}
                min="1"
                className="h-10"
              />
            </div>
            <div>
              <Label className="text-sm font-medium mb-1.5 block">Renovation Type</Label>
              <Select value={renovationTypeEdit || "_none"} onValueChange={v => setRenovationTypeEdit(v === "_none" ? "" : v)}>
                <SelectTrigger className="h-10">
                  <SelectValue placeholder="Select type…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">None</SelectItem>
                  {renovationTypes.map(rt => (
                    <SelectItem key={rt.name} value={rt.name}>{rt.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailsDialogOpen(false)} disabled={updateJobDetails.isPending}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                const sqftNum = sqftEdit.trim() ? parseInt(sqftEdit) : null;
                try {
                  await updateJobDetails.mutateAsync({
                    id: job.id,
                    sqft: sqftNum,
                    renovationType: renovationTypeEdit || null,
                  });
                  toast({ title: "Details updated" });
                  setDetailsDialogOpen(false);
                } catch (err: unknown) {
                  toast({ title: "Failed to update", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
                }
              }}
              disabled={updateJobDetails.isPending}
            >
              {updateJobDetails.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SOW Submit confirmation dialog */}
      <Dialog open={sowConfirmOpen} onOpenChange={open => !open && setSowConfirmOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="w-5 h-5 text-green-600" />Submit Budget and SOW
            </DialogTitle>
            <DialogDescription>
              Once submitted, this SOW will be locked. Any future edits will be tracked as change orders or missing line item additions. Are you sure?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSowConfirmOpen(false)} disabled={sowSubmitting}>
              Cancel
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700 text-white"
              onClick={handleSowSubmit}
              disabled={sowSubmitting}
            >
              {sowSubmitting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Submitting…</> : <><CheckCircle2 className="w-4 h-4 mr-2" />Confirm</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PM amount edit reason dialog */}
      <Dialog open={!!pmEditDialog} onOpenChange={open => { if (!open) { setPmEditDialog(null); setPmEditReason(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />SOW Already Submitted
            </DialogTitle>
            <DialogDescription>
              This SOW has been submitted. Updating this amount will be logged as a change order. Why is this changing?
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label>Reason for change</Label>
              <span className={`text-xs ${pmEditReasonLen >= 20 ? "text-green-600" : "text-amber-600"}`}>
                {pmEditReasonLen >= 20 ? "✓ Minimum met" : `${20 - pmEditReasonLen} more chars needed`}
              </span>
            </div>
            <textarea
              value={pmEditReason}
              onChange={e => setPmEditReason(e.target.value)}
              placeholder="Explain why this amount is changing after SOW submission…"
              rows={4}
              className="w-full min-h-[100px] resize-none border border-amber-200 focus:border-amber-400 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-200"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setPmEditDialog(null); setPmEditReason(""); }} disabled={pmEditPending}>
              Cancel
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={handlePmEditConfirm}
              disabled={pmEditReasonLen < 20 || pmEditPending}
            >
              {pmEditPending ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Saving…</> : "Confirm — Save Change"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Post-SOW reason dialog */}
      <Dialog open={!!postSowDialog} onOpenChange={open => !open && setPostSowDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-800">
              <AlertTriangle className="w-5 h-5 text-amber-600" />Post-SOW Addition
            </DialogTitle>
            <DialogDescription>
              This job is <strong className="capitalize">{jobStatus}</strong>. Adding a line item now constitutes a post-SOW addition. A written reason is required.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label>Reason for adding to active job</Label>
              <span className={`text-xs ${reasonLen >= 20 ? "text-green-600" : "text-amber-600"}`}>
                {reasonLen >= 20 ? "✓ Minimum met" : `${20 - reasonLen} more chars needed`}
              </span>
            </div>
            <textarea
              value={postSowReason} onChange={e => setPostSowReason(e.target.value)}
              placeholder="Explain why this line item wasn't in the original scope and why it's being added now…"
              rows={4}
              className="w-full min-h-[100px] resize-none border border-amber-200 focus:border-amber-400 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-200"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPostSowDialog(null)}>Cancel</Button>
            <Button onClick={handlePostSowConfirm} disabled={reasonLen < 20 || postSowPending}
              className="bg-amber-600 hover:bg-amber-700 text-white">
              {postSowPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Continue — Add Line Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Load Template modal */}
      {loadTemplateOpen && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[80vh] overflow-y-auto">
            {loadTemplateMode === null ? (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-slate-900">Load Template</h3>
                  <button onClick={() => setLoadTemplateOpen(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                {!templateList || templateList.length === 0 ? (
                  <p className="text-slate-500 text-sm py-4 text-center">No templates available. Create one in the Templates section.</p>
                ) : (
                  <div className="space-y-2 mb-4">
                    {templateList.map((t) => (
                      <button
                        key={t.id}
                        className={`w-full text-left px-4 py-3 rounded-xl border transition-all ${loadTemplateSelected === t.id ? "border-primary bg-primary/5" : "border-slate-200 hover:border-primary/30 hover:bg-slate-50"}`}
                        onClick={() => setLoadTemplateSelected(t.id)}
                      >
                        <div className="font-semibold text-slate-900">{t.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{t.lineItemCount} line items · by {t.createdByName ?? "Unknown"}</div>
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex gap-3 justify-end mt-2">
                  <Button variant="outline" onClick={() => setLoadTemplateOpen(false)}>Cancel</Button>
                  <Button
                    disabled={!loadTemplateSelected}
                    onClick={() => {
                      if (!loadTemplateSelected) return;
                      if (!lineItems || lineItems.length === 0) {
                        setLoadTemplateMode("add");
                      } else {
                        setLoadTemplateMode("replace");
                      }
                    }}
                  >
                    Next
                  </Button>
                </div>
              </>
            ) : loadTemplateMode === "replace" && lineItems?.length > 0 ? (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-slate-900">Load Template</h3>
                  <button onClick={() => setLoadTemplateOpen(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-sm text-slate-600 mb-6">This job already has line items. How would you like to load the template?</p>
                <div className="space-y-3 mb-6">
                  <button
                    className="w-full text-left px-4 py-3 rounded-xl border border-orange-300 bg-orange-50 hover:bg-orange-100 transition-all"
                    onClick={async () => {
                      if (!loadTemplateSelected) return;
                      try {
                        const result = await loadTemplateMutation.mutateAsync({ templateId: loadTemplateSelected, mode: "replace" });
                        toast({ title: `Template loaded — ${result.parentsCreated} trade groups and ${result.childrenCreated} line items added` });
                        invalidateJob();
                        setLoadTemplateOpen(false);
                      } catch (e) {
                        toast({ title: String((e as Error).message), variant: "destructive" });
                      }
                    }}
                  >
                    <div className="font-semibold text-orange-800">Replace existing SOW</div>
                    <div className="text-xs text-orange-700 mt-0.5">This will delete all current line items on this job</div>
                  </button>
                  <button
                    className="w-full text-left px-4 py-3 rounded-xl border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-all"
                    onClick={async () => {
                      if (!loadTemplateSelected) return;
                      try {
                        const result = await loadTemplateMutation.mutateAsync({ templateId: loadTemplateSelected, mode: "add" });
                        toast({ title: `Template loaded — ${result.parentsCreated} trade groups and ${result.childrenCreated} line items added` });
                        invalidateJob();
                        setLoadTemplateOpen(false);
                      } catch (e) {
                        toast({ title: String((e as Error).message), variant: "destructive" });
                      }
                    }}
                  >
                    <div className="font-semibold text-primary">Add to existing SOW</div>
                    <div className="text-xs text-primary/70 mt-0.5">Template items will be added alongside existing line items</div>
                  </button>
                </div>
                <div className="flex justify-start">
                  <Button variant="ghost" onClick={() => setLoadTemplateMode(null)}>← Back</Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-slate-900">Confirm Load Template</h3>
                </div>
                <p className="text-sm text-slate-600 mb-6">
                  Load <strong>{templateList?.find((t) => t.id === loadTemplateSelected)?.name}</strong> onto this job?
                </p>
                <div className="flex gap-3 justify-end">
                  <Button variant="outline" onClick={() => setLoadTemplateOpen(false)}>Cancel</Button>
                  <Button
                    disabled={loadTemplateMutation.isPending}
                    onClick={async () => {
                      if (!loadTemplateSelected) return;
                      try {
                        const result = await loadTemplateMutation.mutateAsync({ templateId: loadTemplateSelected, mode: "add" });
                        toast({ title: `Template loaded — ${result.parentsCreated} trade groups and ${result.childrenCreated} line items added` });
                        invalidateJob();
                        setLoadTemplateOpen(false);
                      } catch (e) {
                        toast({ title: String((e as Error).message), variant: "destructive" });
                      }
                    }}
                  >
                    {loadTemplateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    Load Template
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Delete line item confirmation dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.isGroup ? "Trade Group" : "Line Item"}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.isGroup
                ? `"${deleteTarget.trade}" and all its sub-items will be permanently deleted. This cannot be undone.`
                : `"${deleteTarget?.trade}" will be permanently deleted. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={async () => {
                if (!deleteTarget) return;
                try {
                  await deleteLineItem.mutateAsync(deleteTarget.id);
                  toast({ title: `${deleteTarget.isGroup ? "Trade group" : "Line item"} deleted` });
                } catch (e: unknown) {
                  toast({ title: "Failed to delete", description: e instanceof Error ? e.message : "", variant: "destructive" });
                } finally {
                  setDeleteTarget(null);
                }
              }}
            >
              {deleteLineItem.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
