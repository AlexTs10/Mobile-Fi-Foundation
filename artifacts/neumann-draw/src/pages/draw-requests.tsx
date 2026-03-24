import { useState, useEffect } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  useMissingLineItemRequests,
  useApproveMissingLineItemRequest,
  useMarkMissingLineItemRequestPaid,
  useRejectMissingLineItemRequest,
  type MissingLineItemRequest,
} from "@/hooks/use-missing-line-item-requests";
import { usePublicParentLineItems } from "@/hooks/use-vendor-payments";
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
import { Loader2, ChevronDown, ChevronUp, FileText, MapPin, CheckCircle, XCircle, DollarSign, RotateCcw, SlidersHorizontal, AlertCircle, AlertTriangle } from "lucide-react";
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
            <div className="flex items-center gap-2">
              <span><span className="font-semibold text-slate-800">Contractor:</span> {dr.contractorName}{dr.contractorCompany ? ` · ${dr.contractorCompany}` : ""}</span>
              <Badge className={dr.contractorW9OnFile ? "bg-green-100 text-green-800 border border-green-300" : "bg-red-100 text-red-800 border border-red-300"}>
                {dr.contractorW9OnFile ? "✓ W9 on file" : "⚠ No W9"}
              </Badge>
            </div>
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
                <div className="mt-0.5 ml-5 flex items-center gap-2">
                  <p className="text-xs text-slate-500">
                    {dr.contractorName}{dr.contractorCompany ? ` · ${dr.contractorCompany}` : ""}
                  </p>
                  <Badge className={dr.contractorW9OnFile ? "bg-green-100 text-green-800 border border-green-300 text-xs" : "bg-red-100 text-red-800 border border-red-300 text-xs"}>
                    {dr.contractorW9OnFile ? "✓ W9" : "⚠ No W9"}
                  </Badge>
                </div>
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

