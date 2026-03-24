import { useState, useRef, useCallback, useEffect } from "react";
import { useRoute, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useJob } from "@/hooks/use-jobs";
import { useBulkAssignLineItems } from "@/hooks/use-line-items";
import { useContractors } from "@/hooks/use-contractors";
import { useAuth } from "@/hooks/use-auth";
import { useLineItemBudgets } from "@/hooks/use-draw-requests";
import { useTemplates, useLoadTemplate } from "@/hooks/use-templates";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ArrowLeft, Plus, HardHat, FileSpreadsheet, Building, Loader2,
  TrendingUp, ChevronDown, ChevronRight, GitBranch, AlertTriangle,
  Users, X, CheckSquare, FileDiff, FolderPlus, Send, CheckCircle2, LayoutTemplate,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { AnimatePresence, motion } from "framer-motion";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const getAuthHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

interface LineItemWithChildren {
  id: number;
  jobId: number;
  parentLineItemId: number | null;
  isGroup: boolean;
  trade: string;
  description: string;
  quantity: string;
  unit: string;
  pricePerUnit: string;
  totalBudgeted: string;
  assignedToUserId: number | null;
  assignedToUserName: string | null;
  placeholderName: string | null;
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
}

const formatMoney = (amount: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(amount));

let _tempIdCounter = 0;
const tempId = () => `new-${++_tempIdCounter}`;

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

  const jobTyped = job as { status?: string; sowSubmittedAt?: string | null; id?: number; address?: string } | undefined;
  const jobStatus = jobTyped?.status;
  const sowSubmittedAt = jobTyped?.sowSubmittedAt ?? null;
  const isPostSow = jobStatus === "active" || jobStatus === "complete";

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

  const invalidateJob = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: [`/api/jobs/${jobId}`] });
  }, [queryClient, jobId]);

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

  const createChildItem = useCallback(async (data: Omit<NewChildRow, "tempId"> & { postSowReason?: string }) => {
    await apiPost(`/api/jobs/${jobId}/line-items`, {
      trade: data.trade || "New Item",
      description: data.description || "",
      quantity: data.quantity || "1",
      unit: data.unit || "lot",
      pricePerUnit: data.pricePerUnit || "0",
      parentLineItemId: data.parentLineItemId ?? undefined,
      placeholderName: "TBD",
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
  const totalBudgeted = getTotalBudgeted(lineItems);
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

  // ── New child row form ───────────────────────────────────────────────
  function NewChildRowForm({ row }: { row: NewChildRow }) {
    const [trade, setTrade] = useState(row.trade);
    const [description, setDescription] = useState(row.description);
    const [quantity, setQuantity] = useState(row.quantity);
    const [unit, setUnit] = useState(row.unit || "lot");
    const [pricePerUnit, setPricePerUnit] = useState(row.pricePerUnit);
    const [saving, setSaving] = useState(false);
    const rowRef = useRef<HTMLTableRowElement>(null);
    const total = (parseFloat(quantity) || 0) * (parseFloat(pricePerUnit) || 0);

    const discard = useCallback(() => {
      setNewChildRows(p => p.filter(r => r.tempId !== row.tempId));
    }, [row.tempId]);

    const save = useCallback(async () => {
      const hasData = trade.trim() || description.trim() || quantity || pricePerUnit;
      if (!hasData) { discard(); return; }
      setSaving(true);
      try {
        await createChildItem({
          parentLineItemId: row.parentLineItemId,
          trade, description, quantity, unit, pricePerUnit,
        });
        setNewChildRows(p => p.filter(r => r.tempId !== row.tempId));
      } catch (e: unknown) {
        setSaving(false);
        toast({ title: "Failed to create item", description: e instanceof Error ? e.message : "", variant: "destructive" });
      }
    }, [trade, description, quantity, unit, pricePerUnit, row, discard]);

    const handleBlur = useCallback(() => {
      setTimeout(() => {
        if (rowRef.current?.contains(document.activeElement)) return;
        save();
      }, 150);
    }, [save]);

    return (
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
        <td className="px-6 py-2 align-top text-right font-semibold text-slate-700 text-sm">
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
    );
  }

  // ── Inline leaf row ──────────────────────────────────────────────────
  function InlineLeafRow({ item, isChild = false }: { item: LineItemWithChildren; isChild?: boolean }) {
    const [draftQty, setDraftQty] = useState<string | null>(null);
    const [draftPpu, setDraftPpu] = useState<string | null>(null);
    const liveTotal = ((parseFloat(draftQty ?? item.quantity) || 0) * (parseFloat(draftPpu ?? item.pricePerUnit) || 0));
    const displayTotal = liveTotal > 0 ? liveTotal : Number(item.totalBudgeted);
    const flash = flashRows[String(item.id)];
    const isSelected = selectedIds.has(item.id);

    return (
      <tr
        className={`transition-colors duration-700 group ${flash === "success" ? "bg-green-50" : flash === "error" ? "bg-red-50" : isSelected ? "bg-primary/5" : "hover:bg-slate-50/60"}`}
        onClick={() => bulkMode && toggleItem(item.id)}
      >
        {bulkMode && (
          <td className="pl-4 py-3 align-top w-8">
            <input type="checkbox" checked={isSelected} readOnly onClick={e => e.stopPropagation()}
              className="w-4 h-4 accent-primary cursor-pointer" />
          </td>
        )}
        <td className={`py-3 align-top ${isChild ? "pl-10 pr-4" : bulkMode ? "pr-4" : "px-6"}`}>
          {isChild && <span className="inline-block w-3 h-3 mr-2 border-l-2 border-b-2 border-slate-300 rounded-bl" />}
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <InlineCell value={item.trade} placeholder="Trade name"
              onSave={v => saveField(item.id, "trade", v)}
              className="font-semibold text-slate-900" />
            {item.wasMissingFromSow && (
              <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-full font-medium">
                <AlertTriangle className="w-3 h-3" /> Missing from SOW
              </span>
            )}
          </div>
          <InlineCell value={item.description} placeholder="Add description…"
            onSave={v => saveField(item.id, "description", v)}
            className="text-slate-500 text-sm" />
        </td>
        <td className="px-4 py-3 align-top hidden sm:table-cell">
          <div className="flex items-center gap-1 flex-wrap">
            <InlineCell value={item.quantity} type="number" placeholder="qty"
              onSave={v => {
                if (isPostSow && canEdit) {
                  setPmEditDialog({ itemId: item.id, field: "quantity", newValue: v });
                  setPmEditReason("");
                } else {
                  saveField(item.id, "quantity", v);
                }
              }}
              onDraftChange={v => setDraftQty(v)}
              className="w-14 text-slate-700" />
            <InlineCell value={item.unit} placeholder="unit"
              onSave={v => saveField(item.id, "unit", v)}
              className="w-12 text-slate-600 text-xs" />
            <span className="text-slate-300 text-xs">×</span>
            <InlineCell value={item.pricePerUnit} type="number" placeholder="price"
              onSave={v => {
                if (isPostSow && canEdit) {
                  setPmEditDialog({ itemId: item.id, field: "pricePerUnit", newValue: v });
                  setPmEditReason("");
                } else {
                  saveField(item.id, "pricePerUnit", v);
                }
              }}
              onDraftChange={v => setDraftPpu(v)}
              className="w-20 text-slate-700" />
          </div>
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
                  <span className="inline-flex items-center text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full font-medium">+{formatMoney(b.approvedChangeOrderTotal)} CO</span>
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
          ) : (
            <InlineAssignee item={item} />
          )}
        </td>
      </tr>
    );
  }

  // ── Inline parent row ────────────────────────────────────────────────
  function InlineParentRow({ item }: { item: LineItemWithChildren }) {
    const isExpanded = expandedParents.has(item.id) || bulkMode;
    const childTotal = item.children.reduce((s, c) => {
      const cb = budgetByItemId[c.id];
      return s + (cb ? cb.totalAuthorized : Number(c.totalBudgeted));
    }, 0);
    const childIds = item.children.map(c => c.id);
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
      if (isPostSow && canEdit) {
        setPostSowDialog({ parentLineItemId: item.id });
        setPostSowReason("");
        return;
      }
      const newRow: NewChildRow = { tempId: tempId(), parentLineItemId: item.id, trade: "", description: "", quantity: "", unit: "lot", pricePerUnit: "" };
      setNewChildRows(p => [...p, newRow]);
      if (!expandedParents.has(item.id)) setExpandedParents(p => { const n = new Set(p); n.add(item.id); return n; });
    };

    return (
      <>
        <tr
          className={`border-b border-slate-200 transition-colors duration-700 ${flash === "success" ? "bg-green-50" : flash === "error" ? "bg-red-50" : "bg-slate-50"} ${bulkMode ? "cursor-pointer hover:bg-slate-100/80" : "cursor-pointer hover:bg-slate-100/80"}`}
          onClick={() => bulkMode ? toggleParentChildren(item.children) : toggleParent(item.id)}
        >
          {bulkMode && (
            <td className="pl-4 py-3 align-middle w-8">
              <input type="checkbox" checked={allSelected}
                ref={el => { if (el) el.indeterminate = someSelected; }}
                readOnly onClick={e => e.stopPropagation()}
                className="w-4 h-4 accent-primary cursor-pointer" />
            </td>
          )}
          <td className={`${bulkMode ? "pr-4" : "px-6"} py-3 align-middle`}>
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
                {item.children.length} sub-item{item.children.length !== 1 ? "s" : ""}
              </span>
              {someSelected && <span className="text-xs text-primary font-medium bg-primary/10 px-2 py-0.5 rounded-full">{childIds.filter(id => selectedIds.has(id)).length} selected</span>}
            </div>
          </td>
          <td className="px-4 py-3 align-middle hidden sm:table-cell text-slate-400 text-sm italic">— sub-items</td>
          <td className="px-4 py-3 align-middle text-right font-semibold text-slate-700">{formatMoney(childTotal)}</td>
          <td className="px-4 py-3 align-middle">
            {!bulkMode && canEdit && (
              <Button size="sm" variant="outline" onClick={handleAddChild}
                className="h-7 text-xs bg-white border-primary/30 text-primary hover:bg-primary/5">
                <Plus className="w-3 h-3 mr-1" /> Add Line Item
              </Button>
            )}
          </td>
        </tr>
        {isExpanded && (
          <>
            {item.children.map(child => <InlineLeafRow key={child.id} item={child} isChild />)}
            {newRowsForThisParent.map(r => <NewChildRowForm key={r.tempId} row={r} />)}
          </>
        )}
      </>
    );
  }

  // ── new parent row input ─────────────────────────────────────────────
  function NewParentRowInput() {
    const ref = useRef<HTMLInputElement>(null);
    useEffect(() => { ref.current?.focus(); }, []);

    const save = async () => {
      const val = newParentName.trim();
      setAddingParent(false);
      setNewParentName("");
      if (!val) return;
      try {
        await createParentItem(val);
      } catch (e: unknown) {
        toast({ title: "Failed to create trade group", description: e instanceof Error ? e.message : "", variant: "destructive" });
      }
    };

    return (
      <tr className="bg-primary/5 border-l-2 border-primary/40">
        <td className="px-6 py-3" colSpan={4}>
          <div className="flex items-center gap-3">
            <GitBranch className="w-4 h-4 text-primary/60 flex-shrink-0" />
            <input
              ref={ref}
              value={newParentName}
              onChange={e => setNewParentName(e.target.value)}
              onBlur={save}
              onKeyDown={e => { if (e.key === "Enter") save(); if (e.key === "Escape") { setAddingParent(false); setNewParentName(""); } }}
              placeholder="Trade group name (e.g. Plumbing, Electrical…)"
              className="border border-primary/50 rounded px-3 py-1.5 text-sm font-semibold w-full max-w-md outline-none focus:ring-2 focus:ring-primary/20 bg-white"
            />
            <span className="text-xs text-slate-400">Enter to save, Esc to cancel</span>
          </div>
        </td>
      </tr>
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
            </div>
            <div className="bg-slate-50 rounded-xl p-5 border border-slate-100 min-w-[200px]">
              <div className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Budgeted</div>
              <div className="text-3xl font-display font-bold text-primary">{formatMoney(totalBudgeted)}</div>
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
                          <span className="font-bold text-slate-900 text-base">{item.trade}</span>
                          {isMissing && (
                            <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full font-semibold">
                              <AlertTriangle className="w-3 h-3" /> Missing from SOW
                            </span>
                          )}
                        </div>
                        <div className="text-sm text-slate-500 mt-0.5">{item.description}</div>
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
          /* ── Privileged inline table view ── */
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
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
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium uppercase tracking-wider text-xs">
                  <tr>
                    {bulkMode && <th className="pl-4 py-3 w-8" />}
                    <th className="px-6 py-3">Trade / Description</th>
                    <th className="px-4 py-3 hidden sm:table-cell">Qty · Unit · Price</th>
                    <th className="px-4 py-3 text-right">Budgeted</th>
                    <th className="px-4 py-3">Assignee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lineItems.map(item => {
                    if (item.isGroup || item.children?.length > 0) return <InlineParentRow key={item.id} item={item} />;
                    return <InlineLeafRow key={item.id} item={item} />;
                  })}
                  {/* New rows for root-level items */}
                  {newChildRows.filter(r => r.parentLineItemId === null).map(r => <NewChildRowForm key={r.tempId} row={r} />)}
                  {addingParent && <NewParentRowInput />}
                </tbody>
              </table>
            </div>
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
        )}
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
    </div>
  );
}
