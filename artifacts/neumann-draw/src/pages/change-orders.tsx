import { useState } from "react";
import { Link } from "wouter";
import {
  useChangeOrders,
  useRejectChangeOrder,
  useOverrideChangeOrder,
  useCreateChangeOrder,
  useDeleteChangeOrder,
  useSplitChangeOrder,
  useSplitApproveChangeOrder,
  type ChangeOrder,
  type COSplitItem,
} from "@/hooks/use-change-orders";
import {
  useContractorRequests,
  useClassifyContractorRequest,
  type ContractorRequest,
} from "@/hooks/use-contractor-requests";
import {
  usePublicParentLineItems,
  usePublicChildLineItems,
} from "@/hooks/use-vendor-payments";
import { useTrades } from "@/hooks/use-trades";
import { useAuth } from "@/hooks/use-auth";
import { useJobs, useJob } from "@/hooks/use-jobs";
import { useContractors } from "@/hooks/use-contractors";
import { useLineItemBudgets } from "@/hooks/use-draw-requests";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Loader2,
  ChevronDown,
  ChevronUp,
  Plus,
  FileText,
  MapPin,
  CheckCircle,
  XCircle,
  RefreshCw,
  MessageSquare,
  UserCog,
  ShieldAlert,
  Trash2,
  Scissors,
  Search,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

type FilterTab = "all" | "pending" | "approved" | "rejected";

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
  approved: "bg-green-100 text-green-800 border-green-200",
  rejected: "bg-red-100 text-red-800 border-red-200",
};

