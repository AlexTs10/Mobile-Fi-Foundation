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
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import {
  useVendorPaymentRequests,
  useApproveVendorPaymentRequest,
  useRejectVendorPaymentRequest,
  useVendorList,
  usePublicJobs,
  usePublicParentLineItems,
  usePublicChildLineItems,
  type VendorPaymentRequest,
  type OneTimeVendor,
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

function ApproveModal({
  vpr,
  onClose,
}: {
  vpr: VendorPaymentRequest;
  onClose: () => void;
}) {
  const [step, setStep] = useState<ApproveStep>(1);
  // selectedJobId is used when vpr.jobId is null — Judson picks the job in Step 1
  const [selectedJobId, setSelectedJobId] = useState<number | null>(vpr.jobId);
  const [parentId, setParentId] = useState<number | null>(null);
  const [childId, setChildId] = useState<string>("");
  const [newLi, setNewLi] = useState<NewLineItemForm>({
    trade: "",
    description: "",
    quantity: "",
    unit: "",
    pricePerUnit: "",
  });
  const [stepError, setStepError] = useState("");

  // Date verification — pre-fill from what the contractor entered
  const [pmStartDate, setPmStartDate] = useState(vpr.workStartDate ?? "");
  const [pmEndDate, setPmEndDate] = useState(vpr.workEndDate ?? "");

  // Only load jobs list when vpr has no jobId yet
  const needsJobSelection = vpr.jobId === null;
  const { data: jobs, isLoading: jobsLoading } = usePublicJobs({ enabled: needsJobSelection });

  const { data: parents, isLoading: parentsLoading } = usePublicParentLineItems(selectedJobId);
  const { data: children, isLoading: childrenLoading } = usePublicChildLineItems(parentId);

  const approve = useApproveVendorPaymentRequest();
  const { toast } = useToast();

  const isCreateNew = childId === "__new__";

  const selectedChild = children?.find((c) => String(c.id) === childId);
  const selectedParent = parents?.find((p) => p.id === parentId);
  const selectedJob = jobs?.find((j) => j.id === selectedJobId);

  function validateStep2(): boolean {
    if (needsJobSelection && !selectedJobId) {
      setStepError("Please match this request to a project");
      return false;
    }
    if (!parentId) {
      setStepError("Please select a trade group");
      return false;
    }
    if (!childId) {
      setStepError("Please select a line item");
      return false;
    }
    if (isCreateNew) {
      if (!newLi.trade.trim() || !newLi.description.trim() || !newLi.quantity || !newLi.unit.trim() || !newLi.pricePerUnit) {
        setStepError("Please fill out all new line item fields");
        return false;
      }
      const qty = parseFloat(newLi.quantity);
      const ppu = parseFloat(newLi.pricePerUnit);
      if (isNaN(qty) || qty <= 0 || isNaN(ppu) || ppu <= 0) {
        setStepError("Quantity and price per unit must be positive numbers");
        return false;
      }
    }
    setStepError("");
    return true;
  }

  async function handleConfirmApprove() {
    setStepError("");
    try {
      const jobIdPayload = needsJobSelection && selectedJobId ? { job_id: selectedJobId } : {};
      const datePayload = {
        pm_start_date: pmStartDate || null,
        pm_end_date: pmEndDate || null,
      };
      if (isCreateNew) {
        await approve.mutateAsync({
          id: vpr.id,
          ...jobIdPayload,
          ...datePayload,
          new_line_item: {
            parent_line_item_id: parentId ?? undefined,
            trade: newLi.trade.trim(),
            description: newLi.description.trim(),
            quantity: parseFloat(newLi.quantity),
            unit: newLi.unit.trim(),
            price_per_unit: parseFloat(newLi.pricePerUnit),
          },
        });
      } else {
        await approve.mutateAsync({
          id: vpr.id,
          ...jobIdPayload,
          ...datePayload,
          line_item_id: parseInt(childId),
        });
      }
      toast({ title: "Payment approved", description: "Budget updated successfully." });
      onClose();
    } catch (e: unknown) {
      setStepError(e instanceof Error ? e.message : "Approval failed");
    }
  }

  const newLiTotal =
    newLi.quantity && newLi.pricePerUnit
      ? parseFloat(newLi.quantity) * parseFloat(newLi.pricePerUnit)
      : null;

  // Resolved display address: contractor-typed address from the VPR, or the job address after selection
  const displayAddress = vpr.jobAddress ?? selectedJob?.address ?? null;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Approve Vendor Payment
            <span className="ml-3 text-sm font-normal text-slate-500">Step {step} of 3</span>
          </DialogTitle>
        </DialogHeader>

        {/* Progress dots */}
        <div className="flex gap-2 mb-2">
          {([1, 2, 3] as ApproveStep[]).map((s) => (
            <div
              key={s}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                step >= s ? "bg-primary" : "bg-slate-200"
              }`}
            />
          ))}
        </div>

        {/* Step 1 — Review */}
        {step === 1 && (
          <div className="space-y-4">
            <DetailRow label="Vendor" value={vpr.vendorName} />
            {vpr.vendorCompany && <DetailRow label="Company" value={vpr.vendorCompany} />}

            {/* Job address — orange "Unmatched" when job not yet linked */}
            {needsJobSelection ? (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Job</p>
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  <span className="text-xs font-semibold text-amber-700 mt-0.5 shrink-0">Unmatched</span>
                  <span className="text-sm text-amber-900">
                    Contractor entered: <em>{vpr.jobAddress ?? "—"}</em>
                  </span>
                </div>
              </div>
            ) : (
              <DetailRow label="Job" value={displayAddress} />
            )}

            <DetailRow label="Amount" value={formatMoney(vpr.amountRequested)} />
            <DetailRow label="Submitted" value={formatDate(vpr.createdAt)} />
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

            {/* Date verification */}
            {(vpr.workStartDate || vpr.workEndDate) && (
              <div className="border border-blue-200 bg-blue-50 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-blue-800 uppercase tracking-wide">Verify Work Dates</p>
                <p className="text-xs text-blue-700">
                  Contractor reported: {vpr.workStartDate ?? "—"} → {vpr.workEndDate ?? "—"}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-blue-900">Verified Start Date</Label>
                    <Input
                      type="date"
                      value={pmStartDate}
                      onChange={(e) => setPmStartDate(e.target.value)}
                      className="h-9 text-sm bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-blue-900">Verified End Date</Label>
                    <Input
                      type="date"
                      value={pmEndDate}
                      onChange={(e) => setPmEndDate(e.target.value)}
                      className="h-9 text-sm bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button onClick={() => { setStepError(""); setStep(2); }}>
                Assign to Budget →
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* Step 2 — Assign to budget */}
        {step === 2 && (
          <div className="space-y-4">
            {/* Job matching — shown when vpr has no jobId yet */}
            {needsJobSelection && (
              <div className="space-y-3 border border-amber-200 bg-amber-50 rounded-xl p-4">
                <div>
                  <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-1">
                    Contractor entered
                  </p>
                  <p className="text-sm text-amber-900 font-medium">{vpr.jobAddress ?? "—"}</p>
                </div>
                <div>
                  <Label className="text-sm font-medium text-slate-700">
                    Match to project <span className="text-red-500">*</span>
                  </Label>
                  <Select
                    value={selectedJobId ? String(selectedJobId) : ""}
                    onValueChange={(v) => {
                      setSelectedJobId(Number(v));
                      setParentId(null);
                      setChildId("");
                    }}
                  >
                    <SelectTrigger className="mt-1 h-11">
                      <SelectValue placeholder={jobsLoading ? "Loading jobs…" : "Select matching project"} />
                    </SelectTrigger>
                    <SelectContent>
                      {jobs?.map((j) => (
                        <SelectItem key={j.id} value={String(j.id)}>
                          {j.address}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* Confirmed job address when already matched */}
            {!needsJobSelection && (
              <p className="text-sm text-slate-600">
                Assign this {formatMoney(vpr.amountRequested)} payment to a budget line item on{" "}
                <strong>{displayAddress}</strong>.
              </p>
            )}

            {/* Trade group — only shown once a job is selected */}
            {selectedJobId && (
            <div>
              <Label className="text-sm font-medium">Trade group</Label>
              <Select
                value={parentId ? String(parentId) : ""}
                onValueChange={(v) => {
                  setParentId(Number(v));
                  setChildId("");
                }}
              >
                <SelectTrigger className="mt-1 h-11">
                  <SelectValue placeholder={parentsLoading ? "Loading…" : "Select trade group"} />
                </SelectTrigger>
                <SelectContent>
                  {parents?.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.trade}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            )}

            {/* Child dropdown */}
            {selectedJobId && parentId && (
              <div>
                <Label className="text-sm font-medium">Line item</Label>
                <Select
                  value={childId}
                  onValueChange={(v) => setChildId(v)}
                >
                  <SelectTrigger className="mt-1 h-11">
                    <SelectValue placeholder={childrenLoading ? "Loading…" : "Select line item"} />
                  </SelectTrigger>
                  <SelectContent>
                    {children?.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.description}
                      </SelectItem>
                    ))}
                    <SelectItem value="__new__">Other / Not listed — create new line item</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* New line item fields */}
            <AnimatePresence>
              {isCreateNew && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden space-y-3 border border-amber-200 bg-amber-50 rounded-xl p-4"
                >
                  <p className="text-xs font-semibold text-amber-800">
                    This will create a new post-SOW line item on this job
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <Label className="text-xs font-medium">Trade name</Label>
                      <Input
                        value={newLi.trade}
                        onChange={(e) => setNewLi({ ...newLi, trade: e.target.value })}
                        placeholder="e.g. Electrical"
                        className="mt-1 h-10 text-sm"
                      />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs font-medium">Description</Label>
                      <Input
                        value={newLi.description}
                        onChange={(e) => setNewLi({ ...newLi, description: e.target.value })}
                        placeholder="e.g. Panel upgrade"
                        className="mt-1 h-10 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs font-medium">Quantity</Label>
                      <Input
                        type="number"
                        min="0.01"
                        step="any"
                        value={newLi.quantity}
                        onChange={(e) => setNewLi({ ...newLi, quantity: e.target.value })}
                        placeholder="1"
                        className="mt-1 h-10 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs font-medium">Unit</Label>
                      <Input
                        value={newLi.unit}
                        onChange={(e) => setNewLi({ ...newLi, unit: e.target.value })}
                        placeholder="ls / ea / hr"
                        className="mt-1 h-10 text-sm"
                      />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs font-medium">Price per unit ($)</Label>
                      <Input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={newLi.pricePerUnit}
                        onChange={(e) => setNewLi({ ...newLi, pricePerUnit: e.target.value })}
                        placeholder="0.00"
                        className="mt-1 h-10 text-sm"
                      />
                    </div>
                    {newLiTotal !== null && !isNaN(newLiTotal) && (
                      <div className="col-span-2 text-sm font-semibold text-slate-700">
                        Total budgeted: {formatMoney(newLiTotal)}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {stepError && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {stepError}
              </p>
            )}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => { setStepError(""); setStep(1); }}>
                ← Back
              </Button>
              <Button
                onClick={() => {
                  if (validateStep2()) setStep(3);
                }}
              >
                Review →
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* Step 3 — Confirm */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 space-y-2">
              <DetailRow label="Vendor" value={vpr.vendorName} />
              <DetailRow label="Amount" value={formatMoney(vpr.amountRequested)} />
              {needsJobSelection && selectedJob && (
                <DetailRow label="Job matched to" value={selectedJob.address} />
              )}
              {isCreateNew ? (
                <>
                  <DetailRow label="Action" value="Create new post-SOW line item" />
                  <DetailRow label="Trade" value={newLi.trade} />
                  <DetailRow label="Description" value={newLi.description} />
                  <DetailRow
                    label="Total budget"
                    value={newLiTotal !== null && !isNaN(newLiTotal) ? formatMoney(newLiTotal) : "—"}
                  />
                </>
              ) : (
                <>
                  <DetailRow label="Trade group" value={selectedParent?.trade ?? "—"} />
                  <DetailRow label="Line item" value={selectedChild?.description ?? "—"} />
                </>
              )}
            </div>

            <p className="text-sm text-slate-600">
              Approving will update the budget tracker — the drawn-to-date total on this line item
              will increase by {formatMoney(vpr.amountRequested)}.
            </p>

            {stepError && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {stepError}
              </p>
            )}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => { setStepError(""); setStep(2); }}>
                ← Back
              </Button>
              <Button
                className="bg-green-600 hover:bg-green-700"
                onClick={handleConfirmApprove}
                disabled={approve.isPending}
              >
                {approve.isPending ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Approving…</>
                ) : (
                  <><CheckCircle className="h-4 w-4 mr-2" />Confirm Approve</>
                )}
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
      {vendors.map((v: OneTimeVendor) => (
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
  const [approvingVpr, setApprovingVpr] = useState<VendorPaymentRequest | null>(null);
  const [rejectingVpr, setRejectingVpr] = useState<VendorPaymentRequest | null>(null);

  const { data: requests, isLoading } = useVendorPaymentRequests(filter);

  const pendingCount = requests?.filter((r) => r.status === "pending").length ?? 0;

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

        {/* Filter tabs */}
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

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : !requests || requests.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <FileText className="h-10 w-10 mx-auto mb-3 text-slate-300" />
            <p className="font-medium">
              {filter === "pending" ? "No pending requests" : `No ${filter} requests`}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((vpr) => (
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

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide w-24 shrink-0 pt-0.5">
        {label}
      </span>
      <span className="text-sm text-slate-800 flex-1">{value}</span>
    </div>
  );
}