// ─── Missing Item Card ────────────────────────────────────────────────────────
function MissingItemCard({ req, isManager, isOwner }: { req: MissingLineItemRequest; isManager: boolean; isOwner: boolean }) {
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [paidOpen, setPaidOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  // Approve state
  const [pmAdjustedAmount, setPmAdjustedAmount] = useState(req.quotedAmount);
  const [unit, setUnit] = useState("lot");
  const [quantity, setQuantity] = useState("1");
  const [pricePerUnit, setPricePerUnit] = useState(req.quotedAmount);
  const [rejectReason, setRejectReason] = useState("");

  // Parent trade group selection
  const [selectedParentId, setSelectedParentId] = useState<string>(""); // "new" | "<id>"
  const [newParentTrade, setNewParentTrade] = useState("");
  const { data: parentItems, isLoading: parentsLoading } = usePublicParentLineItems(
    approveOpen ? req.jobId : null
  );

  const approveMut = useApproveMissingLineItemRequest();
  const paidMut = useMarkMissingLineItemRequestPaid();
  const rejectMut = useRejectMissingLineItemRequest();

  const qty = parseFloat(quantity) || 0;
  const ppu = parseFloat(pricePerUnit) || 0;
  const lineTotal = (qty * ppu).toFixed(2);
  const adjustedNum = parseFloat(pmAdjustedAmount) || 0;
  const adjustedDiff = adjustedNum - parseFloat(req.quotedAmount);

  const parentChosen = selectedParentId === "new" ? newParentTrade.trim().length > 0 : selectedParentId !== "";
  const canApprove = unit.trim() && qty > 0 && ppu > 0 && parentChosen;

  const handleApprove = async () => {
    try {
      const parentPayload =
        selectedParentId === "new"
          ? { newParentTrade: newParentTrade.trim() }
          : { parentLineItemId: parseInt(selectedParentId) };

      await approveMut.mutateAsync({
        id: req.id,
        pmAdjustedAmount: adjustedNum !== parseFloat(req.quotedAmount) ? adjustedNum : undefined,
        unit: unit.trim(),
        quantity: qty,
        pricePerUnit: ppu,
        ...parentPayload,
      });
      toast({ title: "Request approved", description: "Line item added to the job." });
      setApproveOpen(false);
    } catch (err) {
      toast({ title: "Failed", description: err instanceof Error ? err.message : "An error occurred", variant: "destructive" });
    }
  };

  const handleReject = async () => {
    try {
      await rejectMut.mutateAsync({ id: req.id, reason: rejectReason.trim() || undefined });
      toast({ title: "Request rejected" });
      setRejectOpen(false);
      setRejectReason("");
    } catch (err) {
      toast({ title: "Failed", description: err instanceof Error ? err.message : "An error occurred", variant: "destructive" });
    }
  };

  const handlePaid = async () => {
    try {
      await paidMut.mutateAsync(req.id);
      toast({ title: "Marked as paid" });
      setPaidOpen(false);
    } catch (err) {
      toast({ title: "Failed", description: err instanceof Error ? err.message : "An error occurred", variant: "destructive" });
    }
  };

  const statusColors: Record<string, string> = {
    pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
    approved: "bg-green-100 text-green-800 border-green-200",
    rejected: "bg-red-100 text-red-800 border-red-200",
  };

  return (
    <>
      <Card className="border-amber-300 bg-amber-50/30 shadow-sm hover:shadow-md transition-shadow">
        <CardContent className="p-0">
          <button
            className="w-full text-left p-5 flex items-start justify-between gap-4"
            onClick={() => setExpanded((v) => !v)}
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full font-semibold">
                  <AlertTriangle className="w-3 h-3" /> Missing from Original Budget
                </span>
                <Badge variant="outline" className={`${statusColors[req.status] ?? ""} font-medium border capitalize text-xs`}>
                  {req.status}
                </Badge>
                <span className="text-xs text-slate-400">{formatDate(req.createdAt)}</span>
              </div>
              <div className="flex items-start gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                <span className="font-semibold text-slate-900 text-sm leading-snug">{req.jobAddress}</span>
              </div>
              {req.contractorName && (
                <p className="text-xs text-slate-500 mt-0.5 ml-5">{req.contractorName}</p>
              )}
            </div>
            <div className="text-right flex-shrink-0 flex flex-col items-end gap-1">
              <span className="text-lg font-display font-bold text-slate-900">{formatMoney(req.quotedAmount)}</span>
              <span className="text-xs text-amber-600 font-medium">Quoted</span>
              {expanded ? <ChevronUp className="w-4 h-4 text-slate-400 mt-1" /> : <ChevronDown className="w-4 h-4 text-slate-400 mt-1" />}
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
                <div className="border-t border-amber-200 mx-5 mb-2" />

                <div className="px-5 pb-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Line Item Details</div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/50 overflow-hidden text-sm">
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-amber-100">
                      <div>
                        <span className="font-medium text-slate-800">{req.trade}</span>
                        <span className="text-slate-400 ml-2 text-xs">{req.description}</span>
                      </div>
                      <span className="font-semibold text-slate-900 ml-4">{formatMoney(req.quotedAmount)}</span>
                    </div>
                    {req.pmAdjustedAmount && (
                      <div className="flex items-center justify-between px-4 py-2 text-xs text-slate-500">
                        <span>PM-adjusted amount</span>
                        <span className="font-semibold text-slate-700">{formatMoney(req.pmAdjustedAmount)}</span>
                      </div>
                    )}
                    {req.reason && (
                      <div className="px-4 py-2 text-xs text-slate-500 border-t border-amber-100 italic">
                        {req.reason}
                      </div>
                    )}
                  </div>
                </div>

                {isManager && req.status === "pending" && (
                  <div className="px-5 pb-5 flex flex-wrap gap-2 border-t border-amber-100 pt-4">
                    <Button
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={(e) => { e.stopPropagation(); setApproveOpen(true); }}
                    >
                      <CheckCircle className="w-3.5 h-3.5 mr-1.5" /> Approve & Add Line Item
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={(e) => { e.stopPropagation(); setRejectOpen(true); }}
                    >
                      <XCircle className="w-3.5 h-3.5 mr-1.5" /> Reject
                    </Button>
                  </div>
                )}
                {isOwner && req.status === "approved" && (
                  <div className="px-5 pb-5 flex flex-wrap gap-2 border-t border-amber-100 pt-4">
                    <Button
                      size="sm"
                      className="bg-blue-600 hover:bg-blue-700 text-white"
                      onClick={(e) => { e.stopPropagation(); setPaidOpen(true); }}
                    >
                      <DollarSign className="w-3.5 h-3.5 mr-1.5" /> Mark as Paid
                    </Button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Approve Modal */}
      {approveOpen && (
        <Dialog open onOpenChange={() => setApproveOpen(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Approve Missing Line Item</DialogTitle>
              <DialogDescription>The approved item will be added as a child of an existing trade group.</DialogDescription>
            </DialogHeader>
            <div className="py-2 space-y-4">
              {/* Request summary */}
              <div className="bg-slate-50 rounded-lg p-4 text-sm space-y-2 border border-slate-100">
                <div className="flex justify-between"><span className="text-slate-500">Job</span><span className="font-medium text-right max-w-[60%]">{req.jobAddress}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Contractor</span><span className="font-medium">{req.contractorName}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Trade</span><span className="font-medium">{req.trade}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Quoted</span><span className="font-bold text-primary">{formatMoney(req.quotedAmount)}</span></div>
              </div>

              {/* Step 1 — Parent trade group */}
              <div className="border-t pt-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Step 1 — Assign to Trade Group</p>
                <div className="space-y-1.5">
                  <Label>Existing trade group <span className="text-destructive">*</span></Label>
                  {parentsLoading ? (
                    <div className="flex items-center gap-2 text-sm text-slate-500 h-10"><Loader2 className="w-4 h-4 animate-spin" /> Loading trade groups…</div>
                  ) : (
                    <Select value={selectedParentId} onValueChange={setSelectedParentId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a trade group…" />
                      </SelectTrigger>
                      <SelectContent>
                        {(parentItems ?? []).map((p) => (
                          <SelectItem key={p.id} value={String(p.id)}>{p.trade}</SelectItem>
                        ))}
                        <SelectItem value="new">+ Create new trade group</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
                {selectedParentId === "new" && (
                  <div className="space-y-1.5">
                    <Label>New trade group name <span className="text-destructive">*</span></Label>
                    <Input
                      placeholder="e.g. Electrical, Plumbing…"
                      value={newParentTrade}
                      onChange={(e) => setNewParentTrade(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {/* Step 2 — PM amount + pricing */}
              <div className="border-t pt-4 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Step 2 — Line Item Details</p>
                <div className="space-y-2">
                  <Label>PM-Adjusted Amount <span className="text-slate-400 font-normal">(optional)</span></Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                    <Input type="number" step="0.01" min="0.01" value={pmAdjustedAmount} onChange={(e) => setPmAdjustedAmount(e.target.value)} className="pl-7" />
                  </div>
                  {adjustedDiff !== 0 && (
                    <p className={`text-xs ${adjustedDiff > 0 ? "text-green-600" : "text-red-600"}`}>
                      {adjustedDiff > 0 ? "+" : ""}{formatMoney(adjustedDiff)} from contractor's quote
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-500 mb-2">Pricing breakdown</p>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1.5"><Label className="text-xs">Qty</Label><Input type="number" step="any" min="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label className="text-xs">Unit</Label><Input placeholder="lot, sqft…" value={unit} onChange={(e) => setUnit(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label className="text-xs">Price/Unit</Label><Input type="number" step="0.01" min="0.01" value={pricePerUnit} onChange={(e) => setPricePerUnit(e.target.value)} /></div>
                  </div>
                  <p className="text-xs text-slate-500 mt-2">Line total: <strong>{formatMoney(lineTotal)}</strong></p>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setApproveOpen(false)} disabled={approveMut.isPending}>Cancel</Button>
              <Button className="bg-green-600 hover:bg-green-700 text-white" onClick={handleApprove} disabled={!canApprove || approveMut.isPending}>
                {approveMut.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Approving…</> : <><CheckCircle className="w-4 h-4 mr-2" /> Approve & Create Line Item</>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Reject Modal */}
      {rejectOpen && (
        <Dialog open onOpenChange={() => { setRejectOpen(false); setRejectReason(""); }}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Reject Request</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2 text-sm text-slate-600">
              <p><span className="font-semibold text-slate-800">Trade:</span> {req.trade}</p>
              <p><span className="font-semibold text-slate-800">Amount:</span> {formatMoney(req.quotedAmount)}</p>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Reason <span className="text-slate-400 font-normal normal-case">(optional)</span></label>
                <Textarea placeholder="Briefly explain why this is being rejected…" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} rows={3} className="text-sm" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setRejectOpen(false); setRejectReason(""); }} disabled={rejectMut.isPending}>Cancel</Button>
              <Button variant="destructive" onClick={handleReject} disabled={rejectMut.isPending}>
                {rejectMut.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <XCircle className="w-4 h-4 mr-2" />}
                Confirm Reject
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {paidOpen && (
        <Dialog open onOpenChange={() => setPaidOpen(false)}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Mark as Paid</DialogTitle>
              <DialogDescription>This approved missing line item will be marked paid.</DialogDescription>
            </DialogHeader>
            <div className="py-2 text-sm text-slate-600 space-y-2">
              <p><span className="font-semibold text-slate-800">Trade:</span> {req.trade}</p>
              <p><span className="font-semibold text-slate-800">Amount:</span> {formatMoney(req.pmAdjustedAmount ?? req.quotedAmount)}</p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPaidOpen(false)} disabled={paidMut.isPending}>Cancel</Button>
              <Button className="bg-blue-600 hover:bg-blue-700 text-white" onClick={handlePaid} disabled={paidMut.isPending}>
                {paidMut.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <DollarSign className="w-4 h-4 mr-2" />}
                Mark as Paid
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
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
  const { data: requests, isLoading: drawsLoading } = useDrawRequests();
  const { data: missingItems, isLoading: missingLoading } = useMissingLineItemRequests();
  const [filter, setFilter] = useState<FilterTab>("pending");

  const isContractor = user?.role === "contractor";
  const isManager = !isContractor;
  const isOwner = user?.role === "owner";

  // Build a unified sorted list of both draw requests and missing line item requests.
  // Tag each item with its type so we can render the correct card.
  type UnifiedItem =
    | { kind: "draw"; item: DrawRequest; date: string }
    | { kind: "missing"; item: MissingLineItemRequest; date: string };

  const allItems: UnifiedItem[] = [
    ...(requests ?? []).map((r): UnifiedItem => ({ kind: "draw", item: r, date: r.createdAt })),
    ...(missingItems ?? []).map((r): UnifiedItem => ({ kind: "missing", item: r, date: r.createdAt })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Filter: "paid" tab only shows draw requests (missing items can't be "paid")
  const filtered = isManager
    ? allItems.filter(({ kind, item }) => {
        if (filter === "all") return true;
        if (filter === "paid") return kind === "draw" && item.status === "paid";
        return item.status === filter;
      })
    : allItems; // contractors see their own (API already scopes by user)

  const pendingCount =
    (requests?.filter((r) => r.status === "pending").length ?? 0) +
    (missingItems?.filter((r) => r.status === "pending").length ?? 0);

  const isLoading = drawsLoading || missingLoading;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-6">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
            {isContractor ? "My Requests" : "Payment Requests"}
          </h1>
          <p className="mt-2 text-slate-600">
            {isContractor
              ? "All your submitted payment requests and their current status."
              : "Manage and approve payment requests from contractors. Missing budget items are highlighted in amber."}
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
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <FileText className="w-12 h-12 text-slate-300 mb-4" />
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              {filter === "all" || isContractor ? "No requests yet" : `No ${filter} requests`}
            </h3>
            <p className="text-slate-500 max-w-sm">
              {isContractor
                ? 'Open a job and tap "Submit Payment Request" to request payment for completed work.'
                : filter === "pending"
                ? "All payment requests have been reviewed."
                : "No requests match this filter."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map(({ kind, item }, i) => (
              <motion.div
                key={`${kind}-${item.id}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.05 }}
              >
                {kind === "draw" ? (
                  <DrawRequestCard dr={item as DrawRequest} isManager={isManager} isOwner={isOwner} />
                ) : (
                  <MissingItemCard req={item as MissingLineItemRequest} isManager={isManager} isOwner={isOwner} />
                )}
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