const formatMoney = (n: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

// ─── Root cause categories ────────────────────────────────────────────────────
const ROOT_CAUSE_CATEGORIES = [
  { value: "design_change", label: "Design Change" },
  { value: "unforeseen_conditions", label: "Unforeseen Conditions" },
  { value: "owner_request", label: "Owner Request" },
  { value: "contractor_error", label: "Contractor Error" },
  { value: "permitting", label: "Permitting" },
  { value: "material_escalation", label: "Material Escalation" },
  { value: "scope_gap", label: "Scope Gap" },
  { value: "other", label: "Other" },
];

const COST_TYPE_OPTIONS = [
  { value: "general", label: "General" },
  { value: "labor", label: "Labor" },
  { value: "constructionMaterials", label: "Const. Materials" },
  { value: "designMaterials", label: "Design Materials" },
];

// ─── Approve Modal types ──────────────────────────────────────────────────────
type COApprovePhase = "details" | "items" | "assign" | "confirm";
interface COSplitItemDraft { id: string; description: string; amount: string; }
interface COSplitAssignment {
  parentId: number | null;
  childId: string;
  isCreatingNewTrade: boolean;
  newTradeName: string;
  newLi: { name: string; description: string; quantity: string; unit: string; pricePerUnit: string };
}
const BLANK_CO_LI = { name: "", description: "", quantity: "", unit: "", pricePerUnit: "" };

// ─── Approve Modal ────────────────────────────────────────────────────────────
function ApproveModal({
  co,
  onClose,
}: {
  co: ChangeOrder;
  changeOrders: ChangeOrder[];
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<COApprovePhase>("details");

  // Phase 1: details
  const [explanation, setExplanation] = useState("");
  const [rootCauseCategory, setRootCauseCategory] = useState("");
  const [costType, setCostType] = useState<string>(co.costType || "general");

  // Phase 2: split items
  const [splitItems, setSplitItems] = useState<COSplitItemDraft[]>([
    { id: "a", description: co.description.slice(0, 60), amount: co.amountRequested },
  ]);

  // Phase 3: per-item assignments
  const [splitAssignments, setSplitAssignments] = useState<COSplitAssignment[]>([]);
  const [splitAssignIdx, setSplitAssignIdx] = useState(0);
  const [curParentId, setCurParentId] = useState<number | null>(null);
  const [curChildId, setCurChildId] = useState("");
  const [curIsCreatingNewTrade, setCurIsCreatingNewTrade] = useState(false);
  const [curNewTradeName, setCurNewTradeName] = useState("");
  const [curNewLi, setCurNewLi] = useState({ ...BLANK_CO_LI });

  const [stepError, setStepError] = useState("");

  const { data: parents, isLoading: parentsLoading } = usePublicParentLineItems(co.jobId);
  const { data: children, isLoading: childrenLoading } = usePublicChildLineItems(curParentId);
  const { data: allTrades = [] } = useTrades();
  const splitApprove = useSplitApproveChangeOrder();
  const { toast } = useToast();

  const amountRequested = parseFloat(co.amountRequested);
  const splitAllocated = splitItems.reduce((sum, it) => sum + (parseFloat(it.amount) || 0), 0);
  const splitRemaining = amountRequested - splitAllocated;
  const splitAllocPct = Math.min(100, (splitAllocated / amountRequested) * 100);
  const explLen = explanation.trim().length;

  // ── Phase progress (1–4)
  const phaseNum = phase === "details" ? 1 : phase === "items" ? 2 : phase === "assign" ? 3 : 4;

  // ── Validation
  function validateSplitItems(): boolean {
    for (const it of splitItems) {
      if (!it.description.trim()) { setStepError("All items need a description"); return false; }
      const amt = parseFloat(it.amount);
      if (isNaN(amt) || amt <= 0) { setStepError("All items need a positive amount"); return false; }
    }
    if (Math.abs(splitAllocated - amountRequested) > 0.005) {
      setStepError(`Total must equal ${formatMoney(amountRequested)} (you have ${formatMoney(splitAllocated)})`);
      return false;
    }
    setStepError(""); return true;
  }

  function validateCurAssignment(): boolean {
    if (curIsCreatingNewTrade) {
      if (!curNewTradeName.trim()) { setStepError("Enter a trade group name"); return false; }
      if (!curNewLi.name.trim() || curNewLi.name.trim().length < 2) { setStepError("Enter a line item name (at least 2 characters)"); return false; }
      if (!curNewLi.quantity || !curNewLi.unit.trim() || !curNewLi.pricePerUnit) { setStepError("Fill out quantity, unit, and price fields"); return false; }
      if (isNaN(parseFloat(curNewLi.quantity)) || parseFloat(curNewLi.quantity) <= 0 || isNaN(parseFloat(curNewLi.pricePerUnit)) || parseFloat(curNewLi.pricePerUnit) <= 0) { setStepError("Quantity and price must be positive numbers"); return false; }
    } else {
      if (!curParentId) { setStepError("Select a trade group"); return false; }
      if (!curChildId) { setStepError("Select a line item"); return false; }
      if (curChildId === "__new__") {
        if (!curNewLi.name.trim() || curNewLi.name.trim().length < 2) { setStepError("Enter a line item name (at least 2 characters)"); return false; }
        if (!curNewLi.quantity || !curNewLi.unit.trim() || !curNewLi.pricePerUnit) { setStepError("Fill out quantity, unit, and price fields"); return false; }
        if (isNaN(parseFloat(curNewLi.quantity)) || parseFloat(curNewLi.quantity) <= 0 || isNaN(parseFloat(curNewLi.pricePerUnit)) || parseFloat(curNewLi.pricePerUnit) <= 0) { setStepError("Quantity and price must be positive numbers"); return false; }
      }
    }
    setStepError(""); return true;
  }

  // ── Assignment save/load helpers
  function saveCurAssignment(): COSplitAssignment[] {
    const updated = [...splitAssignments];
    updated[splitAssignIdx] = { parentId: curParentId, childId: curChildId, isCreatingNewTrade: curIsCreatingNewTrade, newTradeName: curNewTradeName, newLi: { ...curNewLi } };
    setSplitAssignments(updated);
    return updated;
  }
  function loadAssignmentAt(assignments: COSplitAssignment[], idx: number) {
    const a = assignments[idx];
    if (a) {
      setCurParentId(a.parentId); setCurChildId(a.childId); setCurIsCreatingNewTrade(a.isCreatingNewTrade); setCurNewTradeName(a.newTradeName); setCurNewLi({ ...a.newLi });
    } else {
      setCurParentId(null); setCurChildId(""); setCurIsCreatingNewTrade(false); setCurNewTradeName(""); setCurNewLi({ ...BLANK_CO_LI });
    }
  }

  // ── Navigation
  function handleDetailsContinue() {
    if (explLen < 20) { setStepError("Explanation must be at least 20 characters"); return; }
    if (!rootCauseCategory) { setStepError("Please select a root cause category"); return; }
    setStepError(""); setPhase("items");
  }

  function handleItemsContinue() {
    if (!validateSplitItems()) return;
    const initial: COSplitAssignment[] = splitItems.map((_, i) =>
      splitAssignments[i] ?? { parentId: null, childId: "", isCreatingNewTrade: false, newTradeName: "", newLi: { ...BLANK_CO_LI } }
    );
    setSplitAssignments(initial);
    setSplitAssignIdx(0);
    loadAssignmentAt(initial, 0);
    setPhase("assign");
    setStepError("");
  }

  function handleAssignNext() {
    if (!validateCurAssignment()) return;
    const updated = saveCurAssignment();
    if (splitAssignIdx < splitItems.length - 1) {
      const nextIdx = splitAssignIdx + 1;
      setSplitAssignIdx(nextIdx);
      loadAssignmentAt(updated, nextIdx);
    } else {
      setPhase("confirm");
    }
    setStepError("");
  }

  function handleAssignPrev() {
    const updated = saveCurAssignment();
    if (splitAssignIdx > 0) {
      const prevIdx = splitAssignIdx - 1;
      setSplitAssignIdx(prevIdx);
      loadAssignmentAt(updated, prevIdx);
    } else {
      setPhase("items");
    }
    setStepError("");
  }

  function handleBackFromConfirm() {
    setPhase("assign");
    const lastIdx = splitItems.length - 1;
    setSplitAssignIdx(lastIdx);
    loadAssignmentAt(splitAssignments, lastIdx);
    setStepError("");
  }

  async function handleConfirmApprove() {
    setStepError("");
    try {
      const items: COSplitItem[] = splitItems.map((draft, i) => {
        const a = splitAssignments[i];
        const base: COSplitItem = { description: draft.description, amount: parseFloat(draft.amount) };
        if (a.isCreatingNewTrade) {
          base.new_line_item = { new_parent_trade: a.newTradeName.trim(), trade: a.newTradeName.trim(), name: a.newLi.name.trim(), description: a.newLi.description.trim(), quantity: parseFloat(a.newLi.quantity), unit: a.newLi.unit.trim(), price_per_unit: parseFloat(a.newLi.pricePerUnit) };
        } else if (a.childId === "__new__") {
          const p = parents?.find((pp) => pp.id === a.parentId);
          base.new_line_item = { parent_line_item_id: a.parentId ?? undefined, trade: p?.trade ?? "", name: a.newLi.name.trim(), description: a.newLi.description.trim(), quantity: parseFloat(a.newLi.quantity), unit: a.newLi.unit.trim(), price_per_unit: parseFloat(a.newLi.pricePerUnit) };
        } else {
          base.line_item_id = parseInt(a.childId);
        }
        return base;
      });
      await splitApprove.mutateAsync({ id: co.id, pmExplanation: explanation.trim(), rootCauseCategory, costType, items });
      toast({ title: "Change order approved", description: `Split into ${items.length} budget ${items.length === 1 ? "entry" : "entries"}.` });
      onClose();
    } catch (e: unknown) { setStepError(e instanceof Error ? e.message : "Approval failed"); }
  }

  // ── Assignment panel
  function renderAssignmentPanel() {
    const isCurCreateNew = curChildId === "__new__" || curIsCreatingNewTrade;
    return (
      <div className="space-y-4">
        <p className="text-xs text-slate-500">Assigning to <strong className="text-slate-700">{co.jobAddress}</strong></p>
        <div>
          <Label className="text-sm font-medium">Trade group</Label>
          {curIsCreatingNewTrade ? (
            <div className="mt-1 space-y-1.5">
              <Select value={curNewTradeName} onValueChange={setCurNewTradeName}>
                <SelectTrigger className="h-11"><SelectValue placeholder="Select trade group…" /></SelectTrigger>
                <SelectContent>
                  {allTrades.map((t) => <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <button type="button" className="text-xs text-primary underline" onClick={() => { setCurIsCreatingNewTrade(false); setCurNewTradeName(""); setCurNewLi({ ...BLANK_CO_LI }); }}>
                ← Select existing trade group instead
              </button>
            </div>
          ) : (
            <Select
              value={curParentId ? String(curParentId) : ""}
              onValueChange={(v) => {
                if (v === "__new_trade__") { setCurIsCreatingNewTrade(true); setCurParentId(null); setCurChildId(""); setCurNewLi({ ...BLANK_CO_LI }); }
                else { setCurParentId(Number(v)); setCurChildId(""); }
              }}
            >
              <SelectTrigger className="mt-1 h-11">
                <SelectValue placeholder={parentsLoading ? "Loading…" : "Select trade group"} />
              </SelectTrigger>
              <SelectContent>
                {parents?.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.trade}</SelectItem>)}
                <SelectItem value="__new_trade__" className="text-primary font-medium">+ Create new trade group</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        {!curIsCreatingNewTrade && curParentId && (
          <div>
            <Label className="text-sm font-medium">Line item</Label>
            <Select value={curChildId} onValueChange={setCurChildId}>
              <SelectTrigger className="mt-1 h-11">
                <SelectValue placeholder={childrenLoading ? "Loading…" : "Select line item"} />
              </SelectTrigger>
              <SelectContent>
                {children?.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name || c.description || c.trade}</SelectItem>)}
                <SelectItem value="__new__">Not on SOW — add as missing line item</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        <AnimatePresence>
          {isCurCreateNew ? (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden space-y-3 border border-blue-200 bg-blue-50 rounded-xl p-4">
              <p className="text-xs font-semibold text-blue-800">New line item details</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label className="text-xs font-medium">Line Item Name <span className="text-destructive">*</span></Label>
                  <Input value={curNewLi.name} onChange={(e) => setCurNewLi({ ...curNewLi, name: e.target.value })} placeholder="e.g. Rough plumbing" className="mt-1 h-10 text-sm" />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs font-medium">Description <span className="text-slate-400 font-normal">(optional)</span></Label>
                  <Input value={curNewLi.description} onChange={(e) => setCurNewLi({ ...curNewLi, description: e.target.value })} placeholder="Brief description" className="mt-1 h-10 text-sm" />
                </div>
                <div>
                  <Label className="text-xs font-medium">Quantity <span className="text-destructive">*</span></Label>
                  <Input type="number" min="0.01" step="any" value={curNewLi.quantity} onChange={(e) => setCurNewLi({ ...curNewLi, quantity: e.target.value })} placeholder="1" className="mt-1 h-10 text-sm" />
                </div>
                <div>
                  <Label className="text-xs font-medium">Unit <span className="text-destructive">*</span></Label>
                  <Input value={curNewLi.unit} onChange={(e) => setCurNewLi({ ...curNewLi, unit: e.target.value })} placeholder="ls / ea / hr" className="mt-1 h-10 text-sm" />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs font-medium">Price per unit ($) <span className="text-destructive">*</span></Label>
                  <Input type="number" min="0.01" step="0.01" value={curNewLi.pricePerUnit} onChange={(e) => setCurNewLi({ ...curNewLi, pricePerUnit: e.target.value })} placeholder="0.00" className="mt-1 h-10 text-sm" />
                </div>
                {curNewLi.quantity && curNewLi.pricePerUnit && !isNaN(parseFloat(curNewLi.quantity) * parseFloat(curNewLi.pricePerUnit)) && (
                  <div className="col-span-2 text-sm font-semibold text-slate-700">Total budgeted: {formatMoney(parseFloat(curNewLi.quantity) * parseFloat(curNewLi.pricePerUnit))}</div>
                )}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    );
  }

  const phaseLabel =
    phase === "details" ? "Details" :
    phase === "items" ? "Breakdown" :
    phase === "assign" ? `Assign Item ${splitAssignIdx + 1} of ${splitItems.length}` :
    "Confirm";

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Approve Change Order
            <span className="ml-3 text-sm font-normal text-slate-500">{phaseLabel}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Review and categorize this change order request.
          </DialogDescription>
        </DialogHeader>

        {/* Progress bar */}
        <div className="flex gap-2 mb-2">
          {([1, 2, 3, 4] as const).map((s) => (
            <div key={s} className={`h-1.5 flex-1 rounded-full transition-colors ${phaseNum >= s ? "bg-primary" : "bg-slate-200"}`} />
          ))}
        </div>

        {/* ── Phase 1: Details */}
        {phase === "details" && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 text-sm space-y-2 border border-slate-100">
              <div className="flex justify-between items-start gap-2">
                <span className="text-slate-500 shrink-0">Job</span>
                <span className="font-medium text-right text-slate-800">{co.jobAddress}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Contractor</span>
                <span className="font-medium">{co.contractorName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Trade</span>
                <span className="font-medium">{co.trade}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 mt-1">
                <span className="text-slate-500">Amount</span>
                <span className="font-bold text-primary">{formatMoney(co.amountRequested)}</span>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Change Description</p>
              <p className="text-sm text-slate-800">{co.description}</p>
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-700 mb-2 block">
                Root Cause Category <span className="text-destructive">*</span>
              </Label>
              <Select value={rootCauseCategory} onValueChange={setRootCauseCategory}>
                <SelectTrigger><SelectValue placeholder="Select root cause…" /></SelectTrigger>
                <SelectContent>
                  {ROOT_CAUSE_CATEGORIES.map(rc => (
                    <SelectItem key={rc.value} value={rc.value}>{rc.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-700 mb-2 block">Cost Type</Label>
              <Select value={costType} onValueChange={setCostType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {COST_TYPE_OPTIONS.map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-700 mb-2 block">
                Explanation — why wasn't this in the original budget? <span className="text-destructive">*</span>
              </Label>
              <Textarea
                placeholder="Explain the reason for approving this change order…"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                className="min-h-[90px] resize-none"
              />
              <div className="flex justify-between mt-1">
                <span className={`text-xs ${explLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
                  {explLen >= 20 ? "✓ Minimum met" : `${20 - explLen} more characters needed`}
                </span>
                <span className="text-xs text-slate-400">{explLen} chars</span>
              </div>
            </div>

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}
            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button onClick={handleDetailsContinue}>Breakdown →</Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Phase 2: Split items */}
        {phase === "items" && (
          <div className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
              <div className="flex justify-between items-center">
                <span className="text-sm font-semibold text-slate-800">{co.contractorName}</span>
                <span className="text-sm font-bold text-emerald-700">{formatMoney(amountRequested)}</span>
              </div>
              <p className="text-xs text-slate-500">{co.trade} · {co.jobAddress}</p>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
              <p className="text-sm font-medium text-amber-800">Total to allocate: <strong>{formatMoney(amountRequested)}</strong></p>
              <p className="text-xs text-amber-700 mt-1">Break this change order across one or more budget line items. Amounts must add up exactly.</p>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Allocated: {formatMoney(splitAllocated)}</span>
                <span className={Math.abs(splitRemaining) < 0.01 ? "text-green-700" : splitRemaining < 0 ? "text-red-600" : "text-slate-500"}>
                  {Math.abs(splitRemaining) < 0.01 ? "✓ Fully allocated" : splitRemaining > 0 ? `Remaining: ${formatMoney(splitRemaining)}` : `Over by: ${formatMoney(-splitRemaining)}`}
                </span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                <div className={`h-2 rounded-full transition-all ${splitAllocated > amountRequested + 0.005 ? "bg-red-500" : Math.abs(splitRemaining) < 0.01 ? "bg-green-500" : "bg-primary"}`} style={{ width: `${splitAllocPct}%` }} />
              </div>
            </div>

            <div className="space-y-2">
              {splitItems.map((item, idx) => (
                <div key={item.id} className="border border-slate-200 rounded-xl p-3 space-y-2 bg-white">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 w-5 shrink-0">{idx + 1}.</span>
                    <Input
                      value={item.description}
                      onChange={(e) => { const u = [...splitItems]; u[idx] = { ...u[idx], description: e.target.value }; setSplitItems(u); }}
                      placeholder="e.g. Additional framing, Structural reinforcement"
                      className="h-9 text-sm flex-1"
                    />
                    {splitItems.length > 1 && (
                      <button onClick={() => setSplitItems(splitItems.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-red-500 transition-colors shrink-0">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pl-7">
                    <span className="text-sm text-slate-500">$</span>
                    <Input
                      type="number" min="0.01" step="0.01"
                      value={item.amount}
                      onChange={(e) => { const u = [...splitItems]; u[idx] = { ...u[idx], amount: e.target.value }; setSplitItems(u); }}
                      placeholder="0.00"
                      className="h-9 text-sm w-36"
                    />
                  </div>
                </div>
              ))}
            </div>

            <Button variant="outline" size="sm" onClick={() => setSplitItems([...splitItems, { id: Date.now().toString(), description: "", amount: "" }])} className="w-full gap-1.5 border-dashed">
              <Plus className="h-4 w-4" />Add another line item
            </Button>

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}
            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => { setPhase("details"); setStepError(""); }}>← Back</Button>
              <Button onClick={handleItemsContinue}>Assign items →</Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Phase 3: Assign per item */}
        {phase === "assign" && (
          <div className="space-y-4">
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Item {splitAssignIdx + 1} of {splitItems.length}</p>
                  <p className="text-base font-semibold text-slate-900 mt-0.5">{splitItems[splitAssignIdx]?.description || "—"}</p>
                </div>
                <span className="text-xl font-bold text-slate-900">{formatMoney(splitItems[splitAssignIdx]?.amount || "0")}</span>
              </div>
              <div className="flex gap-1 mt-2">
                {splitItems.map((_, i) => (
                  <div key={i} className={`h-1 flex-1 rounded-full ${i < splitAssignIdx ? "bg-green-500" : i === splitAssignIdx ? "bg-primary" : "bg-slate-200"}`} />
                ))}
              </div>
            </div>

            {renderAssignmentPanel()}

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}
            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={handleAssignPrev}>← Back</Button>
              <Button onClick={handleAssignNext}>
                {splitAssignIdx < splitItems.length - 1 ? "Next item →" : "Review all →"}
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Phase 4: Confirm */}
        {phase === "confirm" && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 space-y-1">
              <div className="flex justify-between text-sm"><span className="text-slate-500">Contractor</span><span className="font-medium">{co.contractorName}</span></div>
              <div className="flex justify-between text-sm"><span className="text-slate-500">Total</span><span className="font-bold text-primary">{formatMoney(co.amountRequested)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-slate-500">Split into</span><span className="font-medium">{splitItems.length} budget {splitItems.length === 1 ? "entry" : "entries"}</span></div>
              <div className="flex justify-between text-sm"><span className="text-slate-500">Root Cause</span><span className="font-medium">{ROOT_CAUSE_CATEGORIES.find(r => r.value === rootCauseCategory)?.label ?? rootCauseCategory}</span></div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-3 py-2 grid grid-cols-[1fr_auto_1fr] gap-2 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                <span>Item</span><span className="text-right">Amount</span><span>Line Item</span>
              </div>
              {splitItems.map((draft, i) => {
                const a = splitAssignments[i];
                const liLabel = a?.isCreatingNewTrade
                  ? `New trade: ${a.newTradeName || "—"}`
                  : a?.childId === "__new__"
                  ? `New: ${a.newLi.name || "—"}`
                  : a?.childId ? (children?.find(c => String(c.id) === a.childId)?.name ?? `ID #${a.childId}`) : "—";
                return (
                  <div key={draft.id} className="px-3 py-2.5 grid grid-cols-[1fr_auto_1fr] gap-2 items-start border-t border-slate-100 text-sm">
                    <span className="text-slate-800 font-medium">{draft.description || `Item ${i + 1}`}</span>
                    <span className="font-semibold text-slate-900 text-right whitespace-nowrap">{formatMoney(draft.amount)}</span>
                    <span className="text-slate-500 text-xs">{liLabel}</span>
                  </div>
                );
              })}
            </div>

            <p className="text-sm text-slate-600">This will approve the change order and create approved budget adjustments for each assigned line item.</p>

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}
            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={handleBackFromConfirm}>← Back</Button>
              <Button className="bg-green-600 hover:bg-green-700" onClick={handleConfirmApprove} disabled={splitApprove.isPending}>
                {splitApprove.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Approving…</> : <><CheckCircle className="h-4 w-4 mr-2" />Confirm & Approve</>}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Reject Modal ─────────────────────────────────────────────────────────────
function RejectModal({ co, onClose }: { co: ChangeOrder; onClose: () => void }) {
  const [explanation, setExplanation] = useState("");
  const reject = useRejectChangeOrder();
  const { toast } = useToast();

  const handleReject = async () => {
    try {
      await reject.mutateAsync({ id: co.id, pmExplanation: explanation.trim() || undefined });
      toast({ title: "Change order rejected" });
      onClose();
    } catch (err: unknown) {
      toast({
        title: "Rejection failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject Change Order</DialogTitle>
          <DialogDescription>
            Rejecting <strong>{co.trade}</strong> — {formatMoney(co.amountRequested)} from{" "}
            {co.contractorName}.
          </DialogDescription>
        </DialogHeader>

        <div className="py-2">
          <Label className="text-sm font-semibold text-slate-700 mb-2 block">
            Explanation (optional)
          </Label>
          <Textarea
            placeholder="Optionally explain why this change order is being rejected…"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            className="min-h-[100px] resize-none"
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={reject.isPending}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleReject}
            disabled={reject.isPending}
          >
            {reject.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Rejecting…</>
            ) : (
              <><XCircle className="w-4 h-4 mr-2" /> Confirm Reject</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Override Modal ───────────────────────────────────────────────────────────
function OverrideModal({ co, onClose }: { co: ChangeOrder; onClose: () => void }) {
  const [status, setStatus] = useState<"approved" | "rejected" | "pending">(co.status);
  const [explanation, setExplanation] = useState(co.pmExplanation || "");
  const override = useOverrideChangeOrder();
  const { toast } = useToast();

  const handleOverride = async () => {
    try {
      await override.mutateAsync({
        id: co.id,
        status,
        pmExplanation: explanation.trim() || undefined,
      });
      toast({ title: `Change order overridden to ${status}` });
      onClose();
    } catch (err: unknown) {
      toast({
        title: "Override failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Override Change Order</DialogTitle>
          <DialogDescription>
            Override the decision for <strong>{co.trade}</strong> — {formatMoney(co.amountRequested)}.
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 space-y-4">
          <div>
            <Label className="text-sm font-semibold text-slate-700 mb-2 block">New Status</Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as "approved" | "rejected" | "pending")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-sm font-semibold text-slate-700 mb-2 block">
              Explanation (optional)
            </Label>
            <Textarea
              placeholder="Explain the reason for this override…"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="min-h-[80px] resize-none"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={override.isPending}>
            Cancel
          </Button>
          <Button onClick={handleOverride} disabled={override.isPending}>
            {override.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving…</>
            ) : (
              <><RefreshCw className="w-4 h-4 mr-2" /> Confirm Override</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Admin CO Modal (manager submits on behalf of contractor) ─────────────────
function AdminCOModal({ onClose }: { onClose: () => void }) {
  const { data: jobs } = useJobs();
  const { data: contractors } = useContractors();
  const { toast } = useToast();
  const create = useCreateChangeOrder();

  const [jobId, setJobId] = useState("");
  const [contractorId, setContractorId] = useState("");
  const [lineItemId, setLineItemId] = useState("");
  const [trade, setTrade] = useState("");
  const [amount, setAmount] = useState("");
  const [costType, setCostType] = useState("general");
  const [description, setDescription] = useState("");
  const [adminReason, setAdminReason] = useState("");

  const { data: jobDetail } = useJob(jobId ? parseInt(jobId) : 0);

  // Flatten all leaf line items assigned to selected contractor
  const contractorLineItems = (() => {
    if (!jobDetail || !contractorId) return [];
    const cid = parseInt(contractorId);
    const flatLeaves: { id: number; trade: string; description: string }[] = [];
    for (const li of (jobDetail as { lineItems?: { id: number; trade: string; description: string; assignedToUserId: number | null; children?: { id: number; trade: string; description: string; assignedToUserId: number | null }[] }[] }).lineItems || []) {
      if (li.children && li.children.length > 0) {
        for (const child of li.children) {
          if (child.assignedToUserId === cid) {
            flatLeaves.push({ id: child.id, trade: child.trade, description: child.description });
          }
        }
      } else if (li.assignedToUserId === cid) {
        flatLeaves.push({ id: li.id, trade: li.trade, description: li.description });
      }
    }
    return flatLeaves;
  })();

  const descLen = description.trim().length;
  const reasonLen = adminReason.trim().length;
  const canSubmit =
    jobId && contractorId && lineItemId && trade && parseFloat(amount) > 0 &&
    descLen >= 20 && reasonLen >= 20;

  const handleSubmit = async () => {
    try {
      await create.mutateAsync({
        jobId: parseInt(jobId),
        lineItemId: parseInt(lineItemId),
        trade: trade.trim(),
        amountRequested: parseFloat(amount),
        costType,
        description: description.trim(),
        submittedOnBehalfOfUserId: parseInt(contractorId),
        adminReason: adminReason.trim(),
      });
      toast({ title: "Change order created on behalf of contractor" });
      onClose();
    } catch (err: unknown) {
      toast({
        title: "Failed to create change order",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  const activeJobs = (jobs || []).filter((j: { id: number; address: string; status?: string }) => j.status === "active");

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCog className="w-5 h-5 text-purple-600" />
            Add Change Order on Behalf of Contractor
          </DialogTitle>
          <DialogDescription>
            This creates an admin-initiated change order. An internal reason is required and will be logged.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Job</Label>
            <Select value={jobId} onValueChange={(v) => { setJobId(v); setContractorId(""); setLineItemId(""); }}>
              <SelectTrigger><SelectValue placeholder="Select a job…" /></SelectTrigger>
              <SelectContent>
                {activeJobs.map((j: { id: number; address: string }) => (
                  <SelectItem key={j.id} value={j.id.toString()}>{j.address}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Contractor</Label>
            <Select value={contractorId} onValueChange={(v) => { setContractorId(v); setLineItemId(""); }} disabled={!jobId}>
              <SelectTrigger><SelectValue placeholder="Select a contractor…" /></SelectTrigger>
              <SelectContent>
                {(contractors || []).map((c: { id: number; name: string; companyName: string | null }) => (
                  <SelectItem key={c.id} value={c.id.toString()}>
                    {c.name}{c.companyName ? ` (${c.companyName})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Line Item</Label>
            <Select value={lineItemId} onValueChange={setLineItemId} disabled={!contractorId || contractorLineItems.length === 0}>
              <SelectTrigger>
                <SelectValue placeholder={contractorLineItems.length === 0 && contractorId ? "No line items assigned to this contractor" : "Select a line item…"} />
              </SelectTrigger>
              <SelectContent>
                {contractorLineItems.map((li) => (
                  <SelectItem key={li.id} value={li.id.toString()}>
                    {li.trade} — {li.description.slice(0, 40)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Trade</Label>
              <Input placeholder="e.g. Framing" value={trade} onChange={(e) => setTrade(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Amount ($)</Label>
              <Input type="number" step="0.01" min="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Cost Type</Label>
            <Select value={costType} onValueChange={setCostType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {COST_TYPE_OPTIONS.map(opt => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Description <span className="text-destructive">*</span></Label>
              <span className={`text-xs ${descLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
                {descLen >= 20 ? "✓" : `${20 - descLen} more`}
              </span>
            </div>
            <Textarea
              placeholder="Describe the scope of work for this change order…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-[80px] resize-none"
            />
          </div>

          <div className="space-y-1.5 border-t pt-4">
            <div className="flex items-center gap-1.5 mb-1">
              <ShieldAlert className="w-4 h-4 text-purple-500" />
              <Label>Internal Reason <span className="text-destructive">*</span></Label>
              <span className={`text-xs ml-auto ${reasonLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
                {reasonLen >= 20 ? "✓" : `${20 - reasonLen} more`}
              </span>
            </div>
            <Textarea
              placeholder="Explain why this CO is being added administratively rather than by the contractor…"
              value={adminReason}
              onChange={(e) => setAdminReason(e.target.value)}
              className="min-h-[80px] resize-none"
            />
            <p className="text-xs text-slate-400">This reason is for internal records only and will not be visible to the contractor.</p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={create.isPending}>Cancel</Button>
          <Button
            className="bg-purple-600 hover:bg-purple-700 text-white"
            onClick={handleSubmit}
            disabled={!canSubmit || create.isPending}
          >
            {create.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Creating…</>
            ) : (
              <><UserCog className="w-4 h-4 mr-2" /> Create Change Order</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Split CO Modal ─────────────────────────────────────────────────────────
interface SplitItem {
  description: string;
  amount: string;
  lineItemId: string;
  trade: string;
}

type SplitPhase = "items" | "assign" | "confirm";

function SplitCOModal({ co, onClose }: { co: ChangeOrder; onClose: () => void }) {
  const { toast } = useToast();
  const split = useSplitChangeOrder();
  const { data: budgets } = useLineItemBudgets(co.jobId);
  const { data: trades = [] } = useTrades();

  const total = parseFloat(co.amountRequested);
  const [phase, setPhase] = useState<SplitPhase>("items");
  const [assignIdx, setAssignIdx] = useState(0);
  const [rootCause, setRootCause] = useState("");
  const [explanation, setExplanation] = useState("");
  const [items, setItems] = useState<SplitItem[]>([
    { description: "", amount: "", lineItemId: "", trade: "" },
    { description: "", amount: "", lineItemId: "", trade: "" },
  ]);

  const allocatedTotal = items.reduce((sum, it) => sum + (parseFloat(it.amount) || 0), 0);
  const remaining = total - allocatedTotal;
  const allItemsValid = items.every((it) => it.description.trim().length > 0 && parseFloat(it.amount) > 0);
  const amountsMatch = Math.abs(remaining) < 0.01;
  const phase1Valid = allItemsValid && amountsMatch && items.length >= 2;

  const curItem = items[assignIdx];
  const curItemAssigned = curItem.lineItemId !== "" && curItem.trade !== "";
  const allAssigned = items.every((it) => it.lineItemId !== "" && it.trade !== "");

  const expLen = explanation.trim().length;
  const phase3Valid = rootCause !== "" && expLen >= 20;

  const updateItem = (idx: number, field: keyof SplitItem, value: string) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));

  const addItem = () =>
    setItems((prev) => [...prev, { description: "", amount: "", lineItemId: "", trade: "" }]);

  const removeItem = (idx: number) =>
    setItems((prev) => prev.filter((_, i) => i !== idx));

  const handleLineItemSelect = (idx: number, lineItemId: string) => {
    const budget = (budgets || []).find((b) => b.lineItemId.toString() === lineItemId);
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx ? { ...it, lineItemId, trade: budget?.trade || it.trade } : it
      )
    );
  };

  const handleConfirm = async () => {
    try {
      await split.mutateAsync({
        id: co.id,
        items: items.map((it) => ({
          description: it.description.trim(),
          amountRequested: parseFloat(it.amount),
          lineItemId: parseInt(it.lineItemId),
          trade: it.trade,
        })),
        rootCauseCategory: rootCause,
        pmExplanation: explanation.trim(),
      });
      toast({
        title: `Split into ${items.length} change orders`,
        description: "Original rejected; new COs created and approved.",
      });
      onClose();
    } catch (err: unknown) {
      toast({
        title: "Split failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {phase === "items" && "Split Change Order — Define Pieces"}
            {phase === "assign" && `Split Change Order — Assign Item ${assignIdx + 1} of ${items.length}`}
            {phase === "confirm" && "Split Change Order — Confirm"}
          </DialogTitle>
          <DialogDescription>
            {phase === "items" && "Divide the total into pieces. Amounts must sum exactly to the original."}
            {phase === "assign" && "Select the SOW line item and trade group for each split piece."}
            {phase === "confirm" && "Review the split, then provide a root cause and explanation."}
          </DialogDescription>
        </DialogHeader>

        {/* ── Phase 1: Items */}
        {phase === "items" && (
          <div className="space-y-4 py-2">
            <div className="bg-slate-50 border border-slate-100 rounded-lg p-4 text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Contractor</span>
                <span className="font-medium">
                  {co.contractorName}{co.contractorCompany ? ` — ${co.contractorCompany}` : ""}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Job</span>
                <span className="font-medium text-right">{co.jobAddress}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total amount</span>
                <span className="font-bold text-primary">{formatMoney(co.amountRequested)}</span>
              </div>
              <div className="border-t border-slate-200 pt-2">
                <p className="text-slate-500 text-xs leading-relaxed line-clamp-2">{co.description}</p>
              </div>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => (
                <div key={idx} className="flex gap-2 items-start">
                  <div className="flex-1 space-y-1.5">
                    <Input
                      placeholder={`Description — piece ${idx + 1}`}
                      value={item.description}
                      onChange={(e) => updateItem(idx, "description", e.target.value)}
                      className="h-8 text-sm"
                    />
                    <Input
                      placeholder="Amount (e.g. 1500)"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={item.amount}
                      onChange={(e) => updateItem(idx, "amount", e.target.value)}
                      className="h-8 text-sm"
                    />
                  </div>
                  {items.length > 2 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 w-8 p-0 text-red-500 hover:bg-red-50 hover:text-red-600 mt-0.5"
                      onClick={() => removeItem(idx)}
                    >
                      <XCircle className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>

            <Button variant="outline" size="sm" className="h-8 text-xs w-full" onClick={addItem}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Add piece
            </Button>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Allocated: {formatMoney(allocatedTotal)}</span>
                <span className={Math.abs(remaining) < 0.01 ? "text-green-600 font-medium" : remaining < 0 ? "text-red-600 font-medium" : "text-slate-500"}>
                  {Math.abs(remaining) < 0.01
                    ? "✓ Exact match"
                    : remaining > 0
                    ? `${formatMoney(remaining)} remaining`
                    : `${formatMoney(Math.abs(remaining))} over`}
                </span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5">
                <div
                  className={`h-1.5 rounded-full transition-all ${
                    Math.abs(remaining) < 0.01
                      ? "bg-green-500"
                      : allocatedTotal > total
                      ? "bg-red-500"
                      : "bg-primary"
                  }`}
                  style={{ width: `${Math.min((allocatedTotal / total) * 100, 100)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* ── Phase 2: Assign each item */}
        {phase === "assign" && (
          <div className="space-y-4 py-2">
            <div className="flex gap-1">
              {items.map((_, i) => (
                <div
                  key={i}
                  className={`h-1.5 flex-1 rounded-full ${
                    i < assignIdx ? "bg-green-500" : i === assignIdx ? "bg-primary" : "bg-slate-200"
                  }`}
                />
              ))}
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-lg p-4 text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Piece {assignIdx + 1}</span>
                <span className="font-bold text-primary">{formatMoney(curItem.amount || "0")}</span>
              </div>
              <p className="text-slate-700 font-medium">{curItem.description}</p>
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-700 mb-2 block">
                SOW Line Item <span className="text-destructive">*</span>
              </Label>
              <LineItemPicker
                jobId={co.jobId}
                value={curItem.lineItemId}
                onChange={(v) => handleLineItemSelect(assignIdx, v)}
              />
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-700 mb-2 block">
                Trade Group <span className="text-destructive">*</span>
              </Label>
              <Select
                value={curItem.trade}
                onValueChange={(v) => updateItem(assignIdx, "trade", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select trade group…" />
                </SelectTrigger>
                <SelectContent>
                  {trades.map((t) => (
                    <SelectItem key={t.id} value={t.name}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {curItem.lineItemId && curItem.trade && (
                <p className="text-xs text-slate-400 mt-1">Auto-filled from selected line item. Override if needed.</p>
              )}
            </div>
          </div>
        )}

        {/* ── Phase 3: Confirm */}
        {phase === "confirm" && (
          <div className="space-y-4 py-2">
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="text-left px-3 py-2 text-xs text-slate-500 font-semibold">Description</th>
                    <th className="text-left px-3 py-2 text-xs text-slate-500 font-semibold">Line Item</th>
                    <th className="text-right px-3 py-2 text-xs text-slate-500 font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => {
                    const budget = (budgets || []).find((b) => b.lineItemId.toString() === item.lineItemId);
                    return (
                      <tr key={idx} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-slate-800">{item.description}</td>
                        <td className="px-3 py-2 text-slate-500 text-xs">
                          {budget ? `${budget.trade} — ${budget.description}` : "—"}
                        </td>
                        <td className="px-3 py-2 text-right font-medium">{formatMoney(item.amount)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-700 mb-2 block">
                Root Cause Category <span className="text-destructive">*</span>
              </Label>
              <Select value={rootCause} onValueChange={setRootCause}>
                <SelectTrigger>
                  <SelectValue placeholder="Select root cause…" />
                </SelectTrigger>
                <SelectContent>
                  {ROOT_CAUSE_CATEGORIES.map((rc) => (
                    <SelectItem key={rc.value} value={rc.value}>{rc.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-700 mb-2 block">
                PM Explanation <span className="text-destructive">*</span>
              </Label>
              <Textarea
                placeholder="Explain the reason for splitting this change order…"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                className="min-h-[100px] resize-none"
              />
              <div className="flex justify-between mt-1">
                <span className={`text-xs ${expLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
                  {expLen >= 20 ? "✓ Minimum met" : `${20 - expLen} more characters needed`}
                </span>
                <span className="text-xs text-slate-400">{expLen} chars</span>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          {phase === "items" && (
            <>
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button
                onClick={() => { setAssignIdx(0); setPhase("assign"); }}
                disabled={!phase1Valid}
              >
                Next — Assign Items
              </Button>
            </>
          )}
          {phase === "assign" && (
            <>
              <Button
                variant="outline"
                onClick={() => (assignIdx === 0 ? setPhase("items") : setAssignIdx((i) => i - 1))}
              >
                Back
              </Button>
              {assignIdx < items.length - 1 ? (
                <Button
                  onClick={() => setAssignIdx((i) => i + 1)}
                  disabled={!curItemAssigned}
                >
                  Next Item
                </Button>
              ) : (
                <Button
                  onClick={() => setPhase("confirm")}
                  disabled={!allAssigned}
                >
                  Review & Confirm
                </Button>
              )}
            </>
          )}
          {phase === "confirm" && (
            <>
              <Button
                variant="outline"
                onClick={() => { setAssignIdx(items.length - 1); setPhase("assign"); }}
                disabled={split.isPending}
              >
                Back
              </Button>
              <Button
                className="bg-green-600 hover:bg-green-700 text-white"
                onClick={handleConfirm}
                disabled={!phase3Valid || split.isPending}
              >
                {split.isPending ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Splitting…</>
                ) : (
                  <><CheckCircle className="w-4 h-4 mr-2" />Confirm Split</>
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Change Order Row (expandable) ────────────────────────────────────────────
function ChangeOrderRow({
  co,
  allChangeOrders,
  isPrivileged,
  isOwner,
}: {
  co: ChangeOrder;
  allChangeOrders: ChangeOrder[];
  isPrivileged: boolean;
  isOwner: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const deleteMut = useDeleteChangeOrder();
  const { toast } = useToast();

  const handleDelete = async () => {
    try {
      await deleteMut.mutateAsync(co.id);
      toast({ title: "Change order deleted" });
      setDeleteConfirmOpen(false);
    } catch (err: unknown) {
      toast({
        title: "Failed to delete",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <>
      <Card className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
        <CardContent className="p-0">
          <button
            className="w-full text-left p-5 flex items-start justify-between gap-4"
            onClick={() => setExpanded((v) => !v)}
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <Badge
                  variant="outline"
                  className={`${STATUS_COLORS[co.status]} border capitalize text-xs font-medium`}
                >
                  {co.status}
                </Badge>
                <span className="text-xs text-slate-400">{formatDate(co.createdAt)}</span>
              </div>
              <div className="flex items-start gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                <span className="font-semibold text-slate-900 text-sm">{co.jobAddress}</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 ml-5">
                {co.trade}
                {isPrivileged && (
                  <> · {co.contractorName}{co.contractorCompany ? ` (${co.contractorCompany})` : ""}</>
                )}
              </p>
            </div>

            <div className="text-right flex-shrink-0 flex flex-col items-end gap-1">
              <span className="text-lg font-display font-bold text-slate-900">
                +{formatMoney(co.amountRequested)}
              </span>
              {expanded ? (
                <ChevronUp className="w-4 h-4 text-slate-400 mt-1" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 mt-1" />
              )}
            </div>
          </button>

          <AnimatePresence>
            {expanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="border-t border-slate-100 mx-5" />

                {/* Description */}
                <div className="px-5 py-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Description
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{co.description}</p>
                </div>

                {/* PM Explanation */}
                {co.pmExplanation && (
                  <div className="px-5 pb-4">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      <MessageSquare className="w-3 h-3" />
                      PM Explanation
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed italic">
                      "{co.pmExplanation}"
                    </p>
                  </div>
                )}

                {/* Admin-initiated indicator */}
                {co.adminInitiated && isPrivileged && (
                  <div className="px-5 pb-4">
                    <div className="flex items-center gap-2 p-2.5 bg-purple-50 border border-purple-100 rounded-lg">
                      <UserCog className="w-4 h-4 text-purple-500 flex-shrink-0" />
                      <span className="text-xs text-purple-700 font-medium">
                        Admin-initiated on behalf of {co.contractorName}
                      </span>
                    </div>
                  </div>
                )}

                {/* Actions */}
                {(isPrivileged || isOwner) && (
                  <div className="px-5 pb-5 flex flex-wrap gap-2">
                    {isPrivileged && co.status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          className="bg-green-600 hover:bg-green-700 text-white h-8 text-xs"
                          onClick={(e) => { e.stopPropagation(); setApproveOpen(true); }}
                        >
                          <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-8 text-xs"
                          onClick={(e) => { e.stopPropagation(); setRejectOpen(true); }}
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1.5" />
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs text-slate-700 border-slate-300"
                          onClick={(e) => { e.stopPropagation(); setSplitOpen(true); }}
                        >
                          <Scissors className="w-3.5 h-3.5 mr-1.5" />
                          Split CO
                        </Button>
                      </>
                    )}
                    {isOwner && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={(e) => { e.stopPropagation(); setOverrideOpen(true); }}
                        >
                          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                          Override
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                          onClick={(e) => { e.stopPropagation(); setDeleteConfirmOpen(true); }}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                          Delete
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {approveOpen && (
        <ApproveModal co={co} changeOrders={allChangeOrders} onClose={() => setApproveOpen(false)} />
      )}
      {rejectOpen && <RejectModal co={co} onClose={() => setRejectOpen(false)} />}
      {overrideOpen && <OverrideModal co={co} onClose={() => setOverrideOpen(false)} />}
      {splitOpen && <SplitCOModal co={co} onClose={() => setSplitOpen(false)} />}
      {deleteConfirmOpen && (
        <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Change Order?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete this change order request. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 hover:bg-red-700"
                onClick={handleDelete}
                disabled={deleteMut.isPending}
              >
                {deleteMut.isPending ? "Deleting..." : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}

// ─── Classify Modal ───────────────────────────────────────────────────────────
function LineItemPicker({
  jobId,
  value,
  onChange,
  filterTrade,
}: {
  jobId: number;
  value: string;
  onChange: (v: string) => void;
  filterTrade?: string | null;
}) {
  const { data: budgets, isLoading } = useLineItemBudgets(jobId);

  const tradeNorm = filterTrade?.toLowerCase().trim() ?? "";

  // Build an ordered list of trade groups: matching trade first, then alphabetical
  const groupMap = new Map<string, typeof budgets>();
  for (const b of budgets || []) {
    if (!groupMap.has(b.trade)) groupMap.set(b.trade, []);
    groupMap.get(b.trade)!.push(b);
  }

  const matchingTrade = filterTrade
    ? [...groupMap.keys()].find((t) => t.toLowerCase().trim() === tradeNorm) ?? null
    : null;
  const otherTrades = [...groupMap.keys()]
    .filter((t) => t !== matchingTrade)
    .sort((a, b) => a.localeCompare(b));
  const orderedTrades = matchingTrade ? [matchingTrade, ...otherTrades] : otherTrades;

  // For the trigger: show "Trade — Description" for the selected item
  const selectedBudget = value ? (budgets || []).find((b) => b.lineItemId.toString() === value) : null;

  return (
    <Select value={value} onValueChange={onChange} disabled={isLoading || !budgets}>
      <SelectTrigger>
        {selectedBudget ? (
          <span className="truncate text-sm">
            <span className="text-slate-500 font-medium">{selectedBudget.trade}</span>
            <span className="text-slate-400 mx-1">—</span>
            {selectedBudget.description}
          </span>
        ) : (
          <SelectValue placeholder={isLoading ? "Loading line items…" : "Select a line item…"} />
        )}
      </SelectTrigger>
      <SelectContent>
        {orderedTrades.map((trade, i) => {
          const items = groupMap.get(trade) || [];
          const isMatch = trade === matchingTrade;
          return (
            <SelectGroup key={trade}>
              {i > 0 && <SelectSeparator />}
              <SelectLabel
                className={
                  isMatch
                    ? "text-primary font-bold text-xs uppercase tracking-wider"
                    : "text-slate-500 font-semibold text-xs uppercase tracking-wider"
                }
              >
                {trade}
                {isMatch && (
                  <span className="ml-1.5 text-[10px] font-normal normal-case tracking-normal bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">
                    matching
                  </span>
                )}
              </SelectLabel>
              {items.map((b) => (
                <SelectItem key={b.lineItemId} value={b.lineItemId.toString()} className="pl-4">
                  {b.description}
                </SelectItem>
              ))}
            </SelectGroup>
          );
        })}
      </SelectContent>
    </Select>
  );
}

// ─── Pending Contractor Requests (privileged view) ───────────────────────────
function PendingContractorRequestCard({ req }: { req: ContractorRequest }) {
  const classify = useClassifyContractorRequest();
  const { toast } = useToast();
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const handle = async (action: "change_order" | "missing_line_item" | "reject") => {
    try {
      await classify.mutateAsync({
        id: req.id,
        action,
        trade: req.trade ?? req.lineItemTrade ?? "",
        lineItemId: req.lineItemId ?? null,
        pmExplanation: action === "reject" ? rejectReason || undefined : undefined,
      });
      toast({
        title:
          action === "change_order"
            ? "Classified as Change Order"
            : action === "missing_line_item"
              ? "Classified as New Line Item"
              : "Request Rejected",
      });
      setShowReject(false);
      setRejectReason("");
    } catch (e: unknown) {
      toast({ title: "Error", description: e instanceof Error ? e.message : "Failed", variant: "destructive" });
    }
  };

  return (
    <Card className="border border-yellow-200 bg-yellow-50">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800 truncate">{req.jobAddress}</p>
            <p className="text-xs text-slate-500">
              {req.contractorName}
              {req.contractorCompany ? ` · ${req.contractorCompany}` : ""}
            </p>
          </div>
          <span className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800">
            Pending Review
          </span>
        </div>

        <div className="text-xs text-slate-500 font-medium uppercase tracking-wide">{req.trade}</div>
        <p className="text-sm text-slate-700 leading-relaxed">{req.description}</p>

        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-900">{formatMoney(parseFloat(req.amountRequested))}</span>
          <span className="text-slate-400 text-xs">{formatDate(req.createdAt)}</span>
        </div>

        {showReject ? (
          <div className="space-y-2 border-t border-yellow-200 pt-3">
            <Textarea
              placeholder="Rejection reason (optional)"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="text-sm min-h-[64px]"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="destructive"
                disabled={classify.isPending}
                onClick={() => handle("reject")}
                className="flex-1"
              >
                {classify.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm Reject"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowReject(false)} className="flex-1">
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2 border-t border-yellow-200 pt-3 flex-wrap">
            <Button
              size="sm"
              variant="default"
              disabled={classify.isPending}
              onClick={() => handle("change_order")}
              className="flex-1 text-xs"
            >
              {classify.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "→ Change Order"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={classify.isPending}
              onClick={() => handle("missing_line_item")}
              className="flex-1 text-xs"
            >
              {classify.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "→ New Line Item"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={classify.isPending}
              onClick={() => setShowReject(true)}
              className="text-red-600 hover:text-red-700 hover:bg-red-50 text-xs"
            >
              Reject
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ChangeOrdersList() {
  const { user } = useAuth();
  const { data: changeOrders, isLoading, error } = useChangeOrders();
  const { data: contractorRequests } = useContractorRequests();
  const [filter, setFilter] = useState<FilterTab>("pending");
  const [addressSearch, setAddressSearch] = useState("");

  const isContractor = user?.role === "contractor";
  const isPrivileged = user?.role === "pm" || user?.role === "ops" || user?.role === "owner";
  const isOwner = user?.role === "owner";

  const pendingContractorRequests = isPrivileged
    ? (contractorRequests ?? []).filter((r) => r.status === "pending")
    : [];

  const addressSearchLower = addressSearch.toLowerCase().trim();

  const filtered = isPrivileged
    ? (changeOrders || []).filter((co) => filter === "all" || co.status === filter)
    : (changeOrders || [])
        .filter((co) =>
          !addressSearchLower || co.jobAddress.toLowerCase().includes(addressSearchLower)
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Header */}
        <div className="flex items-start justify-between mb-8 gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
              {isContractor ? "My Change Orders" : "Change Orders"}
            </h1>
            <p className="mt-2 text-slate-600">
              {isContractor
                ? "Track the status of your submitted change orders."
                : "Review and approve or reject contractor-submitted change orders."}
            </p>
          </div>
          {isContractor && (
            <Link href="/change-orders/new">
              <Button className="shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5 flex-shrink-0">
                <Plus className="w-4 h-4 mr-2" />
                Request Change Order
              </Button>
            </Link>
          )}
        </div>

        {isPrivileged ? (
          <div>
            {/* Pending contractor requests awaiting classification */}
            {pendingContractorRequests.length > 0 && (
              <div className="mb-8">
                <h2 className="text-base font-semibold text-slate-800 mb-3 flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-yellow-500 text-white text-xs font-bold">
                    {pendingContractorRequests.length}
                  </span>
                  Pending Contractor Requests
                </h2>
                <div className="space-y-4">
                  {pendingContractorRequests.map((req) => (
                    <PendingContractorRequestCard key={req.id} req={req} />
                  ))}
                </div>
                <div className="mt-4 border-t border-slate-200" />
              </div>
            )}

            <div className="flex items-center gap-3 mb-6">
              <div className="flex gap-1">
                {(["pending", "approved", "rejected", "all"] as FilterTab[]).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setFilter(tab)}
                    className={`px-3 py-1 rounded-full text-xs font-medium capitalize transition-colors ${
                      filter === tab
                        ? "bg-primary text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
                <p>Loading change orders…</p>
              </div>
            ) : error ? (
              <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
                Failed to load change orders.
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <FileText className="w-12 h-12 text-slate-300 mb-4" />
                <h3 className="text-xl font-bold text-slate-900 mb-2">No {filter === "all" ? "" : filter} change orders</h3>
                <p className="text-slate-500 text-sm">Change orders will appear here once submitted.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {filtered.map((co, i) => (
                  <motion.div
                    key={co.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: i * 0.04 }}
                  >
                    <ChangeOrderRow
                      co={co}
                      allChangeOrders={changeOrders || []}
                      isPrivileged={isPrivileged}
                      isOwner={isOwner}
                    />
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key="change-orders" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {/* Address search for contractors */}
              <div className="relative mb-5">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={addressSearch}
                  onChange={(e) => setAddressSearch(e.target.value)}
                  placeholder="Search by address…"
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-sm"
                />
              </div>
              {isLoading ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                  <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
                  <p>Loading change orders…</p>
                </div>
              ) : error ? (
                <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
                  Failed to load change orders.
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <FileText className="w-12 h-12 text-slate-300 mb-4" />
                  <h3 className="text-xl font-bold text-slate-900 mb-2">
                    {addressSearchLower ? "No matching change orders" : "No change orders yet"}
                  </h3>
                  <p className="text-slate-500 max-w-sm">
                    {addressSearchLower
                      ? "Try a different address."
                      : "Request a change order from the payment request builder or the button above."}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filtered.map((co, i) => (
                    <motion.div
                      key={co.id}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: i * 0.04 }}
                    >
                      <ChangeOrderRow
                        co={co}
                        allChangeOrders={changeOrders || []}
                        isPrivileged={false}
                        isOwner={false}
                      />
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
    </div>
  );
}
