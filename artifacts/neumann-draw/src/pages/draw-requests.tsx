import { useState, useEffect } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  useDrawRequests,
  useApproveDrawRequest,
  useRejectDrawRequest,
  usePaidDrawRequest,
  useOverrideDrawRequest,
  useEditApprovalDrawRequest,
  type DrawRequest,
  type DrawRequestLineItem,
} from "@/hooks/use-draw-requests";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, ChevronDown, ChevronUp, FileText, MapPin, CheckCircle, XCircle, DollarSign, RotateCcw, SlidersHorizontal, AlertCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
  approved: "bg-green-100 text-green-800 border-green-200",
  rejected: "bg-red-100 text-red-800 border-red-200",
  paid: "bg-blue-100 text-blue-800 border-blue-200",
};

const ALL_STATUSES = ["pending", "approved", "rejected", "paid"] as const;
type Status = typeof ALL_STATUSES[number];

const formatMoney = (n: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

type ModalType = "approve" | "reject" | "paid" | "override" | "edit-approval" | null;

// Per-line-item state in the edit-approval modal
interface LineItemApprovalState {
  approvalStatus: "approved" | "partial" | "denied";
  customAmount: string;
  reason: string;
}

interface ActionModalsProps {
  dr: DrawRequest;
  open: ModalType;
  onClose: () => void;
  isOwner: boolean;
}

function ActionModals({ dr, open, onClose, isOwner }: ActionModalsProps) {
  const { toast } = useToast();
  const approveMut = useApproveDrawRequest();
  const rejectMut = useRejectDrawRequest();
  const paidMut = usePaidDrawRequest();
  const overrideMut = useOverrideDrawRequest();
  const editApprovalMut = useEditApprovalDrawRequest();
  const [overrideStatus, setOverrideStatus] = useState<Status>(dr.status);
  const [rejectReason, setRejectReason] = useState("");

  // Build initial state for edit-approval: all line items start as fully approved
  const buildInitialApprovals = (lineItems: DrawRequestLineItem[]): Record<number, LineItemApprovalState> => {
    return Object.fromEntries(
      lineItems.map((li) => [
        li.lineItemId,
        {
          approvalStatus: "approved" as const,
          customAmount: Number(li.dollarAmount).toFixed(2),
          reason: "",
        },
      ])
    );
  };

  const [approvals, setApprovals] = useState<Record<number, LineItemApprovalState>>(() =>
    buildInitialApprovals(dr.lineItems)
  );

  // Reset approvals when the modal opens
  useEffect(() => {
    if (open === "edit-approval") {
      setApprovals(buildInitialApprovals(dr.lineItems));
    }
  }, [open]);

  const updateApproval = (lineItemId: number, patch: Partial<LineItemApprovalState>) => {
    setApprovals((prev) => ({ ...prev, [lineItemId]: { ...prev[lineItemId], ...patch } }));
  };

  const editApprovalTotal = dr.lineItems.reduce((sum, li) => {
    const state = approvals[li.lineItemId];
    if (!state || state.approvalStatus === "denied") return sum;
    if (state.approvalStatus === "partial") return sum + (parseFloat(state.customAmount) || 0);
    return sum + Number(li.dollarAmount);
  }, 0);

  const hasValidationError = dr.lineItems.some((li) => {
    const state = approvals[li.lineItemId];
    if (!state) return false;
    if ((state.approvalStatus === "partial" || state.approvalStatus === "denied") && !state.reason.trim()) return true;
    if (state.approvalStatus === "partial" && (parseFloat(state.customAmount) || 0) <= 0) return true;
    return false;
  });

  const loading = approveMut.isPending || rejectMut.isPending || paidMut.isPending || overrideMut.isPending || editApprovalMut.isPending;

  const handleApprove = async () => {
    await approveMut.mutateAsync(dr.id);
    toast({ title: "Draw request approved", description: `${formatMoney(dr.totalAmount)} approved for ${dr.contractorName}.` });
    onClose();
  };

  const handleReject = async () => {
    await rejectMut.mutateAsync({ id: dr.id, reason: rejectReason.trim() || undefined });
    toast({ title: "Draw request rejected", description: "The request has been rejected." });
    setRejectReason("");
    onClose();
  };

  const handlePaid = async () => {
    await paidMut.mutateAsync(dr.id);
    toast({ title: "Marked as paid", description: `${formatMoney(dr.totalAmount)} marked as paid.` });
    onClose();
  };

  const handleOverride = async () => {
    await overrideMut.mutateAsync({ id: dr.id, status: overrideStatus });
    toast({ title: "Status overridden", description: `Status set to ${overrideStatus}.` });
    onClose();
  };

  const handleEditApproval = async () => {
    const lineItems = dr.lineItems.map((li) => {
      const state = approvals[li.lineItemId];
      const approvedAmount =
        state.approvalStatus === "denied"
          ? 0
          : state.approvalStatus === "partial"
          ? parseFloat(state.customAmount) || 0
          : Number(li.dollarAmount);
      return {
        lineItemId: li.lineItemId,
        approvalStatus: state.approvalStatus,
        approvedAmount,
        approvalReason: state.reason.trim() || undefined,
      };
    });

    await editApprovalMut.mutateAsync({ id: dr.id, lineItems });
    const approvedTotal = lineItems.reduce((s, li) => s + li.approvedAmount, 0);
    toast({
      title: "Approval saved",
      description: `${formatMoney(approvedTotal)} approved for ${dr.contractorName}.`,
    });
    onClose();
  };

  return (
    <>
      {/* Approve */}
      <Dialog open={open === "approve"} onOpenChange={(v) => { if (!v) onClose(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Draw Request</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm text-slate-600">
            <p><span className="font-semibold text-slate-800">Job:</span> {dr.jobAddress}</p>
            <p><span className="font-semibold text-slate-800">Contractor:</span> {dr.contractorName}{dr.contractorCompany ? ` · ${dr.contractorCompany}` : ""}</p>
            <p><span className="font-semibold text-slate-800">Amount:</span> {formatMoney(dr.totalAmount)}</p>
            <p><span className="font-semibold text-slate-800">Work completed:</span> {dr.workCompletedDescription}</p>
            {dr.firstPaymentAchAttached && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-blue-700 text-xs">
                This draw includes ACH payment details for the contractor's first payment.
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleApprove} disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle className="w-4 h-4 mr-2" />}
              Confirm Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject */}
      <Dialog open={open === "reject"} onOpenChange={(v) => { if (!v) { setRejectReason(""); onClose(); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Draw Request</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm text-slate-600">
            <p><span className="font-semibold text-slate-800">Job:</span> {dr.jobAddress}</p>
            <p><span className="font-semibold text-slate-800">Contractor:</span> {dr.contractorName}</p>
            <p><span className="font-semibold text-slate-800">Amount:</span> {formatMoney(dr.totalAmount)}</p>
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                Reason <span className="text-slate-400 font-normal normal-case">(optional)</span>
              </label>
              <Textarea
                placeholder="Briefly explain why this request is being rejected…"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
                className="text-sm"
              />
            </div>
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs">
              Rejecting will not affect drawn totals. The contractor can submit a new request.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejectReason(""); onClose(); }} disabled={loading}>Cancel</Button>
            <Button variant="destructive" onClick={handleReject} disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <XCircle className="w-4 h-4 mr-2" />}
              Confirm Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark as Paid */}
      {isOwner && (
        <Dialog open={open === "paid"} onOpenChange={(v) => { if (!v) onClose(); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Mark as Paid</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2 text-sm text-slate-600">
              <p><span className="font-semibold text-slate-800">Contractor:</span> {dr.contractorName}{dr.contractorCompany ? ` · ${dr.contractorCompany}` : ""}</p>
              <p><span className="font-semibold text-slate-800">Amount:</span> {formatMoney(dr.totalAmount)}</p>
              <p><span className="font-semibold text-slate-800">Job:</span> {dr.jobAddress}</p>
              {dr.firstPaymentAchAttached && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 text-xs">
                  This was the contractor's first payment. Their ACH setup requirement will be cleared.
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
              <Button className="bg-blue-600 hover:bg-blue-700 text-white" onClick={handlePaid} disabled={loading}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <DollarSign className="w-4 h-4 mr-2" />}
                Mark as Paid
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Override */}
      {isOwner && (
        <Dialog open={open === "override"} onOpenChange={(v) => { if (!v) onClose(); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Override Status</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2 text-sm text-slate-600">
              <p><span className="font-semibold text-slate-800">Current status:</span>{" "}
                <span className="capitalize">{dr.status}</span>
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                  New Status
                </label>
                <Select value={overrideStatus} onValueChange={(v) => setOverrideStatus(v as Status)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ALL_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-xs">
                Overrides bypass normal workflow rules. Budget totals update automatically.
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
              <Button onClick={handleOverride} disabled={loading || overrideStatus === dr.status}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <RotateCcw className="w-4 h-4 mr-2" />}
                Override to {overrideStatus}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Edit Approval — per-line-item partial/deny */}
      <Dialog open={open === "edit-approval"} onOpenChange={(v) => { if (!v) onClose(); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-primary" />
              Edit Approval Amounts
            </DialogTitle>
            <DialogDescription>
              Set the approved amount for each line item. Partial approvals and denials require a reason.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1 py-2 text-sm text-slate-600">
            <p><span className="font-semibold text-slate-800">Job:</span> {dr.jobAddress}</p>
            <p><span className="font-semibold text-slate-800">Contractor:</span> {dr.contractorName}{dr.contractorCompany ? ` · ${dr.contractorCompany}` : ""}</p>
            <p><span className="font-semibold text-slate-800">Requested total:</span> {formatMoney(dr.totalAmount)}</p>
          </div>

          <div className="space-y-4 py-2">
            {dr.lineItems.map((li) => {
              const state = approvals[li.lineItemId];
              if (!state) return null;
              const requestedAmount = Number(li.dollarAmount);

              return (
                <div key={li.lineItemId} className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 text-sm">{li.trade}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{li.description}</div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-xs text-slate-400">Requested</div>
                      <div className="font-bold text-slate-900">{formatMoney(requestedAmount)}</div>
                    </div>
                  </div>

                  {/* Approval mode toggle */}
                  <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs font-medium">
                    {(["approved", "partial", "denied"] as const).map((mode) => {
                      const labels = { approved: "Full Approve", partial: "Partial", denied: "Deny" };
                      const activeColors = {
                        approved: "bg-emerald-600 text-white border-emerald-600",
                        partial: "bg-amber-500 text-white border-amber-500",
                        denied: "bg-red-600 text-white border-red-600",
                      };
                      const isActive = state.approvalStatus === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          className={`flex-1 py-2 transition-colors border-r last:border-r-0 border-slate-200 ${isActive ? activeColors[mode] : "bg-white text-slate-600 hover:bg-slate-50"}`}
                          onClick={() => {
                            const patch: Partial<LineItemApprovalState> = { approvalStatus: mode };
                            if (mode === "denied") patch.customAmount = "0";
                            if (mode === "approved") patch.customAmount = requestedAmount.toFixed(2);
                            updateApproval(li.lineItemId, patch);
                          }}
                        >
                          {labels[mode]}
                        </button>
                      );
                    })}
                  </div>

                  {/* Partial amount input */}
                  {state.approvalStatus === "partial" && (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Approved Amount <span className="text-destructive">*</span>
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={requestedAmount}
                          className="pl-7"
                          placeholder={requestedAmount.toFixed(2)}
                          value={state.customAmount}
                          onChange={(e) => updateApproval(li.lineItemId, { customAmount: e.target.value })}
                        />
                      </div>
                    </div>
                  )}

                  {/* Reason (required for partial/denied) */}
                  {(state.approvalStatus === "partial" || state.approvalStatus === "denied") && (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Reason <span className="text-destructive">*</span>
                      </label>
                      <Textarea
                        rows={2}
                        className="text-sm resize-none"
                        placeholder={
                          state.approvalStatus === "denied"
                            ? "Explain why this item is being denied…"
                            : "Explain why only a partial amount is being approved…"
                        }
                        value={state.reason}
                        onChange={(e) => updateApproval(li.lineItemId, { reason: e.target.value })}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Running total */}
          <div className="border-t border-slate-200 pt-4 mt-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-700">Total to Approve</div>
                <div className="text-xs text-slate-400">
                  {formatMoney(Number(dr.totalAmount))} requested
                </div>
              </div>
              <div className={`text-2xl font-display font-bold ${editApprovalTotal < Number(dr.totalAmount) ? "text-amber-600" : "text-emerald-600"}`}>
                {formatMoney(editApprovalTotal)}
              </div>
            </div>
            {hasValidationError && (
              <div className="mt-3 flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                Partial and denied items require a reason and a valid amount.
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
            <Button
              onClick={handleEditApproval}
              disabled={loading || hasValidationError}
              className="bg-primary hover:bg-primary/90"
            >
              {loading
                ? <Loader2 className="w-4 h-4 animate-spin mr-2" />
                : <CheckCircle className="w-4 h-4 mr-2" />
              }
              Save & Approve {formatMoney(editApprovalTotal)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DrawRequestCard({ dr, isManager, isOwner }: { dr: DrawRequest; isManager: boolean; isOwner: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [modal, setModal] = useState<ModalType>(null);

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
                  className={`${STATUS_COLORS[dr.status] ?? "bg-slate-100 text-slate-700"} font-medium border capitalize text-xs`}
                >
                  {dr.status}
                </Badge>
                <span className="text-xs text-slate-400">{formatDate(dr.createdAt)}</span>
              </div>
              <div className="flex items-start gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                <span className="font-semibold text-slate-900 text-sm leading-snug">{dr.jobAddress}</span>
              </div>
              {dr.contractorName && (
                <p className="text-xs text-slate-500 mt-0.5 ml-5">
                  {dr.contractorName}{dr.contractorCompany ? ` · ${dr.contractorCompany}` : ""}
                </p>
              )}
            </div>

            <div className="text-right flex-shrink-0 flex flex-col items-end gap-1">
              <span className="text-lg font-display font-bold text-slate-900">{formatMoney(dr.totalAmount)}</span>
              <span className="text-xs text-slate-400 flex items-center gap-1">
                <FileText className="w-3 h-3" />
                {dr.lineItems.length} item{dr.lineItems.length !== 1 ? "s" : ""}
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
                <div className="border-t border-slate-100 mx-5 mb-2" />

                <div className="px-5 pb-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Work Completed</div>
                  <p className="text-sm text-slate-600 leading-relaxed">{dr.workCompletedDescription}</p>
                </div>

                <div className="px-5 pb-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Line Items</div>
                  <div className="rounded-lg border border-slate-100 overflow-hidden">
                    {dr.lineItems.map((li, i) => {
                      const hasApproval = li.approvalStatus && li.approvalStatus !== "pending";
                      const approvalBadgeColors: Record<string, string> = {
                        approved: "bg-emerald-100 text-emerald-700 border-emerald-200",
                        partial: "bg-amber-100 text-amber-700 border-amber-200",
                        denied: "bg-red-100 text-red-700 border-red-200",
                      };
                      return (
                        <div
                          key={li.lineItemId}
                          className={`px-4 py-2.5 text-sm ${i > 0 ? "border-t border-slate-100" : ""}`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <span className="font-medium text-slate-800">{li.trade}</span>
                              <span className="text-slate-400 ml-2 text-xs">{li.description}</span>
                              {hasApproval && li.approvalReason && (
                                <div className="text-xs text-slate-400 mt-0.5 italic truncate max-w-xs">
                                  {li.approvalReason}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 ml-4 flex-shrink-0">
                              {hasApproval && (
                                <span className={`text-xs font-medium border px-1.5 py-0.5 rounded-full capitalize ${approvalBadgeColors[li.approvalStatus]}`}>
                                  {li.approvalStatus}
                                </span>
                              )}
                              <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                                {li.percentRequested}%
                              </span>
                              <div className="text-right">
                                <div className="font-semibold text-slate-900">{formatMoney(li.dollarAmount)}</div>
                                {hasApproval && li.approvedAmount !== null && li.approvalStatus !== "approved" && (
                                  <div className={`text-xs font-medium ${li.approvalStatus === "denied" ? "text-red-600" : "text-amber-600"}`}>
                                    {li.approvalStatus === "denied" ? "Denied" : `Approved: ${formatMoney(li.approvedAmount)}`}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Manager action buttons */}
                {isManager && (
                  <div className="px-5 pb-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4 mx-0">
                    {dr.status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={(e) => { e.stopPropagation(); setModal("approve"); }}
                        >
                          <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                          Approve All
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-amber-300 text-amber-700 hover:bg-amber-50"
                          onClick={(e) => { e.stopPropagation(); setModal("edit-approval"); }}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 mr-1.5" />
                          Edit Approval
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={(e) => { e.stopPropagation(); setModal("reject"); }}
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1.5" />
                          Reject
                        </Button>
                      </>
                    )}
                    {dr.status === "approved" && isOwner && (
                      <Button
                        size="sm"
                        className="bg-blue-600 hover:bg-blue-700 text-white"
                        onClick={(e) => { e.stopPropagation(); setModal("paid"); }}
                      >
                        <DollarSign className="w-3.5 h-3.5 mr-1.5" />
                        Mark as Paid
                      </Button>
                    )}
                    {isOwner && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => { e.stopPropagation(); setModal("override"); }}
                      >
                        <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                        Override
                      </Button>
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {modal && (
        <ActionModals
          dr={dr}
          open={modal}
          onClose={() => setModal(null)}
          isOwner={isOwner}
        />
      )}
    </>
  );
}

type FilterTab = "all" | Status;

const TABS: { label: string; value: FilterTab }[] = [
  { label: "All", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
  { label: "Paid", value: "paid" },
];

export default function DrawRequestsPage() {
  const { user } = useAuth();
  const { data: requests, isLoading, error } = useDrawRequests();
  const [filter, setFilter] = useState<FilterTab>("pending");

  const isContractor = user?.role === "contractor";
  const isManager = !isContractor;
  const isOwner = user?.role === "owner";

  const filtered = isManager && requests
    ? filter === "all" ? requests : requests.filter((r) => r.status === filter)
    : requests;

  const pendingCount = requests?.filter((r) => r.status === "pending").length ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-6">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
            {isContractor ? "My Requests" : "Draw Requests"}
          </h1>
          <p className="mt-2 text-slate-600">
            {isContractor
              ? "All your submitted draw requests and their current status."
              : "Manage and approve draw requests from contractors."}
          </p>
        </div>

        {/* Filter tabs (manager only) */}
        {isManager && (
          <div className="flex gap-1 mb-6 p-1 bg-slate-100 rounded-xl w-fit overflow-x-auto">
            {TABS.map((tab) => (
              <button
                key={tab.value}
                onClick={() => setFilter(tab.value)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  filter === tab.value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {tab.label}
                {tab.value === "pending" && pendingCount > 0 && (
                  <span className="bg-yellow-500 text-white text-xs px-1.5 py-0.5 rounded-full min-w-[20px] text-center leading-none">
                    {pendingCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
            <p>Loading requests…</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
            Failed to load draw requests. Please try again.
          </div>
        ) : filtered?.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <FileText className="w-12 h-12 text-slate-300 mb-4" />
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              {filter === "all" || isContractor ? "No requests yet" : `No ${filter} requests`}
            </h3>
            <p className="text-slate-500 max-w-sm">
              {isContractor
                ? 'Open a job and tap "Submit Draw Request" to request payment for completed work.'
                : filter === "pending"
                ? "All draw requests have been reviewed."
                : "No requests match this filter."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered?.map((dr, i) => (
              <motion.div
                key={dr.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.05 }}
              >
                <DrawRequestCard dr={dr} isManager={isManager} isOwner={isOwner} />
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
