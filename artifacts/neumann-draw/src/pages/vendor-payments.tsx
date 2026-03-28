import { useState } from "react";
import { Navbar } from "@/components/layout/navbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ChevronDown,
  ChevronUp,
  CheckCircle,
  XCircle,
  FileText,
  Loader2,
  Building2,
  Users,
  DollarSign,
  Calendar,
  Scissors,
  Plus,
  Trash2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import {
  useVendorPaymentRequests,
  useApproveVendorPaymentRequest,
  useSplitApproveVendorPaymentRequest,
  useRejectVendorPaymentRequest,
  useVendorList,
  usePublicJobs,
  usePublicParentLineItems,
  usePublicChildLineItems,
  type VendorPaymentRequest,
  type ContractorAccount,
  type SplitApproveItem,
} from "@/hooks/use-vendor-payments";

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
  approved: "bg-green-100 text-green-800 border-green-200",
  rejected: "bg-red-100 text-red-800 border-red-200",
};

const formatMoney = (n: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

const formatDate = (s: string) =>
  new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

type FilterStatus = "pending" | "approved" | "rejected" | "all";

// ─── Approve Modal ─────────────────────────────────────────────────────────────

type ApproveStep = 1 | 2 | 3;

interface NewLineItemForm {
  trade: string;
  description: string;
  quantity: string;
  unit: string;
  pricePerUnit: string;
}

interface SplitItemDraft {
  id: string;
  description: string;
  amount: string;
}

interface SplitAssignment {
  jobId: number | null;
  parentId: number | null;
  childId: string;
  newLi: NewLineItemForm;
}

const BLANK_LI: NewLineItemForm = { trade: "", description: "", quantity: "", unit: "", pricePerUnit: "" };

function NewLineItemFields({
  value,
  onChange,
}: {
  value: NewLineItemForm;
  onChange: (v: NewLineItemForm) => void;
}) {
  const total = value.quantity && value.pricePerUnit
    ? parseFloat(value.quantity) * parseFloat(value.pricePerUnit) : null;
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden space-y-3 border border-amber-200 bg-amber-50 rounded-xl p-4"
    >
      <p className="text-xs font-semibold text-amber-800">This will create a new post-SOW line item</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label className="text-xs font-medium">Trade name</Label>
          <Input value={value.trade} onChange={(e) => onChange({ ...value, trade: e.target.value })} placeholder="e.g. Electrical" className="mt-1 h-10 text-sm" />
        </div>
        <div className="col-span-2">
          <Label className="text-xs font-medium">Description / Name</Label>
          <Input value={value.description} onChange={(e) => onChange({ ...value, description: e.target.value })} placeholder="e.g. Panel upgrade" className="mt-1 h-10 text-sm" />
        </div>
        <div>
          <Label className="text-xs font-medium">Quantity</Label>
          <Input type="number" min="0.01" step="any" value={value.quantity} onChange={(e) => onChange({ ...value, quantity: e.target.value })} placeholder="1" className="mt-1 h-10 text-sm" />
        </div>
        <div>
          <Label className="text-xs font-medium">Unit</Label>
          <Input value={value.unit} onChange={(e) => onChange({ ...value, unit: e.target.value })} placeholder="ls / ea / hr" className="mt-1 h-10 text-sm" />
        </div>
        <div className="col-span-2">
          <Label className="text-xs font-medium">Price per unit ($)</Label>
          <Input type="number" min="0.01" step="0.01" value={value.pricePerUnit} onChange={(e) => onChange({ ...value, pricePerUnit: e.target.value })} placeholder="0.00" className="mt-1 h-10 text-sm" />
        </div>
        {total !== null && !isNaN(total) && (
          <div className="col-span-2 text-sm font-semibold text-slate-700">Total budgeted: {formatMoney(total)}</div>
        )}
      </div>
    </motion.div>
  );
}

function ApproveModal({
  vpr,
  onClose,
}: {
  vpr: VendorPaymentRequest;
  onClose: () => void;
}) {
  const totalAmount = parseFloat(vpr.amountRequested);

  // ── Normal flow state
  const [step, setStep] = useState<ApproveStep>(1);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(vpr.jobId);
  const [parentId, setParentId] = useState<number | null>(null);
  const [childId, setChildId] = useState<string>("");
  const [newLi, setNewLi] = useState<NewLineItemForm>(BLANK_LI);
  const [pmStartDate, setPmStartDate] = useState(vpr.workStartDate ?? "");
  const [pmEndDate, setPmEndDate] = useState(vpr.workEndDate ?? "");

  // ── Split flow state
  const [splitMode, setSplitMode] = useState(false);
  const [splitPhase, setSplitPhase] = useState<"items" | "assign" | "confirm">("items");
  const [splitItems, setSplitItems] = useState<SplitItemDraft[]>([
    { id: "a", description: "", amount: "" },
    { id: "b", description: "", amount: "" },
  ]);
  const [splitAssignments, setSplitAssignments] = useState<SplitAssignment[]>([]);
  const [splitAssignIdx, setSplitAssignIdx] = useState(0);
  const [curJobId, setCurJobId] = useState<number | null>(vpr.jobId);
  const [curParentId, setCurParentId] = useState<number | null>(null);
  const [curChildId, setCurChildId] = useState<string>("");
  const [curNewLi, setCurNewLi] = useState<NewLineItemForm>(BLANK_LI);

  const [stepError, setStepError] = useState("");

  // ── Data fetching
  const needsJobSelection = vpr.jobId === null;
  const { data: jobs, isLoading: jobsLoading } = usePublicJobs({ enabled: needsJobSelection });

  const normalQueryJobId = splitMode ? null : selectedJobId;
  const normalQueryParentId = splitMode ? null : parentId;
  const splitQueryJobId = splitMode ? curJobId : null;
  const splitQueryParentId = splitMode ? curParentId : null;

  const { data: normalParents, isLoading: normalParentsLoading } = usePublicParentLineItems(normalQueryJobId);
  const { data: normalChildren, isLoading: normalChildrenLoading } = usePublicChildLineItems(normalQueryParentId);
  const { data: splitParents, isLoading: splitParentsLoading } = usePublicParentLineItems(splitQueryJobId);
  const { data: splitChildren, isLoading: splitChildrenLoading } = usePublicChildLineItems(splitQueryParentId);

  const parents = splitMode ? splitParents : normalParents;
  const parentsLoading = splitMode ? splitParentsLoading : normalParentsLoading;
  const children = splitMode ? splitChildren : normalChildren;
  const childrenLoading = splitMode ? splitChildrenLoading : normalChildrenLoading;

  const approve = useApproveVendorPaymentRequest();
  const splitApprove = useSplitApproveVendorPaymentRequest();
  const { toast } = useToast();

  const isCreateNew = childId === "__new__";
  const isCurCreateNew = curChildId === "__new__";
  const selectedChild = children?.find((c) => String(c.id) === childId);
  const selectedParent = parents?.find((p) => p.id === parentId);
  const selectedJob = jobs?.find((j) => j.id === selectedJobId);
  const displayAddress = vpr.jobAddress ?? selectedJob?.address ?? null;
  const newLiTotal = newLi.quantity && newLi.pricePerUnit
    ? parseFloat(newLi.quantity) * parseFloat(newLi.pricePerUnit) : null;

  // ── Split item total math
  const splitAllocated = splitItems.reduce((sum, it) => sum + (parseFloat(it.amount) || 0), 0);
  const splitRemaining = totalAmount - splitAllocated;
  const splitAllocPct = Math.min(100, (splitAllocated / totalAmount) * 100);

  // ── Validation
  function validateStep2(): boolean {
    if (needsJobSelection && !selectedJobId) { setStepError("Please match this request to a project"); return false; }
    if (!parentId) { setStepError("Please select a trade group"); return false; }
    if (!childId) { setStepError("Please select a line item"); return false; }
    if (isCreateNew) {
      if (!newLi.trade.trim() || !newLi.description.trim() || !newLi.quantity || !newLi.unit.trim() || !newLi.pricePerUnit) { setStepError("Please fill out all new line item fields"); return false; }
      const qty = parseFloat(newLi.quantity); const ppu = parseFloat(newLi.pricePerUnit);
      if (isNaN(qty) || qty <= 0 || isNaN(ppu) || ppu <= 0) { setStepError("Quantity and price per unit must be positive numbers"); return false; }
    }
    setStepError(""); return true;
  }

  function validateSplitItems(): boolean {
    if (splitItems.length < 2) { setStepError("Add at least 2 items to split"); return false; }
    for (const it of splitItems) {
      if (!it.description.trim()) { setStepError("All items need a description"); return false; }
      const amt = parseFloat(it.amount);
      if (isNaN(amt) || amt <= 0) { setStepError("All items need a positive amount"); return false; }
    }
    if (Math.abs(splitAllocated - totalAmount) > 0.005) {
      setStepError(`Total must equal ${formatMoney(totalAmount)} (you have ${formatMoney(splitAllocated)})`);
      return false;
    }
    setStepError(""); return true;
  }

  function validateCurAssignment(): boolean {
    if (needsJobSelection && !curJobId) { setStepError("Select a project for this item"); return false; }
    if (!curParentId) { setStepError("Select a trade group"); return false; }
    if (!curChildId) { setStepError("Select a line item"); return false; }
    if (isCurCreateNew) {
      if (!curNewLi.trade.trim() || !curNewLi.description.trim() || !curNewLi.quantity || !curNewLi.unit.trim() || !curNewLi.pricePerUnit) { setStepError("Fill out all new line item fields"); return false; }
      const qty = parseFloat(curNewLi.quantity); const ppu = parseFloat(curNewLi.pricePerUnit);
      if (isNaN(qty) || qty <= 0 || isNaN(ppu) || ppu <= 0) { setStepError("Quantity and price per unit must be positive numbers"); return false; }
    }
    setStepError(""); return true;
  }

  // ── Split assignment helpers
  function saveCurAssignment(): SplitAssignment[] {
    const updated = [...splitAssignments];
    updated[splitAssignIdx] = { jobId: curJobId, parentId: curParentId, childId: curChildId, newLi: { ...curNewLi } };
    setSplitAssignments(updated);
    return updated;
  }

  function loadAssignmentAt(assignments: SplitAssignment[], idx: number) {
    const a = assignments[idx];
    if (a) {
      setCurJobId(a.jobId ?? vpr.jobId);
      setCurParentId(a.parentId);
      setCurChildId(a.childId);
      setCurNewLi({ ...a.newLi });
    } else {
      setCurJobId(vpr.jobId);
      setCurParentId(null);
      setCurChildId("");
      setCurNewLi(BLANK_LI);
    }
  }

  function handleEnterSplitMode() {
    setSplitMode(true);
    setSplitPhase("items");
    setStep(1);
    setStepError("");
  }

  function handleSplitContinue() {
    if (!validateSplitItems()) return;
    const initialAssignments: SplitAssignment[] = splitItems.map((_, i) =>
      splitAssignments[i] ?? { jobId: vpr.jobId, parentId: null, childId: "", newLi: BLANK_LI }
    );
    setSplitAssignments(initialAssignments);
    setSplitAssignIdx(0);
    loadAssignmentAt(initialAssignments, 0);
    setSplitPhase("assign");
    setStep(2);
    setStepError("");
  }

  function handleSplitNextItem() {
    if (!validateCurAssignment()) return;
    const updated = saveCurAssignment();
    if (splitAssignIdx < splitItems.length - 1) {
      const nextIdx = splitAssignIdx + 1;
      setSplitAssignIdx(nextIdx);
      loadAssignmentAt(updated, nextIdx);
    } else {
      setSplitPhase("confirm");
      setStep(3);
    }
    setStepError("");
  }

  function handleSplitPrevItem() {
    const updated = saveCurAssignment();
    if (splitAssignIdx > 0) {
      const prevIdx = splitAssignIdx - 1;
      setSplitAssignIdx(prevIdx);
      loadAssignmentAt(updated, prevIdx);
    } else {
      setSplitPhase("items");
      setStep(1);
    }
    setStepError("");
  }

  function handleBackFromSplitConfirm() {
    setSplitPhase("assign");
    setStep(2);
    const lastIdx = splitItems.length - 1;
    setSplitAssignIdx(lastIdx);
    loadAssignmentAt(splitAssignments, lastIdx);
    setStepError("");
  }

  // ── Final submit handlers
  async function handleConfirmApprove() {
    setStepError("");
    try {
      const jobIdPayload = needsJobSelection && selectedJobId ? { job_id: selectedJobId } : {};
      const datePayload = { pm_start_date: pmStartDate || null, pm_end_date: pmEndDate || null };
      if (isCreateNew) {
        await approve.mutateAsync({
          id: vpr.id, ...jobIdPayload, ...datePayload,
          new_line_item: { parent_line_item_id: parentId ?? undefined, trade: newLi.trade.trim(), name: newLi.description.trim(), description: newLi.description.trim(), quantity: parseFloat(newLi.quantity), unit: newLi.unit.trim(), price_per_unit: parseFloat(newLi.pricePerUnit) },
        });
      } else {
        await approve.mutateAsync({ id: vpr.id, ...jobIdPayload, ...datePayload, line_item_id: parseInt(childId) });
      }
      toast({ title: "Payment approved", description: "Budget updated successfully." });
      onClose();
    } catch (e: unknown) { setStepError(e instanceof Error ? e.message : "Approval failed"); }
  }

  async function handleConfirmSplitApprove() {
    setStepError("");
    try {
      const items: SplitApproveItem[] = splitItems.map((draft, i) => {
        const a = splitAssignments[i];
        const base: SplitApproveItem = { description: draft.description, amount: parseFloat(draft.amount) };
        if (needsJobSelection && a.jobId) base.job_id = a.jobId;
        if (a.childId === "__new__") {
          base.new_line_item = { parent_line_item_id: a.parentId ?? undefined, trade: a.newLi.trade.trim(), name: a.newLi.description.trim(), description: a.newLi.description.trim(), quantity: parseFloat(a.newLi.quantity), unit: a.newLi.unit.trim(), price_per_unit: parseFloat(a.newLi.pricePerUnit) };
        } else {
          base.line_item_id = parseInt(a.childId);
        }
        return base;
      });
      await splitApprove.mutateAsync({ id: vpr.id, items });
      toast({ title: "Payment split & approved", description: `Split into ${items.length} budget entries.` });
      onClose();
    } catch (e: unknown) { setStepError(e instanceof Error ? e.message : "Split approval failed"); }
  }

  // ── Step label
  const stepLabel = splitMode
    ? splitPhase === "items" ? "Split Items"
    : splitPhase === "assign" ? `Assign Item ${splitAssignIdx + 1} of ${splitItems.length}`
    : "Confirm Split"
    : `Step ${step} of 3`;

  // ── Assignment panel (used for both normal step 2 and split assign)
  const effectiveJobId = splitMode ? curJobId : selectedJobId;
  const effectiveParentId = splitMode ? curParentId : parentId;
  const effectiveChildId = splitMode ? curChildId : childId;
  const effectiveIsNew = effectiveChildId === "__new__";

  function renderAssignmentPanel() {
    const onJobChange = splitMode
      ? (v: string) => { setCurJobId(Number(v)); setCurParentId(null); setCurChildId(""); }
      : (v: string) => { setSelectedJobId(Number(v)); setParentId(null); setChildId(""); };
    const onParentChange = splitMode
      ? (v: string) => { setCurParentId(Number(v)); setCurChildId(""); }
      : (v: string) => { setParentId(Number(v)); setChildId(""); };
    const onChildChange = splitMode ? setCurChildId : setChildId;

    return (
      <div className="space-y-4">
        {/* Job matching */}
        {needsJobSelection && (
          <div className="space-y-3 border border-amber-200 bg-amber-50 rounded-xl p-4">
            <div>
              <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-1">Contractor entered</p>
              <p className="text-sm text-amber-900 font-medium">{vpr.jobAddress ?? "—"}</p>
            </div>
            <div>
              <Label className="text-sm font-medium text-slate-700">Match to project <span className="text-red-500">*</span></Label>
              <Select value={effectiveJobId ? String(effectiveJobId) : ""} onValueChange={onJobChange}>
                <SelectTrigger className="mt-1 h-11">
                  <SelectValue placeholder={jobsLoading ? "Loading jobs…" : "Select matching project"} />
                </SelectTrigger>
                <SelectContent>
                  {jobs?.map((j) => <SelectItem key={j.id} value={String(j.id)}>{j.address}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {!needsJobSelection && (
          <p className="text-sm text-slate-600">
            {splitMode
              ? <>Assign <strong>{formatMoney(splitItems[splitAssignIdx]?.amount || "0")}</strong> to a budget line item.</>
              : <>Assign this {formatMoney(vpr.amountRequested)} payment to a budget line item on <strong>{displayAddress}</strong>.</>
            }
          </p>
        )}

        {effectiveJobId && (
          <div>
            <Label className="text-sm font-medium">Trade group</Label>
            <Select value={effectiveParentId ? String(effectiveParentId) : ""} onValueChange={onParentChange}>
              <SelectTrigger className="mt-1 h-11">
                <SelectValue placeholder={parentsLoading ? "Loading…" : "Select trade group"} />
              </SelectTrigger>
              <SelectContent>
                {parents?.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.trade}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}

        {effectiveJobId && effectiveParentId && (
          <div>
            <Label className="text-sm font-medium">Line item</Label>
            <Select value={effectiveChildId} onValueChange={onChildChange}>
              <SelectTrigger className="mt-1 h-11">
                <SelectValue placeholder={childrenLoading ? "Loading…" : "Select line item"} />
              </SelectTrigger>
              <SelectContent>
                {children?.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.description}</SelectItem>)}
                <SelectItem value="__new__">Other / Not listed — create new line item</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        <AnimatePresence>
          {effectiveIsNew && (
            <NewLineItemFields
              value={splitMode ? curNewLi : newLi}
              onChange={splitMode ? setCurNewLi : setNewLi}
            />
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {splitMode ? "Split Payment" : "Approve Vendor Payment"}
            <span className="ml-3 text-sm font-normal text-slate-500">{stepLabel}</span>
          </DialogTitle>
        </DialogHeader>

        {/* Progress dots */}
        <div className="flex gap-2 mb-2">
          {([1, 2, 3] as ApproveStep[]).map((s) => (
            <div key={s} className={`h-1.5 flex-1 rounded-full transition-colors ${step >= s ? "bg-primary" : "bg-slate-200"}`} />
          ))}
        </div>

        {/* ── Normal Step 1 — Review */}
        {!splitMode && step === 1 && (
          <div className="space-y-4">
            <DetailRow label="Vendor" value={vpr.vendorName} />
            {vpr.vendorCompany && <DetailRow label="Company" value={vpr.vendorCompany} />}

            {needsJobSelection ? (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Job</p>
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  <span className="text-xs font-semibold text-amber-700 mt-0.5 shrink-0">Unmatched</span>
                  <span className="text-sm text-amber-900">Contractor entered: <em>{vpr.jobAddress ?? "—"}</em></span>
                </div>
              </div>
            ) : (
              <DetailRow label="Job" value={displayAddress} />
            )}

            <DetailRow label="Amount" value={formatMoney(vpr.amountRequested)} />
            <DetailRow label="Submitted" value={formatDate(vpr.createdAt)} />
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Work Description</p>
              <p className="text-sm text-slate-800 whitespace-pre-wrap bg-slate-50 rounded-lg px-3 py-2">{vpr.description}</p>
            </div>
            {vpr.invoicePath && <DetailRow label="Invoice" value="Uploaded (stub — Google Drive pending)" />}

            {(vpr.workStartDate || vpr.workEndDate) && (
              <div className="border border-blue-200 bg-blue-50 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-blue-800 uppercase tracking-wide">Verify Work Dates</p>
                <p className="text-xs text-blue-700">Contractor reported: {vpr.workStartDate ?? "—"} → {vpr.workEndDate ?? "—"}</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-blue-900">Verified Start Date</Label>
                    <Input type="date" value={pmStartDate} onChange={(e) => setPmStartDate(e.target.value)} className="h-9 text-sm bg-white" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-blue-900">Verified End Date</Label>
                    <Input type="date" value={pmEndDate} onChange={(e) => setPmEndDate(e.target.value)} className="h-9 text-sm bg-white" />
                  </div>
                </div>
              </div>
            )}

            {/* Split prompt */}
            <div className="border border-dashed border-slate-300 rounded-xl p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-700">Split this payment?</p>
                <p className="text-xs text-slate-500 mt-0.5">Allocate across multiple budget line items</p>
              </div>
              <Button variant="outline" size="sm" onClick={handleEnterSplitMode} className="shrink-0 gap-1.5">
                <Scissors className="h-3.5 w-3.5" />
                Split
              </Button>
            </div>

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button onClick={() => { setStepError(""); setStep(2); }}>Assign to Budget →</Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Normal Step 2 — Assign */}
        {!splitMode && step === 2 && (
          <div className="space-y-4">
            {renderAssignmentPanel()}

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => { setStepError(""); setStep(1); }}>← Back</Button>
              <Button onClick={() => { if (validateStep2()) setStep(3); }}>Review →</Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Normal Step 3 — Confirm */}
        {!splitMode && step === 3 && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 space-y-2">
              <DetailRow label="Vendor" value={vpr.vendorName} />
              <DetailRow label="Amount" value={formatMoney(vpr.amountRequested)} />
              {needsJobSelection && selectedJob && <DetailRow label="Job matched to" value={selectedJob.address} />}
              {isCreateNew ? (
                <>
                  <DetailRow label="Action" value="Create new post-SOW line item" />
                  <DetailRow label="Trade" value={newLi.trade} />
                  <DetailRow label="Description" value={newLi.description} />
                  <DetailRow label="Total budget" value={newLiTotal !== null && !isNaN(newLiTotal) ? formatMoney(newLiTotal) : "—"} />
                </>
              ) : (
                <>
                  <DetailRow label="Trade group" value={selectedParent?.trade ?? "—"} />
                  <DetailRow label="Line item" value={selectedChild?.description ?? "—"} />
                </>
              )}
            </div>
            <p className="text-sm text-slate-600">
              Approving will update the budget tracker — the drawn-to-date total will increase by {formatMoney(vpr.amountRequested)}.
            </p>

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => { setStepError(""); setStep(2); }}>← Back</Button>
              <Button className="bg-green-600 hover:bg-green-700" onClick={handleConfirmApprove} disabled={approve.isPending}>
                {approve.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Approving…</> : <><CheckCircle className="h-4 w-4 mr-2" />Confirm Approve</>}
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Split Phase: Items entry */}
        {splitMode && splitPhase === "items" && (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
              <p className="text-sm font-medium text-amber-800">
                Total to allocate: <strong>{formatMoney(totalAmount)}</strong>
              </p>
              <p className="text-xs text-amber-700 mt-1">Split this payment across 2 or more budget line items. Amounts must add up exactly.</p>
            </div>

            {/* Running total bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Allocated: {formatMoney(splitAllocated)}</span>
                <span className={Math.abs(splitRemaining) < 0.01 ? "text-green-700" : splitRemaining < 0 ? "text-red-600" : "text-slate-500"}>
                  {Math.abs(splitRemaining) < 0.01 ? "✓ Fully allocated" : splitRemaining > 0 ? `Remaining: ${formatMoney(splitRemaining)}` : `Over by: ${formatMoney(-splitRemaining)}`}
                </span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-2 rounded-full transition-all ${splitAllocated > totalAmount + 0.005 ? "bg-red-500" : Math.abs(splitRemaining) < 0.01 ? "bg-green-500" : "bg-primary"}`}
                  style={{ width: `${splitAllocPct}%` }}
                />
              </div>
            </div>

            {/* Split items list */}
            <div className="space-y-2">
              {splitItems.map((item, idx) => (
                <div key={item.id} className="border border-slate-200 rounded-xl p-3 space-y-2 bg-white">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 w-5 shrink-0">{idx + 1}.</span>
                    <Input
                      value={item.description}
                      onChange={(e) => {
                        const updated = [...splitItems];
                        updated[idx] = { ...updated[idx], description: e.target.value };
                        setSplitItems(updated);
                      }}
                      placeholder="Description (e.g. Labor, Materials)"
                      className="h-9 text-sm flex-1"
                    />
                    {splitItems.length > 2 && (
                      <button
                        onClick={() => setSplitItems(splitItems.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-red-500 transition-colors shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pl-7">
                    <span className="text-sm text-slate-500">$</span>
                    <Input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={item.amount}
                      onChange={(e) => {
                        const updated = [...splitItems];
                        updated[idx] = { ...updated[idx], amount: e.target.value };
                        setSplitItems(updated);
                      }}
                      placeholder="0.00"
                      className="h-9 text-sm w-36"
                    />
                  </div>
                </div>
              ))}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setSplitItems([...splitItems, { id: Date.now().toString(), description: "", amount: "" }])}
              className="w-full gap-1.5 border-dashed"
            >
              <Plus className="h-4 w-4" />
              Add another item
            </Button>

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => { setSplitMode(false); setStep(1); setStepError(""); }}>
                ← Cancel split
              </Button>
              <Button onClick={handleSplitContinue}>Assign items →</Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Split Phase: Assign per item */}
        {splitMode && splitPhase === "assign" && (
          <div className="space-y-4">
            {/* Item header */}
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    Item {splitAssignIdx + 1} of {splitItems.length}
                  </p>
                  <p className="text-base font-semibold text-slate-900 mt-0.5">
                    {splitItems[splitAssignIdx]?.description || "—"}
                  </p>
                </div>
                <span className="text-xl font-bold text-slate-900">
                  {formatMoney(splitItems[splitAssignIdx]?.amount || "0")}
                </span>
              </div>
              {/* Item progress dots */}
              <div className="flex gap-1 mt-2">
                {splitItems.map((_, i) => (
                  <div
                    key={i}
                    className={`h-1 flex-1 rounded-full ${
                      i < splitAssignIdx ? "bg-green-500" : i === splitAssignIdx ? "bg-primary" : "bg-slate-200"
                    }`}
                  />
                ))}
              </div>
            </div>

            {renderAssignmentPanel()}

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={handleSplitPrevItem}>← Back</Button>
              <Button onClick={handleSplitNextItem}>
                {splitAssignIdx < splitItems.length - 1 ? `Next item →` : "Review all →"}
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Split Phase: Confirm */}
        {splitMode && splitPhase === "confirm" && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 space-y-1">
              <DetailRow label="Vendor" value={vpr.vendorName} />
              <DetailRow label="Total" value={formatMoney(vpr.amountRequested)} />
              <DetailRow label="Split into" value={`${splitItems.length} budget entries`} />
            </div>

            {/* Summary table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-3 py-2 grid grid-cols-[1fr_auto_1fr] gap-2 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                <span>Item</span>
                <span className="text-right">Amount</span>
                <span>Line Item</span>
              </div>
              {splitItems.map((draft, i) => {
                const a = splitAssignments[i];
                const liLabel = a?.childId === "__new__"
                  ? `New: ${a.newLi.description || "—"}`
                  : a?.childId
                    ? `ID #${a.childId}`
                    : "—";
                return (
                  <div key={draft.id} className="px-3 py-2.5 grid grid-cols-[1fr_auto_1fr] gap-2 items-start border-t border-slate-100 text-sm">
                    <span className="text-slate-800 font-medium">{draft.description || `Item ${i + 1}`}</span>
                    <span className="font-semibold text-slate-900 text-right whitespace-nowrap">{formatMoney(draft.amount)}</span>
                    <span className="text-slate-500 text-xs">{liLabel}</span>
                  </div>
                );
              })}
            </div>

            <p className="text-sm text-slate-600">
              This will create {splitItems.length} draw request entries and update the budget tracker for each line item.
            </p>

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={handleBackFromSplitConfirm}>← Back</Button>
              <Button className="bg-green-600 hover:bg-green-700" onClick={handleConfirmSplitApprove} disabled={splitApprove.isPending}>
                {splitApprove.isPending
                  ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Approving…</>
                  : <><CheckCircle className="h-4 w-4 mr-2" />Confirm & Approve All</>
                }
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Reject Modal ──────────────────────────────────────────────────────────────

function RejectModal({
  vpr,
  onClose,
}: {
  vpr: VendorPaymentRequest;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const reject = useRejectVendorPaymentRequest();
  const { toast } = useToast();
  const [error, setError] = useState("");

  async function handleReject() {
    setError("");
    try {
      await reject.mutateAsync({ id: vpr.id, rejection_reason: reason || undefined });
      toast({ title: "Payment rejected" });
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Rejection failed");
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject Payment Request</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Rejecting <strong>{vpr.vendorName}</strong>'s request for{" "}
            <strong>{formatMoney(vpr.amountRequested)}</strong>.
          </p>
          <div>
            <Label className="text-sm font-medium">Reason (optional)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this request is being rejected…"
              className="mt-1 resize-none min-h-[80px]"
            />
          </div>
          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            variant="destructive"
            onClick={handleReject}
            disabled={reject.isPending}
          >
            {reject.isPending ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Rejecting…</>
            ) : (
              <><XCircle className="h-4 w-4 mr-2" />Confirm Reject</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Request Card ──────────────────────────────────────────────────────────────

function RequestCard({
  vpr,
  onApprove,
  onReject,
}: {
  vpr: VendorPaymentRequest;
  onApprove: () => void;
  onReject: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="overflow-hidden border border-slate-200 shadow-sm">
      <CardContent className="p-0">
        {/* Header row */}
        <button
          onClick={() => setExpanded((e) => !e)}
          className="w-full text-left px-4 py-4 flex items-start gap-4 hover:bg-slate-50 transition-colors"
        >
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="font-semibold text-slate-900">{vpr.vendorName}</span>
              {vpr.vendorCompany && (
                <span className="text-sm text-slate-500">· {vpr.vendorCompany}</span>
              )}
              <Badge className={`text-xs border ${STATUS_COLORS[vpr.status]}`}>
                {vpr.status}
              </Badge>
              {vpr.splitCount && vpr.splitCount > 1 && (
                <Badge className="text-xs border bg-purple-100 text-purple-800 border-purple-200 gap-1">
                  <Scissors className="h-3 w-3" />
                  Split ×{vpr.splitCount}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" />
                {vpr.jobAddress}
              </span>
              <span className="flex items-center gap-1">
                <DollarSign className="h-3.5 w-3.5" />
                {formatMoney(vpr.amountRequested)}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {formatDate(vpr.createdAt)}
              </span>
            </div>
          </div>
          {expanded ? (
            <ChevronUp className="h-5 w-5 text-slate-400 shrink-0 mt-0.5" />
          ) : (
            <ChevronDown className="h-5 w-5 text-slate-400 shrink-0 mt-0.5" />
          )}
        </button>

        {/* Expanded detail */}
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="border-t border-slate-100 px-4 py-4 space-y-3">
                <DetailRow label="Email" value={vpr.vendorEmail} />
                {vpr.vendorPhone && <DetailRow label="Phone" value={vpr.vendorPhone} />}
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">
                    Work Description
                  </p>
                  <p className="text-sm text-slate-800 whitespace-pre-wrap bg-slate-50 rounded-lg px-3 py-2">
                    {vpr.description}
                  </p>
                </div>
                {vpr.invoicePath && (
                  <DetailRow label="Invoice" value="Uploaded (stub — Google Drive pending)" />
                )}
                {vpr.rejectionReason && (
                  <DetailRow label="Rejection reason" value={vpr.rejectionReason} />
                )}

                {vpr.status === "pending" && (
                  <div className="flex gap-3 pt-2">
                    <Button
                      size="sm"
                      className="bg-green-600 hover:bg-green-700 flex-1"
                      onClick={onApprove}
                    >
                      <CheckCircle className="h-4 w-4 mr-2" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="flex-1"
                      onClick={onReject}
                    >
                      <XCircle className="h-4 w-4 mr-2" />
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}

// ─── Vendor List Tab ───────────────────────────────────────────────────────────

function VendorListTab() {
  const { data: vendors, isLoading } = useVendorList();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!vendors || vendors.length === 0) {
    return (
      <div className="text-center py-16 text-slate-500">
        <Users className="h-10 w-10 mx-auto mb-3 text-slate-300" />
        <p>No vendors yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {vendors.map((v: ContractorAccount) => (
        <Card key={v.id} className="border border-slate-200 shadow-sm">
          <CardContent className="px-4 py-4">
            <div className="flex justify-between items-start gap-4">
              <div>
                <p className="font-semibold text-slate-900">{v.name}</p>
                {v.companyName && <p className="text-sm text-slate-500">{v.companyName}</p>}
                <p className="text-sm text-slate-500">{v.email}</p>
                {v.phone && <p className="text-sm text-slate-400">{v.phone}</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm text-slate-500">{v.requestCount} request{v.requestCount !== 1 ? "s" : ""}</p>
                <p className="text-sm font-semibold text-green-700">
                  {formatMoney(v.totalApproved)} approved
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Added {formatDate(v.createdAt)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

const FILTER_TABS: { key: FilterStatus; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

export default function VendorPayments() {
  const [filter, setFilter] = useState<FilterStatus>("pending");
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [selectedVendorId, setSelectedVendorId] = useState<number | null>(null);
  const [approvingVpr, setApprovingVpr] = useState<VendorPaymentRequest | null>(null);
  const [rejectingVpr, setRejectingVpr] = useState<VendorPaymentRequest | null>(null);

  const { data: requests, isLoading } = useVendorPaymentRequests(filter);
  const { data: jobs } = usePublicJobs({ enabled: true });
  const { data: vendors } = useVendorList();

  const pendingCount = requests?.filter((r) => r.status === "pending").length ?? 0;

  // Filter requests by selected job and vendor
  const filteredRequests = requests?.filter((r) => {
    const jobMatch = selectedJobId === null || r.jobId === selectedJobId;
    const vendorMatch = selectedVendorId === null || r.submittedByUserId === selectedVendorId;
    return jobMatch && vendorMatch;
  }) ?? [];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
            Vendor Payments
          </h1>
          <p className="mt-2 text-slate-600">
            Review and approve one-time vendor payment requests.
          </p>
        </div>

        {/* Status filter tabs */}
        <div className="flex gap-1 mb-5 overflow-x-auto pb-1">
          {FILTER_TABS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                filter === key
                  ? "bg-primary text-primary-foreground"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Project and Contractor filters */}
        <div className="flex gap-3 mb-6 flex-wrap">
          <Select value={selectedJobId?.toString() ?? ""} onValueChange={(val) => setSelectedJobId(val ? parseInt(val) : null)}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Filter by project" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Projects</SelectItem>
              {jobs?.map((job) => (
                <SelectItem key={job.id} value={job.id.toString()}>
                  {job.address}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedVendorId?.toString() ?? ""} onValueChange={(val) => setSelectedVendorId(val ? parseInt(val) : null)}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Filter by contractor" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Contractors</SelectItem>
              {vendors?.map((vendor) => (
                <SelectItem key={vendor.id} value={vendor.id.toString()}>
                  {vendor.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : !filteredRequests || filteredRequests.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <FileText className="h-10 w-10 mx-auto mb-3 text-slate-300" />
            <p className="font-medium">
              {filter === "pending" ? "No pending requests" : `No ${filter} requests`}
              {(selectedJobId || selectedVendorId) && " matching filters"}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRequests.map((vpr) => (
              <RequestCard
                key={vpr.id}
                vpr={vpr}
                onApprove={() => setApprovingVpr(vpr)}
                onReject={() => setRejectingVpr(vpr)}
              />
            ))}
          </div>
        )}
      </main>

      {approvingVpr && (
        <ApproveModal vpr={approvingVpr} onClose={() => setApprovingVpr(null)} />
      )}
      {rejectingVpr && (
        <RejectModal vpr={rejectingVpr} onClose={() => setRejectingVpr(null)} />
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex gap-3">
      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide w-24 shrink-0 pt-0.5">
        {label}
      </span>
      <span className="text-sm text-slate-800 flex-1">{value ?? "—"}</span>
    </div>
  );
}
