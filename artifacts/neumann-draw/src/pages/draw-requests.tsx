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
  useDeleteDrawRequest,
  type DrawRequest,
  type DrawRequestLineItem,
} from "@/hooks/use-draw-requests";
import {
  useMissingLineItemRequests,
  useApproveMissingLineItemRequest,
  useMarkMissingLineItemRequestPaid,
  useRejectMissingLineItemRequest,
  useJobSow,
  type MissingLineItemRequest,
  type SowParent,
} from "@/hooks/use-missing-line-item-requests";
import {
  usePublicJobs,
  usePublicParentLineItems,
  usePublicChildLineItems,
  useVendorPaymentRequests,
  useApproveVendorPaymentRequest,
  useRejectVendorPaymentRequest,
  useVendorList,
  useLineItemBudget,
  useCreateGuestRequestLink,
  useSplitApproveVendorPaymentRequest,
  useMarkVendorPaymentAsPaid,
  type VendorPaymentRequest,
  type ContractorAccount,
  type PriceComparison,
  type SplitApproveItem,
} from "@/hooks/use-vendor-payments";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from "@/components/ui/command";
import {
  useContractorRequests,
  type ContractorRequest,
} from "@/hooks/use-contractor-requests";
import { useJobs } from "@/hooks/use-jobs";
import { useTrades } from "@/hooks/use-trades";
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
import { Loader2, ChevronDown, ChevronUp, FileText, MapPin, CheckCircle, XCircle, DollarSign, RotateCcw, SlidersHorizontal, AlertCircle, AlertTriangle, Building2, Calendar, Users, Store, Copy, Check, Link2, Plus, ArrowLeft, Scissors, Trash2, Search } from "lucide-react";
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
  pmStartDate: string;
  pmEndDate: string;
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
          pmStartDate: li.contractorStartDate || "",
          pmEndDate: li.contractorEndDate || "",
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
        pmStartDate: state.pmStartDate || undefined,
        pmEndDate: state.pmEndDate || undefined,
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

                  {/* PM verified dates */}
                  <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 space-y-2">
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                      <Calendar className="w-3 h-3" />
                      Verified Work Dates
                      {li.contractorStartDate && (
                        <span className="font-normal normal-case text-slate-400 ml-1">
                          (contractor reported: {formatDate(li.contractorStartDate)} – {li.contractorEndDate ? formatDate(li.contractorEndDate) : "?"})
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs text-slate-400 block mb-1">PM Start Date</label>
                        <Input
                          type="date"
                          value={state.pmStartDate}
                          onChange={(e) => updateApproval(li.lineItemId, { pmStartDate: e.target.value })}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-400 block mb-1">PM End Date</label>
                        <Input
                          type="date"
                          value={state.pmEndDate}
                          onChange={(e) => updateApproval(li.lineItemId, { pmEndDate: e.target.value })}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                  </div>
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

function DrawRequestCard({ dr, isManager, isOwner, showLinkedBadge }: { dr: DrawRequest; isManager: boolean; isOwner: boolean; showLinkedBadge?: boolean }) {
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
                {showLinkedBadge && (
                  <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-green-100 text-green-800 border border-green-200">Linked</span>
                )}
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
function MissingItemCard({ req, isManager, isOwner, showLinkedBadge }: { req: MissingLineItemRequest; isManager: boolean; isOwner: boolean; showLinkedBadge?: boolean }) {
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [paidOpen, setPaidOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  // Multi-step approve state
  const [approveStep, setApproveStep] = useState<1 | 2 | 3>(1);
  const [matchedJobId, setMatchedJobId] = useState<number>(req.jobId);
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [addingNew, setAddingNew] = useState(false);
  const [newParentId, setNewParentId] = useState<string>("");
  const [newParentName, setNewParentName] = useState("");
  const [newDesc, setNewDesc] = useState(req.description);
  const [newUnit, setNewUnit] = useState("lot");
  const [newQty, setNewQty] = useState("1");
  const [newPpu, setNewPpu] = useState(req.quotedAmount);
  const [pmAdjustedAmount, setPmAdjustedAmount] = useState(req.quotedAmount);
  const [rejectReason, setRejectReason] = useState("");

  const { data: allJobs } = usePublicJobs({ enabled: approveOpen });
  const { data: sow, isLoading: sowLoading } = useJobSow(approveOpen && approveStep >= 2 ? matchedJobId : null);
  const { data: parentItems } = usePublicParentLineItems(approveOpen && addingNew ? matchedJobId : null);

  const approveMut = useApproveMissingLineItemRequest();
  const paidMut = useMarkMissingLineItemRequestPaid();
  const rejectMut = useRejectMissingLineItemRequest();

  const resetApproveState = () => {
    setApproveStep(1);
    setMatchedJobId(req.jobId);
    setSelectedChildId(null);
    setAddingNew(false);
    setNewParentId("");
    setNewParentName("");
    setNewDesc(req.description);
    setNewUnit("lot");
    setNewQty("1");
    setNewPpu(req.quotedAmount);
    setPmAdjustedAmount(req.quotedAmount);
  };

  const closeApprove = () => { setApproveOpen(false); resetApproveState(); };

  const matchedJob = allJobs?.find((j) => j.id === matchedJobId) ?? null;
  const allChildren = (sow as SowParent[] | undefined)?.flatMap((p) => p.children) ?? [];
  const selectedChild = allChildren.find((c) => c.id === selectedChildId) ?? null;
  const selectedChildParent = selectedChild
    ? (sow as SowParent[] | undefined)?.find((p) => p.children.some((c) => c.id === selectedChildId)) ?? null
    : null;

  const newQtyNum = parseFloat(newQty) || 0;
  const newPpuNum = parseFloat(newPpu) || 0;
  const newLineTotal = newQtyNum * newPpuNum;
  const newFormValid =
    addingNew &&
    newParentId !== "" &&
    (newParentId !== "new" || newParentName.trim().length > 0) &&
    newDesc.trim().length > 0 &&
    newUnit.trim().length > 0 &&
    newQtyNum > 0 &&
    newPpuNum > 0;

  const step2Valid = addingNew ? newFormValid : selectedChildId !== null;
  const adjustedAmount = parseFloat(pmAdjustedAmount) || parseFloat(req.quotedAmount);
  const adjustedDiff = adjustedAmount - parseFloat(req.quotedAmount);

  const handleApprove = async () => {
    try {
      const base = {
        id: req.id,
        matchedJobId,
        pmAdjustedAmount: adjustedAmount !== parseFloat(req.quotedAmount) ? adjustedAmount : undefined,
      };
      if (!addingNew && selectedChildId !== null) {
        await approveMut.mutateAsync({ ...base, existingLineItemId: selectedChildId });
      } else {
        const parentPayload =
          newParentId === "new"
            ? { newParentTrade: newParentName.trim() }
            : { parentLineItemId: parseInt(newParentId) };
        await approveMut.mutateAsync({
          ...base,
          unit: newUnit.trim(),
          quantity: newQtyNum,
          pricePerUnit: newPpuNum,
          ...parentPayload,
        });
      }
      toast({ title: "Request approved", description: "Payment request approved successfully." });
      closeApprove();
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
                {showLinkedBadge && (
                  <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-green-100 text-green-800 border border-green-200">Linked</span>
                )}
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
                      <CheckCircle className="w-3.5 h-3.5 mr-1.5" /> Approve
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

      {/* Approve Modal — 3-step flow */}
      {approveOpen && (
        <Dialog open onOpenChange={closeApprove}>
          <DialogContent className="max-w-lg p-4 sm:p-6">
            <DialogHeader>
              <DialogTitle>Approve Payment Request</DialogTitle>
              <DialogDescription>
                {approveStep === 1 && "Step 1 of 3 — Confirm the project"}
                {approveStep === 2 && "Step 2 of 3 — Select a line item"}
                {approveStep === 3 && "Step 3 of 3 — Review and confirm"}
              </DialogDescription>
            </DialogHeader>

            {/* ── Step 1: Job matching ── */}
            {approveStep === 1 && (
              <div className="py-2 space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Contractor</span>
                    <span className="font-medium">{req.contractorName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Trade</span>
                    <span className="font-medium">{req.trade}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount quoted</span>
                    <span className="font-bold text-primary">{formatMoney(req.quotedAmount)}</span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Contractor entered this address</Label>
                  <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-slate-700 italic">{req.jobAddress}</span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Match to project <span className="text-destructive">*</span></Label>
                  {allJobs ? (
                    <Select
                      value={String(matchedJobId)}
                      onValueChange={(v) => {
                        setMatchedJobId(parseInt(v));
                        setSelectedChildId(null);
                        setAddingNew(false);
                        setNewParentId("");
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a project…" />
                      </SelectTrigger>
                      <SelectContent>
                        {allJobs.map((j) => (
                          <SelectItem key={j.id} value={String(j.id)}>{j.address}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-slate-500 h-10">
                      <Loader2 className="w-4 h-4 animate-spin" /> Loading projects…
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── Step 2: SOW list ── */}
            {approveStep === 2 && (
              <div className="py-2 space-y-3">
                <div className="flex items-center gap-2 text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="font-medium text-slate-800">{matchedJob?.address ?? "—"}</span>
                </div>

                {sowLoading ? (
                  <div className="flex items-center justify-center gap-2 text-sm text-slate-500 py-8">
                    <Loader2 className="w-5 h-5 animate-spin" /> Loading schedule of values…
                  </div>
                ) : !sow || sow.length === 0 ? (
                  <div className="text-sm text-slate-500 text-center py-6 rounded-lg border border-dashed border-slate-200">
                    No line items found for this project.
                  </div>
                ) : (
                  <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                    {(sow as SowParent[]).map((parent) => (
                      <div key={parent.id}>
                        <div className="px-3 py-1.5 bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-500 sticky top-0">
                          {parent.trade}
                        </div>
                        {parent.children.map((child) => {
                          const isSelected = selectedChildId === child.id;
                          return (
                            <button
                              key={child.id}
                              type="button"
                              disabled={addingNew}
                              onClick={() => { setSelectedChildId(child.id); setAddingNew(false); }}
                              className={`w-full flex items-center justify-between px-4 py-2.5 text-sm transition-colors ${
                                isSelected
                                  ? "bg-emerald-50 text-emerald-900"
                                  : addingNew
                                  ? "opacity-40 cursor-not-allowed"
                                  : "hover:bg-slate-50 text-slate-700"
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                                <span className="truncate text-left">{child.description}</span>
                              </span>
                              <span className={`text-xs font-medium shrink-0 ml-3 ${child.remaining <= 0 ? "text-red-500" : "text-slate-400"}`}>
                                {child.remaining <= 0 ? "Over budget" : `${formatMoney(child.remaining)} left`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}

                {/* Add new inline */}
                {!addingNew ? (
                  <button
                    type="button"
                    onClick={() => { setSelectedChildId(null); setAddingNew(true); }}
                    className="flex items-center gap-1.5 text-sm text-primary hover:underline mt-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Line item not listed? Add a new one
                  </button>
                ) : (
                  <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">New Line Item</p>
                      <button
                        type="button"
                        onClick={() => { setAddingNew(false); setNewParentId(""); setNewParentName(""); }}
                        className="text-xs text-slate-500 hover:text-slate-800"
                      >
                        × Cancel
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Trade group <span className="text-destructive">*</span></Label>
                      <Select value={newParentId} onValueChange={setNewParentId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select trade group…" />
                        </SelectTrigger>
                        <SelectContent>
                          {(parentItems ?? []).map((p) => (
                            <SelectItem key={p.id} value={String(p.id)}>{p.trade}</SelectItem>
                          ))}
                          <SelectItem value="new">+ Create new trade group</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {newParentId === "new" && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">New trade group name <span className="text-destructive">*</span></Label>
                        <Input
                          placeholder="e.g. Electrical, Plumbing…"
                          value={newParentName}
                          onChange={(e) => setNewParentName(e.target.value)}
                        />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label className="text-xs">Description <span className="text-destructive">*</span></Label>
                      <Textarea
                        rows={2}
                        className="text-sm resize-none"
                        value={newDesc}
                        onChange={(e) => setNewDesc(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Qty</Label>
                        <Input type="number" step="any" min="0.01" value={newQty} onChange={(e) => setNewQty(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Unit</Label>
                        <Input placeholder="lot, sqft…" value={newUnit} onChange={(e) => setNewUnit(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Price/Unit</Label>
                        <Input type="number" step="0.01" min="0.01" value={newPpu} onChange={(e) => setNewPpu(e.target.value)} />
                      </div>
                    </div>
                    {newQtyNum > 0 && newPpuNum > 0 && (
                      <p className="text-xs text-slate-500">Line total: <strong>{formatMoney(newLineTotal)}</strong></p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Step 3: Confirm ── */}
            {approveStep === 3 && (
              <div className="py-2 space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Contractor</span>
                    <span className="font-medium">{req.contractorName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Project</span>
                    <span className="font-medium text-right max-w-[60%]">{matchedJob?.address ?? "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Line item</span>
                    <span className="font-medium text-right max-w-[60%]">
                      {!addingNew && selectedChild ? selectedChild.description : newDesc || req.description}
                    </span>
                  </div>
                  {!addingNew && selectedChildParent && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Trade group</span>
                      <span className="font-medium">{selectedChildParent.trade}</span>
                    </div>
                  )}
                  {addingNew && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Trade group</span>
                      <span className="font-medium">
                        {newParentId === "new" ? newParentName : (parentItems?.find((p) => String(p.id) === newParentId)?.trade ?? "—")}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Contractor quoted</span>
                    <span className="font-medium">{formatMoney(req.quotedAmount)}</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Approved amount <span className="text-slate-400 font-normal text-xs">(optional — defaults to quoted)</span></Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={pmAdjustedAmount}
                      onChange={(e) => setPmAdjustedAmount(e.target.value)}
                      className="pl-7"
                    />
                  </div>
                  {adjustedDiff !== 0 && (
                    <p className={`text-xs ${adjustedDiff > 0 ? "text-green-600" : "text-red-600"}`}>
                      {adjustedDiff > 0 ? "+" : ""}{formatMoney(adjustedDiff)} from contractor's quote
                    </p>
                  )}
                </div>

                {addingNew && (
                  <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm">
                    <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                    <span className="text-blue-800">A new line item will be added to the project SOW when approved.</span>
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="flex-col sm:flex-row gap-2">
              {approveStep === 1 && (
                <>
                  <Button variant="outline" onClick={closeApprove}>Cancel</Button>
                  <Button onClick={() => setApproveStep(2)} disabled={!matchedJobId}>
                    Next →
                  </Button>
                </>
              )}
              {approveStep === 2 && (
                <>
                  <Button variant="outline" onClick={() => setApproveStep(1)}>
                    <ArrowLeft className="w-4 h-4 mr-1.5" /> Back
                  </Button>
                  <Button onClick={() => setApproveStep(3)} disabled={!step2Valid}>
                    Next →
                  </Button>
                </>
              )}
              {approveStep === 3 && (
                <>
                  <Button variant="outline" onClick={() => setApproveStep(2)} disabled={approveMut.isPending}>
                    <ArrowLeft className="w-4 h-4 mr-1.5" /> Back
                  </Button>
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={handleApprove}
                    disabled={approveMut.isPending}
                  >
                    {approveMut.isPending
                      ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Approving…</>
                      : <><CheckCircle className="w-4 h-4 mr-2" /> Confirm Approve</>
                    }
                  </Button>
                </>
              )}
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

// ─── Shared helper ────────────────────────────────────────────────────────────
function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide w-24 shrink-0 pt-0.5">{label}</span>
      <span className="text-sm text-slate-800 flex-1">{value}</span>
    </div>
  );
}

// ─── Vendor Approve Modal ─────────────────────────────────────────────────────
type VendorApproveStep = 1 | 2 | 3;
interface NewLineItemForm { name: string; trade: string; description: string; quantity: string; unit: string; pricePerUnit: string; }
interface VendorSplitItemDraft { id: string; description: string; amount: string; }
interface VendorSplitAssignment { parentId: number | null; childId: string; isCreatingNewTrade: boolean; newTradeName: string; newLi: NewLineItemForm; }
const BLANK_VENDOR_LI: NewLineItemForm = { name: "", trade: "", description: "", quantity: "", unit: "", pricePerUnit: "" };

function priceComparisonFromBudget(amount: number, totalAuthorized: number): PriceComparison {
  if (amount > totalAuthorized + 0.005) return "over";
  if (Math.abs(amount - totalAuthorized) <= 0.005) return "match";
  return "under";
}

function PriceComparisonBadge({ comparison, amount, totalAuthorized }: { comparison: PriceComparison; amount: number; totalAuthorized: number }) {
  if (comparison === "missing") {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm">
        <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
        <span className="text-blue-800">A new line item will be added to the SOW</span>
      </div>
    );
  }
  if (comparison === "over") {
    const diff = amount - totalAuthorized;
    return (
      <div className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2.5 text-sm">
        <AlertTriangle className="h-4 w-4 text-orange-600 mt-0.5 shrink-0" />
        <span className="text-orange-800">Amount exceeds authorized budget by {formatMoney(diff)} — a change order will be created automatically</span>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-sm">
      <CheckCircle className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
      <span className="text-green-800">Amount is within budget ✓</span>
    </div>
  );
}

function VendorApproveModal({ vpr, onClose }: { vpr: VendorPaymentRequest; onClose: () => void }) {
  // ── Normal flow state
  const [step, setStep] = useState<VendorApproveStep>(1);
  const [matchedJobId, setMatchedJobId] = useState<number | null>(vpr.jobId);
  const [parentId, setParentId] = useState<number | null>(null);
  const [childId, setChildId] = useState<string>("");
  const [newLi, setNewLi] = useState<NewLineItemForm>(BLANK_VENDOR_LI);
  const [isCreatingNewTrade, setIsCreatingNewTrade] = useState(false);
  const [newTradeName, setNewTradeName] = useState("");
  const [pmStartDate, setPmStartDate] = useState(vpr.workStartDate ?? "");
  const [pmEndDate, setPmEndDate] = useState(vpr.workEndDate ?? "");

  // ── Split flow state
  const [splitMode, setSplitMode] = useState(false);
  const [splitPhase, setSplitPhase] = useState<"items" | "assign" | "confirm">("items");
  const [splitItems, setSplitItems] = useState<VendorSplitItemDraft[]>([
    { id: "a", description: "", amount: "" },
    { id: "b", description: "", amount: "" },
  ]);
  const [splitAssignments, setSplitAssignments] = useState<VendorSplitAssignment[]>([]);
  const [splitAssignIdx, setSplitAssignIdx] = useState(0);
  const [curParentId, setCurParentId] = useState<number | null>(null);
  const [curChildId, setCurChildId] = useState<string>("");
  const [curIsCreatingNewTrade, setCurIsCreatingNewTrade] = useState(false);
  const [curNewTradeName, setCurNewTradeName] = useState("");
  const [curNewLi, setCurNewLi] = useState<NewLineItemForm>(BLANK_VENDOR_LI);

  const [stepError, setStepError] = useState("");

  const { data: allJobs } = useJobs();
  const { data: normalParents, isLoading: normalParentsLoading } = usePublicParentLineItems(splitMode ? null : matchedJobId);
  const { data: normalChildren, isLoading: normalChildrenLoading } = usePublicChildLineItems(splitMode ? null : parentId);
  const { data: splitParents, isLoading: splitParentsLoading } = usePublicParentLineItems(splitMode ? matchedJobId : null);
  const { data: splitChildren, isLoading: splitChildrenLoading } = usePublicChildLineItems(splitMode ? curParentId : null);

  const parents = splitMode ? splitParents : normalParents;
  const parentsLoading = splitMode ? splitParentsLoading : normalParentsLoading;
  const children = splitMode ? splitChildren : normalChildren;
  const childrenLoading = splitMode ? splitChildrenLoading : normalChildrenLoading;

  const selectedLineItemId = !splitMode && childId && childId !== "__new__" ? parseInt(childId) : null;
  const { data: lineItemBudget } = useLineItemBudget(selectedLineItemId);
  const { data: allTrades = [] } = useTrades();
  const approve = useApproveVendorPaymentRequest();
  const splitApprove = useSplitApproveVendorPaymentRequest();
  const { toast } = useToast();

  const isCreateNew = childId === "__new__" || isCreatingNewTrade;
  const isCurCreateNew = curChildId === "__new__" || curIsCreatingNewTrade;
  const selectedChild = normalChildren?.find((c) => String(c.id) === childId);
  const selectedParent = normalParents?.find((p) => p.id === parentId);
  const newLiTotal = newLi.quantity && newLi.pricePerUnit ? parseFloat(newLi.quantity) * parseFloat(newLi.pricePerUnit) : null;
  const amountRequested = parseFloat(vpr.amountRequested);
  const matchedJobAddress = allJobs?.find((j) => j.id === matchedJobId)?.address ?? vpr.jobAddress;

  const priceComparison: PriceComparison | null = isCreateNew
    ? "missing"
    : lineItemBudget
    ? priceComparisonFromBudget(amountRequested, lineItemBudget.totalAuthorized)
    : null;

  // ── Split math
  const splitAllocated = splitItems.reduce((sum, it) => sum + (parseFloat(it.amount) || 0), 0);
  const splitRemaining = amountRequested - splitAllocated;
  const splitAllocPct = Math.min(100, (splitAllocated / amountRequested) * 100);

  // ── Validation
  function validateStep2() {
    if (isCreatingNewTrade) {
      if (!newTradeName.trim()) { setStepError("Please enter a trade group name"); return false; }
      if (!newLi.name.trim() || newLi.name.trim().length < 2) { setStepError("Please enter a line item name (at least 2 characters)"); return false; }
      if (!newLi.quantity || !newLi.unit.trim() || !newLi.pricePerUnit) { setStepError("Please fill out quantity, unit, and price fields"); return false; }
      if (isNaN(parseFloat(newLi.quantity)) || parseFloat(newLi.quantity) <= 0 || isNaN(parseFloat(newLi.pricePerUnit)) || parseFloat(newLi.pricePerUnit) <= 0) { setStepError("Quantity and price must be positive numbers"); return false; }
    } else {
      if (!parentId) { setStepError("Please select a trade group"); return false; }
      if (!childId) { setStepError("Please select a line item"); return false; }
      if (childId === "__new__") {
        if (!newLi.name.trim() || newLi.name.trim().length < 2) { setStepError("Please enter a line item name (at least 2 characters)"); return false; }
        if (!newLi.quantity || !newLi.unit.trim() || !newLi.pricePerUnit) { setStepError("Please fill out quantity, unit, and price fields"); return false; }
        if (isNaN(parseFloat(newLi.quantity)) || parseFloat(newLi.quantity) <= 0 || isNaN(parseFloat(newLi.pricePerUnit)) || parseFloat(newLi.pricePerUnit) <= 0) { setStepError("Quantity and price must be positive numbers"); return false; }
      }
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

  // ── Split assignment helpers
  function saveCurAssignment(): VendorSplitAssignment[] {
    const updated = [...splitAssignments];
    updated[splitAssignIdx] = { parentId: curParentId, childId: curChildId, isCreatingNewTrade: curIsCreatingNewTrade, newTradeName: curNewTradeName, newLi: { ...curNewLi } };
    setSplitAssignments(updated);
    return updated;
  }

  function loadAssignmentAt(assignments: VendorSplitAssignment[], idx: number) {
    const a = assignments[idx];
    if (a) {
      setCurParentId(a.parentId); setCurChildId(a.childId); setCurIsCreatingNewTrade(a.isCreatingNewTrade); setCurNewTradeName(a.newTradeName); setCurNewLi({ ...a.newLi });
    } else {
      setCurParentId(null); setCurChildId(""); setCurIsCreatingNewTrade(false); setCurNewTradeName(""); setCurNewLi(BLANK_VENDOR_LI);
    }
  }

  function handleSplitContinue() {
    if (!validateSplitItems()) return;
    const initial: VendorSplitAssignment[] = splitItems.map((_, i) =>
      splitAssignments[i] ?? { parentId: null, childId: "", isCreatingNewTrade: false, newTradeName: "", newLi: BLANK_VENDOR_LI }
    );
    setSplitAssignments(initial);
    setSplitAssignIdx(0);
    loadAssignmentAt(initial, 0);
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

  // ── Submit handlers
  async function handleConfirmApprove() {
    setStepError("");
    const datePayload = { pm_start_date: pmStartDate || null, pm_end_date: pmEndDate || null };
    try {
      if (isCreatingNewTrade) {
        await approve.mutateAsync({ id: vpr.id, job_id: matchedJobId ?? undefined, ...datePayload, new_line_item: { new_parent_trade: newTradeName.trim(), trade: newTradeName.trim(), name: newLi.name.trim(), description: newLi.description.trim(), quantity: parseFloat(newLi.quantity), unit: newLi.unit.trim(), price_per_unit: parseFloat(newLi.pricePerUnit) } });
      } else if (childId === "__new__") {
        await approve.mutateAsync({ id: vpr.id, job_id: matchedJobId ?? undefined, ...datePayload, new_line_item: { parent_line_item_id: parentId ?? undefined, trade: selectedParent?.trade ?? "", name: newLi.name.trim(), description: newLi.description.trim(), quantity: parseFloat(newLi.quantity), unit: newLi.unit.trim(), price_per_unit: parseFloat(newLi.pricePerUnit) } });
      } else {
        await approve.mutateAsync({ id: vpr.id, job_id: matchedJobId ?? undefined, ...datePayload, line_item_id: parseInt(childId) });
      }
      const desc = priceComparison === "over" ? "Change order created automatically. Budget updated." : priceComparison === "missing" ? "New line item created. Budget updated." : "Budget updated successfully.";
      toast({ title: "Payment approved", description: desc });
      onClose();
    } catch (e: unknown) { setStepError(e instanceof Error ? e.message : "Approval failed"); }
  }

  async function handleConfirmSplitApprove() {
    setStepError("");
    try {
      const items: SplitApproveItem[] = splitItems.map((draft, i) => {
        const a = splitAssignments[i];
        const base: SplitApproveItem = { description: draft.description, amount: parseFloat(draft.amount), job_id: matchedJobId ?? undefined };
        if (a.isCreatingNewTrade) {
          base.new_line_item = { new_parent_trade: a.newTradeName.trim(), trade: a.newTradeName.trim(), name: a.newLi.name.trim(), description: a.newLi.description.trim(), quantity: parseFloat(a.newLi.quantity), unit: a.newLi.unit.trim(), price_per_unit: parseFloat(a.newLi.pricePerUnit) };
        } else if (a.childId === "__new__") {
          const p = splitParents?.find((p) => p.id === a.parentId);
          base.new_line_item = { parent_line_item_id: a.parentId ?? undefined, trade: p?.trade ?? "", name: a.newLi.name.trim(), description: a.newLi.description.trim(), quantity: parseFloat(a.newLi.quantity), unit: a.newLi.unit.trim(), price_per_unit: parseFloat(a.newLi.pricePerUnit) };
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

  // ── Assignment panel renderer (shared between step 2 and split assign)
  function renderAssignmentPanel() {
    return (
      <div className="space-y-4">
        {!splitMode && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-sm font-semibold text-slate-800">{vpr.vendorName}</span>
                {vpr.vendorCompany && <span className="text-xs text-slate-500 ml-1.5">· {vpr.vendorCompany}</span>}
              </div>
              <span className="shrink-0 text-sm font-bold text-emerald-700">{formatMoney(vpr.amountRequested)}</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{vpr.description}</p>
          </div>
        )}
        <p className="text-xs text-slate-500">Assigning to <strong className="text-slate-700">{matchedJobAddress}</strong></p>

        {/* Trade group */}
        <div>
          <Label className="text-sm font-medium">Trade group</Label>
          {(splitMode ? curIsCreatingNewTrade : isCreatingNewTrade) ? (
            <div className="mt-1 space-y-1.5">
              <Select
                value={(splitMode ? curNewTradeName : newTradeName)}
                onValueChange={(v) => splitMode ? setCurNewTradeName(v) : setNewTradeName(v)}
              >
                <SelectTrigger className="h-11">
                  <SelectValue placeholder="Select trade group…" />
                </SelectTrigger>
                <SelectContent>
                  {allTrades.map((t) => (
                    <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button
                type="button"
                className="text-xs text-primary underline"
                onClick={() => {
                  if (splitMode) { setCurIsCreatingNewTrade(false); setCurNewTradeName(""); setCurNewLi(BLANK_VENDOR_LI); }
                  else { setIsCreatingNewTrade(false); setNewTradeName(""); setNewLi(BLANK_VENDOR_LI); }
                }}
              >
                ← Select existing trade group instead
              </button>
            </div>
          ) : (
            <Select
              value={(splitMode ? curParentId : parentId) ? String(splitMode ? curParentId : parentId) : ""}
              onValueChange={(v) => {
                if (v === "__new_trade__") {
                  if (splitMode) { setCurIsCreatingNewTrade(true); setCurParentId(null); setCurChildId(""); setCurNewLi(BLANK_VENDOR_LI); }
                  else { setIsCreatingNewTrade(true); setParentId(null); setChildId(""); setNewLi(BLANK_VENDOR_LI); }
                } else {
                  if (splitMode) { setCurParentId(Number(v)); setCurChildId(""); }
                  else { setParentId(Number(v)); setChildId(""); }
                }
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

        {/* Line item */}
        {!(splitMode ? curIsCreatingNewTrade : isCreatingNewTrade) && (splitMode ? curParentId : parentId) && (
          <div>
            <Label className="text-sm font-medium">Line item</Label>
            <Select value={splitMode ? curChildId : childId} onValueChange={splitMode ? setCurChildId : setChildId}>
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

        {/* Price comparison (normal mode only) */}
        {!splitMode && (
          <AnimatePresence>
            {!isCreatingNewTrade && childId && childId !== "__new__" && priceComparison && (
              <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
                <PriceComparisonBadge comparison={priceComparison} amount={amountRequested} totalAuthorized={lineItemBudget?.totalAuthorized ?? 0} />
              </motion.div>
            )}
          </AnimatePresence>
        )}

        {/* New line item fields */}
        <AnimatePresence>
          {(isCurCreateNew && splitMode) || (!splitMode && isCreateNew) ? (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden space-y-3 border border-blue-200 bg-blue-50 rounded-xl p-4">
              <p className="text-xs font-semibold text-blue-800">New line item details</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label className="text-xs font-medium">Line Item Name <span className="text-destructive">*</span></Label>
                  <Input value={splitMode ? curNewLi.name : newLi.name} onChange={(e) => splitMode ? setCurNewLi({ ...curNewLi, name: e.target.value }) : setNewLi({ ...newLi, name: e.target.value })} placeholder="e.g. Rough plumbing" className="mt-1 h-10 text-sm" />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs font-medium">Description <span className="text-slate-400 font-normal">(optional)</span></Label>
                  <Input value={splitMode ? curNewLi.description : newLi.description} onChange={(e) => splitMode ? setCurNewLi({ ...curNewLi, description: e.target.value }) : setNewLi({ ...newLi, description: e.target.value })} placeholder="e.g. Install rough plumbing for all 3 bathrooms" className="mt-1 h-10 text-sm" />
                </div>
                <div>
                  <Label className="text-xs font-medium">Quantity <span className="text-destructive">*</span></Label>
                  <Input type="number" min="0.01" step="any" value={splitMode ? curNewLi.quantity : newLi.quantity} onChange={(e) => splitMode ? setCurNewLi({ ...curNewLi, quantity: e.target.value }) : setNewLi({ ...newLi, quantity: e.target.value })} placeholder="1" className="mt-1 h-10 text-sm" />
                </div>
                <div>
                  <Label className="text-xs font-medium">Unit <span className="text-destructive">*</span></Label>
                  <Input value={splitMode ? curNewLi.unit : newLi.unit} onChange={(e) => splitMode ? setCurNewLi({ ...curNewLi, unit: e.target.value }) : setNewLi({ ...newLi, unit: e.target.value })} placeholder="ls / ea / hr" className="mt-1 h-10 text-sm" />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs font-medium">Price per unit ($) <span className="text-destructive">*</span></Label>
                  <Input type="number" min="0.01" step="0.01" value={splitMode ? curNewLi.pricePerUnit : newLi.pricePerUnit} onChange={(e) => splitMode ? setCurNewLi({ ...curNewLi, pricePerUnit: e.target.value }) : setNewLi({ ...newLi, pricePerUnit: e.target.value })} placeholder="0.00" className="mt-1 h-10 text-sm" />
                </div>
                {(splitMode ? (curNewLi.quantity && curNewLi.pricePerUnit ? parseFloat(curNewLi.quantity) * parseFloat(curNewLi.pricePerUnit) : null) : newLiTotal) !== null && !isNaN((splitMode ? parseFloat(curNewLi.quantity) * parseFloat(curNewLi.pricePerUnit) : newLiTotal)!) && (
                  <div className="col-span-2 text-sm font-semibold text-slate-700">Total budgeted: {formatMoney(splitMode ? parseFloat(curNewLi.quantity) * parseFloat(curNewLi.pricePerUnit) : newLiTotal!)}</div>
                )}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    );
  }

  const stepLabel = splitMode
    ? splitPhase === "items" ? "Split Items"
    : splitPhase === "assign" ? `Assign Item ${splitAssignIdx + 1} of ${splitItems.length}`
    : "Confirm Split"
    : `Step ${step} of 3`;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {splitMode ? "Split Payment" : "Approve Payment Request"}
            <span className="ml-3 text-sm font-normal text-slate-500">{stepLabel}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="flex gap-2 mb-2">{([1, 2, 3] as VendorApproveStep[]).map((s) => (<div key={s} className={`h-1.5 flex-1 rounded-full transition-colors ${step >= s ? "bg-primary" : "bg-slate-200"}`} />))}</div>

        {/* ── Normal Step 1 — Review */}
        {!splitMode && step === 1 && (
          <div className="space-y-4">
            <DetailRow label="Contractor" value={vpr.vendorName} />
            {vpr.vendorCompany && <DetailRow label="Company" value={vpr.vendorCompany} />}
            <DetailRow label="Amount" value={formatMoney(vpr.amountRequested)} />
            <DetailRow label="Submitted" value={formatDate(vpr.createdAt)} />
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Work Description</p>
              <p className="text-sm text-slate-800 whitespace-pre-wrap bg-slate-50 rounded-lg px-3 py-2">{vpr.description}</p>
            </div>
            {vpr.jobAddress && (
              <div className="text-xs text-slate-500 italic bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                Contractor indicated: <span className="font-medium not-italic text-slate-700">{vpr.jobAddress}</span>
              </div>
            )}
            <div>
              <Label className="text-sm font-medium">Match to project <span className="text-destructive">*</span></Label>
              <Select
                value={matchedJobId ? String(matchedJobId) : ""}
                onValueChange={(v) => { setMatchedJobId(Number(v)); setParentId(null); setChildId(""); }}
              >
                <SelectTrigger className="mt-1 h-11">
                  <SelectValue placeholder="Select a project…" />
                </SelectTrigger>
                <SelectContent>
                  {(allJobs ?? []).filter((j) => j.status !== "archived").map((j) => (
                    <SelectItem key={j.id} value={String(j.id)}>{j.address}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!matchedJobId) { setStepError("Please select a project first before splitting"); return; }
                  setSplitMode(true); setSplitPhase("items"); setStep(1); setStepError("");
                }}
                className="shrink-0 gap-1.5"
              >
                <Scissors className="h-3.5 w-3.5" />
                Split
              </Button>
            </div>

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}
            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button onClick={() => {
                if (!matchedJobId) { setStepError("Please select a project"); return; }
                setStepError(""); setStep(2);
              }}>Assign to Budget →</Button>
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
              <DetailRow label="Contractor" value={vpr.vendorName} />
              <DetailRow label="Amount" value={formatMoney(vpr.amountRequested)} />
              {isCreatingNewTrade
                ? (<><DetailRow label="Action" value="Create new trade group + line item" /><DetailRow label="Trade group" value={newTradeName} /><DetailRow label="Line Item Name" value={newLi.name} />{newLi.description.trim() && <DetailRow label="Description" value={newLi.description} />}<DetailRow label="Total budget" value={newLiTotal !== null && !isNaN(newLiTotal) ? formatMoney(newLiTotal) : "—"} /></>)
                : childId === "__new__"
                ? (<><DetailRow label="Action" value="Add line item to existing trade group" /><DetailRow label="Trade group" value={selectedParent?.trade ?? "—"} /><DetailRow label="Line Item Name" value={newLi.name} />{newLi.description.trim() && <DetailRow label="Description" value={newLi.description} />}<DetailRow label="Total budget" value={newLiTotal !== null && !isNaN(newLiTotal) ? formatMoney(newLiTotal) : "—"} /></>)
                : (<><DetailRow label="Trade group" value={selectedParent?.trade ?? "—"} /><DetailRow label="Line item" value={selectedChild ? (selectedChild.name || selectedChild.description || selectedChild.trade) : "—"} /></>)}
            </div>
            {priceComparison && <PriceComparisonBadge comparison={priceComparison} amount={amountRequested} totalAuthorized={lineItemBudget?.totalAuthorized ?? 0} />}
            {priceComparison === "over" && lineItemBudget && (
              <p className="text-xs text-slate-500">Authorized budget: {formatMoney(lineItemBudget.totalAuthorized)} — Requesting: {formatMoney(amountRequested)}</p>
            )}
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
            {/* Contractor context card */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Request Details</p>
              <DetailRow label="Contractor" value={vpr.vendorName + (vpr.vendorCompany ? ` · ${vpr.vendorCompany}` : "")} />
              <DetailRow label="Amount" value={formatMoney(amountRequested)} />
              {matchedJobAddress && <DetailRow label="Job Address" value={matchedJobAddress} />}
              {vpr.description && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Work Description</p>
                  <p className="text-sm text-slate-800 bg-white border border-slate-200 rounded-lg px-3 py-2 whitespace-pre-wrap">{vpr.description}</p>
                </div>
              )}
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
              <p className="text-sm font-medium text-amber-800">Total to allocate: <strong>{formatMoney(amountRequested)}</strong></p>
              <p className="text-xs text-amber-700 mt-1">Split this payment across 2+ budget line items. Amounts must add up exactly.</p>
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
                      placeholder="e.g. Replace roof, Insulate crawlspace"
                      className="h-9 text-sm flex-1"
                    />
                    {splitItems.length > 2 && (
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
              <Plus className="h-4 w-4" />Add another item
            </Button>

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}
            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => { setSplitMode(false); setStep(1); setStepError(""); }}>← Cancel split</Button>
              <Button onClick={handleSplitContinue}>Assign items →</Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Split Phase: Assign per item */}
        {splitMode && splitPhase === "assign" && (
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
              <Button variant="outline" onClick={handleSplitPrevItem}>← Back</Button>
              <Button onClick={handleSplitNextItem}>
                {splitAssignIdx < splitItems.length - 1 ? "Next item →" : "Review all →"}
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* ── Split Phase: Confirm */}
        {splitMode && splitPhase === "confirm" && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 space-y-1">
              <DetailRow label="Contractor" value={vpr.vendorName} />
              <DetailRow label="Total" value={formatMoney(vpr.amountRequested)} />
              <DetailRow label="Split into" value={`${splitItems.length} budget entries`} />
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
                  : a?.childId ? `ID #${a.childId}` : "—";
                return (
                  <div key={draft.id} className="px-3 py-2.5 grid grid-cols-[1fr_auto_1fr] gap-2 items-start border-t border-slate-100 text-sm">
                    <span className="text-slate-800 font-medium">{draft.description || `Item ${i + 1}`}</span>
                    <span className="font-semibold text-slate-900 text-right whitespace-nowrap">{formatMoney(draft.amount)}</span>
                    <span className="text-slate-500 text-xs">{liLabel}</span>
                  </div>
                );
              })}
            </div>

            <p className="text-sm text-slate-600">This will create {splitItems.length} draw request entries and update the budget tracker for each line item.</p>

            {stepError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{stepError}</p>}
            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={handleBackFromSplitConfirm}>← Back</Button>
              <Button className="bg-green-600 hover:bg-green-700" onClick={handleConfirmSplitApprove} disabled={splitApprove.isPending}>
                {splitApprove.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Approving…</> : <><CheckCircle className="h-4 w-4 mr-2" />Confirm & Approve All</>}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Vendor Reject Modal ──────────────────────────────────────────────────────
function VendorRejectModal({ vpr, onClose }: { vpr: VendorPaymentRequest; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const reject = useRejectVendorPaymentRequest();
  const { toast } = useToast();

  async function handleReject() {
    setError("");
    try {
      await reject.mutateAsync({ id: vpr.id, rejection_reason: reason || undefined });
      toast({ title: "Payment rejected" });
      onClose();
    } catch (e: unknown) { setError(e instanceof Error ? e.message : "Rejection failed"); }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Reject Payment Request</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Rejecting <strong>{vpr.vendorName}</strong>'s request for <strong>{formatMoney(vpr.amountRequested)}</strong>.</p>
          <div>
            <Label className="text-sm font-medium">Reason (optional)</Label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why this request is being rejected…" className="mt-1 resize-none min-h-[80px]" />
          </div>
          {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={handleReject} disabled={reject.isPending}>
            {reject.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Rejecting…</> : <><XCircle className="h-4 w-4 mr-2" />Confirm Reject</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Vendor Payment Mark Paid Button ──────────────────────────────────────────
function VendorPaymentMarkPaidButton({ vpr }: { vpr: VendorPaymentRequest }) {
  const markPaid = useMarkVendorPaymentAsPaid();
  const { toast } = useToast();

  const handleMarkPaid = async () => {
    try {
      await markPaid.mutateAsync(vpr.id);
      toast({ title: "Marked as paid", description: `${formatMoney(vpr.amountRequested)} marked as paid.` });
    } catch (e: unknown) {
      toast({ title: "Error", description: e instanceof Error ? e.message : "Failed to mark as paid", variant: "destructive" });
    }
  };

  return (
    <Button
      size="sm"
      className="bg-green-600 hover:bg-green-700 w-full"
      onClick={handleMarkPaid}
      disabled={markPaid.isPending}
    >
      {markPaid.isPending ? (
        <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Marking paid...</>
      ) : (
        <><CheckCircle className="h-4 w-4 mr-2" />Mark as Paid</>
      )}
    </Button>
  );
}

// ─── Vendor Request Card ──────────────────────────────────────────────────────
function VendorRequestCard({ vpr, onApprove, onReject, linked, readonly }: { vpr: VendorPaymentRequest; onApprove: () => void; onReject: () => void; linked?: boolean; readonly?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const vprStatusColors: Record<string, string> = {
    pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
    approved: "bg-green-100 text-green-800 border-green-200",
    rejected: "bg-red-100 text-red-800 border-red-200",
  };
  return (
    <Card className="overflow-hidden border border-slate-200 shadow-sm">
      <CardContent className="p-0">
        <button onClick={() => setExpanded((e) => !e)} className="w-full text-left px-4 py-4 flex items-start gap-4 hover:bg-slate-50 transition-colors">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="font-semibold text-slate-900">{vpr.vendorName}</span>
              {vpr.vendorCompany && <span className="text-sm text-slate-500">· {vpr.vendorCompany}</span>}
              <Badge className={`text-xs border ${vprStatusColors[vpr.status] ?? ""}`}>{vpr.status}</Badge>
              {vpr.splitCount && vpr.splitCount > 1 && (
                <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-purple-100 text-purple-800 border border-purple-200 flex items-center gap-1">
                  <Scissors className="h-3 w-3" />Split ×{vpr.splitCount}
                </span>
              )}
              {linked === true && (
                <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-green-100 text-green-800 border border-green-200">Linked</span>
              )}
              {linked === false && (
                <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-orange-100 text-orange-800 border border-orange-200">Unlinked</span>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="flex items-center gap-1"><Building2 className="h-3.5 w-3.5" />{vpr.jobAddress}</span>
              <span className="flex items-center gap-1"><DollarSign className="h-3.5 w-3.5" />{formatMoney(vpr.amountRequested)}</span>
              <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{formatDate(vpr.createdAt)}</span>
            </div>
          </div>
          {expanded ? <ChevronUp className="h-5 w-5 text-slate-400 shrink-0 mt-0.5" /> : <ChevronDown className="h-5 w-5 text-slate-400 shrink-0 mt-0.5" />}
        </button>
        <AnimatePresence>
          {expanded && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="border-t border-slate-100 px-4 py-4 space-y-3">
                {vpr.vendorEmail && <DetailRow label="Email" value={vpr.vendorEmail} />}
                {vpr.vendorPhone && <DetailRow label="Phone" value={vpr.vendorPhone} />}
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Work Description</p>
                  <p className="text-sm text-slate-800 whitespace-pre-wrap bg-slate-50 rounded-lg px-3 py-2">{vpr.description}</p>
                </div>
                {vpr.invoicePath && <DetailRow label="Invoice" value="Uploaded (stub — Google Drive pending)" />}
                {vpr.priceComparison && vpr.status === "approved" && (
                  <div className={`text-xs px-2.5 py-1.5 rounded-md border font-medium inline-flex items-center gap-1 ${vpr.priceComparison === "over" ? "bg-orange-50 border-orange-200 text-orange-800" : vpr.priceComparison === "missing" ? "bg-blue-50 border-blue-200 text-blue-800" : "bg-green-50 border-green-200 text-green-800"}`}>
                    {vpr.priceComparison === "match" && "✓ matched budget"}
                    {vpr.priceComparison === "under" && "✓ under budget"}
                    {vpr.priceComparison === "over" && "⚠ over budget — CO created"}
                    {vpr.priceComparison === "missing" && "● missing line item added"}
                  </div>
                )}
                {vpr.rejectionReason && <DetailRow label="Rejection reason" value={vpr.rejectionReason} />}
                {!readonly && vpr.status === "pending" && (
                  <div className="flex gap-3 pt-2">
                    <Button size="sm" className="bg-green-600 hover:bg-green-700 flex-1" onClick={onApprove}><CheckCircle className="h-4 w-4 mr-2" />Approve & Match to Budget</Button>
                    <Button size="sm" variant="destructive" className="flex-1" onClick={onReject}><XCircle className="h-4 w-4 mr-2" />Reject</Button>
                  </div>
                )}
                {!readonly && vpr.status === "approved" && vpr.splitCount && vpr.splitCount > 1 && (
                  <VendorPaymentMarkPaidButton vpr={vpr} />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}

// ─── Contractor List ──────────────────────────────────────────────────────────
function VendorListSection() {
  const { data: contractors, isLoading } = useVendorList();
  if (isLoading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!contractors || contractors.length === 0) return (
    <div className="text-center py-16 text-slate-500">
      <Users className="h-10 w-10 mx-auto mb-3 text-slate-300" />
      <p className="font-medium">No contractor accounts yet.</p>
      <p className="text-sm text-slate-400 mt-1">Contractors who register through the portal will appear here.</p>
    </div>
  );
  return (
    <div className="space-y-3">
      {contractors.map((v: ContractorAccount) => (
        <Card key={v.id} className="border border-slate-200 shadow-sm">
          <CardContent className="px-4 py-4">
            <div className="flex justify-between items-start gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-slate-900">{v.name}</p>
                  {v.firstPaymentPending && (
                    <Badge className="text-xs bg-amber-100 text-amber-800 border border-amber-200">First payment pending</Badge>
                  )}
                </div>
                {v.companyName && <p className="text-sm text-slate-500">{v.companyName}</p>}
                {v.email && <p className="text-sm text-slate-500">{v.email}</p>}
                {v.phone && <p className="text-sm text-slate-400">{v.phone}</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm text-slate-500">{v.requestCount} request{v.requestCount !== 1 ? "s" : ""}</p>
                <p className="text-sm font-semibold text-green-700">{formatMoney(v.totalApproved)} approved</p>
                <p className="text-xs text-slate-400 mt-1">Joined {formatDate(v.createdAt)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── Vendor Payments Section (embedded in payment requests page) ───────────────
type VendorFilterStatus = "all" | "pending" | "approved" | "rejected" | "paid";
const VENDOR_FILTER_TABS: { key: VendorFilterStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "paid", label: "Paid" },
];

function GuestLinkModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const createGuestRequestLink = useCreateGuestRequestLink();
  const [generatedLink, setGeneratedLink] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open && !generatedLink && !createGuestRequestLink.isPending) {
      createGuestRequestLink.mutateAsync({ jobId: null }).then(result => {
        setGeneratedLink(result.link);
      });
    }
  }, [open]);

  const handleClose = () => {
    setGeneratedLink("");
    setCopied(false);
    createGuestRequestLink.reset();
    onClose();
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(generatedLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-primary" />
            Guest request link
          </DialogTitle>
          <DialogDescription>
            Send this link to a guest so they can submit a payment request.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {createGuestRequestLink.isPending && (
            <div className="flex items-center justify-center py-6 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Generating link…
            </div>
          )}

          {generatedLink && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <Input
                  readOnly
                  value={generatedLink}
                  className="border-0 bg-transparent p-0 text-sm text-slate-700 focus-visible:ring-0 flex-1 min-w-0"
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
              </div>
              <Button
                className="w-full"
                onClick={handleCopy}
                variant={copied ? "outline" : "default"}
              >
                {copied
                  ? <><Check className="h-4 w-4 mr-2 text-emerald-600" /><span className="text-emerald-600">Copied to clipboard!</span></>
                  : <><Copy className="h-4 w-4 mr-2" />Copy link</>
                }
              </Button>
            </div>
          )}

          {createGuestRequestLink.isError && (
            <p className="text-sm text-red-600">{createGuestRequestLink.error?.message}</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VendorPaymentsSection() {
  const [filter, setFilter] = useState<VendorFilterStatus>("pending");
  const [approvingVpr, setApprovingVpr] = useState<VendorPaymentRequest | null>(null);
  const [rejectingVpr, setRejectingVpr] = useState<VendorPaymentRequest | null>(null);
  const [guestLinkOpen, setGuestLinkOpen] = useState(false);
  const { data: requests, isLoading } = useVendorPaymentRequests(filter);
  const pendingCount = requests?.filter((r) => r.status === "pending").length ?? 0;

  return (
    <>
      <div className="flex justify-end mb-4">
        <Button
          variant="outline"
          className="flex items-center gap-2"
          onClick={() => setGuestLinkOpen(true)}
        >
          <Link2 className="h-4 w-4" />
          Get Guest Request Link
        </Button>
      </div>
      {/* Status filter pills */}
      <div className="flex gap-1 mb-5 overflow-x-auto pb-1">
        {VENDOR_FILTER_TABS.map(({ key, label }) => (
          <button key={key} onClick={() => setFilter(key)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${filter === key ? "bg-primary text-primary-foreground" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"}`}>
            {label}
            {key === "pending" && pendingCount > 0 && (
              <span className="ml-1.5 bg-yellow-500 text-white text-xs px-1.5 py-0.5 rounded-full">{pendingCount}</span>
            )}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : !requests || requests.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <Store className="h-10 w-10 mx-auto mb-3 text-slate-300" />
          <p className="font-medium">{filter === "pending" ? "No pending guest requests" : `No ${filter} guest requests`}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((vpr) => (
            <VendorRequestCard key={vpr.id} vpr={vpr} onApprove={() => setApprovingVpr(vpr)} onReject={() => setRejectingVpr(vpr)} />
          ))}
        </div>
      )}

      {approvingVpr && <VendorApproveModal vpr={approvingVpr} onClose={() => setApprovingVpr(null)} />}
      {rejectingVpr && <VendorRejectModal vpr={rejectingVpr} onClose={() => setRejectingVpr(null)} />}
      <GuestLinkModal open={guestLinkOpen} onClose={() => setGuestLinkOpen(false)} />
    </>
  );
}

// ─── Contractor Change Order Card ──────────────────────────────────────────────
function ContractorChangeOrderCard({ req }: { req: ContractorRequest }) {
  const statusColors: Record<ContractorRequest["status"], string> = {
    pending: "bg-yellow-50 border-yellow-200",
    approved: "bg-emerald-50 border-emerald-200",
    rejected: "bg-red-50 border-red-200",
  };
  const statusBadge: Record<ContractorRequest["status"], string> = {
    pending: "bg-yellow-100 text-yellow-800",
    approved: "bg-emerald-100 text-emerald-800",
    rejected: "bg-red-100 text-red-800",
  };
  const classifiedLabel: Record<NonNullable<ContractorRequest["classifiedAs"]>, string> = {
    change_order: "Change Order",
    missing_line_item: "New Line Item",
  };

  return (
    <Card className={`border ${statusColors[req.status]}`}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800 truncate">{req.jobAddress}</p>
            {req.lineItemTrade && (
              <p className="text-xs text-slate-500">{req.lineItemTrade}</p>
            )}
          </div>
          <span className={`shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${statusBadge[req.status]}`}>
            {req.status}
          </span>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">{req.description}</p>

        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-900">
            {formatMoney(parseFloat(req.amountRequested))}
          </span>
          <span className="text-slate-400 text-xs">{new Date(req.createdAt).toLocaleDateString()}</span>
        </div>

        {req.classifiedAs && (
          <div className="text-xs text-slate-500 border-t border-slate-100 pt-2">
            Classified as: <span className="font-medium text-slate-700">{classifiedLabel[req.classifiedAs]}</span>
          </div>
        )}
        {req.status === "rejected" && req.rejectionReason && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 mt-1">
            <span className="font-semibold">Reason: </span>{req.rejectionReason}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Main filter types ─────────────────────────────────────────────────────────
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
  const { data: contractorRequests, isLoading: contractorRequestsLoading } = useContractorRequests();
  const { data: vendorRequests, isLoading: vendorLoading } = useVendorPaymentRequests("all");
  const { data: jobs } = usePublicJobs({ enabled: true });
  const { data: vendors } = useVendorList();
  const [filter, setFilter] = useState<FilterTab>("pending");
  const [contractorTab, setContractorTab] = useState<"payment" | "change-order">("payment");
  const [paymentFilter, setPaymentFilter] = useState<FilterTab>("pending");
  const [changeOrderFilter, setChangeOrderFilter] = useState<FilterTab>("pending");
  const [contractorSearch, setContractorSearch] = useState("");
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [selectedVendorId, setSelectedVendorId] = useState<number | null>(null);
  const [projectPopoverOpen, setProjectPopoverOpen] = useState(false);
  const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
  const [guestLinkOpen, setGuestLinkOpen] = useState(false);
  const [approvingVpr, setApprovingVpr] = useState<VendorPaymentRequest | null>(null);
  const [rejectingVpr, setRejectingVpr] = useState<VendorPaymentRequest | null>(null);

  const isContractor = user?.role === "contractor";
  const isManager = !isContractor;
  const isOwner = user?.role === "owner";

  type UnifiedItem =
    | { kind: "draw"; item: DrawRequest; date: string }
    | { kind: "missing"; item: MissingLineItemRequest; date: string }
    | { kind: "vendor"; item: VendorPaymentRequest; date: string };

  const allItems: UnifiedItem[] = [
    ...(requests ?? []).map((r): UnifiedItem => ({ kind: "draw", item: r, date: r.createdAt })),
    ...(missingItems ?? []).map((r): UnifiedItem => ({ kind: "missing", item: r, date: r.createdAt })),
    ...(vendorRequests ?? []).map((r): UnifiedItem => ({ kind: "vendor", item: r, date: r.createdAt })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const filtered = allItems.filter(({ kind, item }) => {
    // Status filter
    if (filter === "all") {
      // Continue to check other filters
    } else if (filter === "paid") {
      if (kind !== "draw" || item.status !== "paid") return false;
    } else {
      if (item.status !== filter) return false;
    }

    // Job filter (manager view)
    if (isManager && selectedJobId !== null) {
      const itemJobId = kind === "draw" ? (item as DrawRequest).jobId : kind === "missing" ? (item as MissingLineItemRequest).jobId : (item as VendorPaymentRequest).jobId;
      if (itemJobId !== selectedJobId) return false;
    }

    // Vendor filter (manager view)
    if (isManager && selectedVendorId !== null) {
      const itemVendorId = kind === "vendor" ? (item as VendorPaymentRequest).submittedByUserId : null;
      if (itemVendorId !== selectedVendorId) return false;
    }

    return true;
  });

  // Contractor tab filtered lists — newest first, with optional address search
  const contractorSearchLower = contractorSearch.toLowerCase().trim();
  const filteredPayments = (requests ?? [])
    .filter((r) => {
      if (paymentFilter !== "all" && r.status !== paymentFilter) return false;
      if (contractorSearchLower && !r.jobAddress.toLowerCase().includes(contractorSearchLower)) return false;
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // Contractor's own vendor payment requests (unlinked and linked)
  const myVendorRequests = (vendorRequests ?? []).filter(
    (r) => r.submittedByUserId === user?.id
  );
  const filteredMyVendorRequests = myVendorRequests
    .filter((r) => {
      if (paymentFilter !== "all" && r.status !== paymentFilter) return false;
      if (contractorSearchLower && !r.jobAddress.toLowerCase().includes(contractorSearchLower)) return false;
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const filteredChangeOrders = (contractorRequests ?? [])
    .filter((r) => {
      if (changeOrderFilter !== "all" && r.status !== changeOrderFilter) return false;
      if (contractorSearchLower && !r.jobAddress.toLowerCase().includes(contractorSearchLower)) return false;
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const pendingCount =
    (requests?.filter((r) => r.status === "pending").length ?? 0) +
    (missingItems?.filter((r) => r.status === "pending").length ?? 0) +
    (vendorRequests?.filter((r) => r.status === "pending").length ?? 0);

  const pendingPayments =
    (requests?.filter((r) => r.status === "pending").length ?? 0) +
    myVendorRequests.filter((r) => r.status === "pending").length;
  const pendingChangeOrders = contractorRequests?.filter((r) => r.status === "pending").length ?? 0;

  const isLoading = drawsLoading || missingLoading || vendorLoading;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
              {isContractor ? "My Requests" : "Payment Requests"}
            </h1>
            <p className="mt-2 text-slate-600">
              {isContractor
                ? "All your submitted payment requests and their current status."
                : "Manage and approve all incoming payment requests."}
            </p>
          </div>
          {isManager && (
            <Button
              variant="outline"
              className="flex items-center gap-2 flex-shrink-0"
              onClick={() => setGuestLinkOpen(true)}
            >
              <Link2 className="h-4 w-4" />
              <span className="hidden sm:inline">Get Payment Link</span>
              <span className="sm:hidden">Payment Link</span>
            </Button>
          )}
        </div>

        {isContractor ? (
          /* ── Contractor two-tab view ── */
          <>
            {/* Sub-tabs */}
            <div className="flex gap-1 mb-5 border-b border-slate-200">
              {(["payment", "change-order"] as const).map((tab) => {
                const badge = tab === "payment" ? pendingPayments : pendingChangeOrders;
                return (
                  <button
                    key={tab}
                    onClick={() => {
                      setContractorTab(tab);
                      if (tab === "change-order" && changeOrderFilter === "paid") {
                        setChangeOrderFilter("pending");
                      }
                    }}
                    className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${
                      contractorTab === tab
                        ? "border-primary text-primary"
                        : "border-transparent text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {tab === "payment" ? "Payment Requests" : "Change Order Requests"}
                    {badge > 0 && (
                      <span className="bg-yellow-500 text-white text-xs px-1.5 py-0.5 rounded-full leading-none min-w-[20px] text-center">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Address search */}
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={contractorSearch}
                onChange={(e) => setContractorSearch(e.target.value)}
                placeholder="Search by address…"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-sm"
              />
            </div>

            {/* Filter pills */}
            <div className="flex gap-1 mb-6 p-1 bg-slate-100 rounded-xl overflow-x-auto">
              {TABS.filter((tab) => contractorTab !== "change-order" || tab.value !== "paid").map((tab) => {
                const activeFilter = contractorTab === "payment" ? paymentFilter : changeOrderFilter;
                const setActiveFilter = contractorTab === "payment" ? setPaymentFilter : setChangeOrderFilter;
                const pendingBadge = contractorTab === "payment" ? pendingPayments : pendingChangeOrders;
                return (
                  <button
                    key={tab.value}
                    onClick={() => setActiveFilter(tab.value)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
                      activeFilter === tab.value
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {tab.label}
                    {tab.value === "pending" && pendingBadge > 0 && (
                      <span className="bg-yellow-500 text-white text-xs px-1.5 py-0.5 rounded-full min-w-[20px] text-center leading-none">
                        {pendingBadge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Content */}
            {contractorTab === "payment" ? (
              (drawsLoading || vendorLoading) ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                  <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
                  <p>Loading…</p>
                </div>
              ) : filteredPayments.length === 0 && filteredMyVendorRequests.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <FileText className="w-12 h-12 text-slate-300 mb-4" />
                  <h3 className="text-xl font-bold text-slate-900 mb-2">
                    {paymentFilter === "all" ? "No payment requests yet" : `No ${paymentFilter} payment requests`}
                  </h3>
                  <p className="text-slate-500 max-w-sm">
                    {paymentFilter === "pending"
                      ? "All your payment requests have been reviewed."
                      : 'Open a job and tap "Submit Payment Request" to get started.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {[
                    ...filteredPayments.map((r) => ({ kind: "draw" as const, item: r, date: r.createdAt })),
                    ...filteredMyVendorRequests.map((r) => ({ kind: "vendor" as const, item: r, date: r.createdAt })),
                  ]
                    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                    .map(({ kind, item }, i) => (
                      <motion.div
                        key={`${kind}-${item.id}`}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: i * 0.05 }}
                      >
                        {kind === "draw" ? (
                          <DrawRequestCard dr={item as DrawRequest} isManager={false} isOwner={false} />
                        ) : (
                          <VendorRequestCard
                            vpr={item as VendorPaymentRequest}
                            readonly
                            linked={(item as VendorPaymentRequest).jobId !== null}
                            onApprove={() => {}}
                            onReject={() => {}}
                          />
                        )}
                      </motion.div>
                    ))}
                </div>
              )
            ) : (
              contractorRequestsLoading ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                  <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
                  <p>Loading…</p>
                </div>
              ) : filteredChangeOrders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <FileText className="w-12 h-12 text-slate-300 mb-4" />
                  <h3 className="text-xl font-bold text-slate-900 mb-2">
                    {changeOrderFilter === "all" ? "No change order requests yet" : `No ${changeOrderFilter} change order requests`}
                  </h3>
                  <p className="text-slate-500 max-w-sm">
                    {changeOrderFilter === "pending"
                      ? "All your change order requests have been reviewed."
                      : 'Tap "Request Change Order" on a line item when building a payment request.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredChangeOrders.map((req, i) => (
                    <motion.div
                      key={req.id}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: i * 0.05 }}
                    >
                      <ContractorChangeOrderCard req={req} />
                    </motion.div>
                  ))}
                </div>
              )
            )}
          </>
        ) : (
          /* ── Manager unified list ── */
          <>
            {/* Status filter pills */}
            <div className="flex gap-1 mb-6 p-1 bg-slate-100 rounded-xl overflow-x-auto">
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

            {/* Project and Contractor filters */}
            {jobs && vendors && (
              <div className="flex gap-3 mb-6">
                {/* Project filter */}
                <div className="flex-1 min-w-0">
                <Popover open={projectPopoverOpen} onOpenChange={setProjectPopoverOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="h-10 w-full flex items-center justify-between gap-2 px-3 border border-slate-200 rounded-lg text-sm bg-white hover:bg-slate-50 transition-colors"
                    >
                      <span className={`truncate ${selectedJobId === null ? "text-slate-400" : "text-slate-900"}`}>
                        {selectedJobId === null ? "All Projects" : jobs.find(j => j.id === selectedJobId)?.address ?? "All Projects"}
                      </span>
                      <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="p-0 w-72" align="start">
                    <Command>
                      <CommandInput placeholder="Search project…" />
                      <CommandList>
                        <CommandEmpty>No project found.</CommandEmpty>
                        <CommandItem value="all-projects" onSelect={() => { setSelectedJobId(null); setProjectPopoverOpen(false); }}>
                          All Projects
                          {selectedJobId === null && <Check className="ml-auto h-4 w-4 text-primary" />}
                        </CommandItem>
                        {jobs.map((job) => (
                          <CommandItem key={job.id} value={job.address} onSelect={() => { setSelectedJobId(job.id); setProjectPopoverOpen(false); }}>
                            {job.address}
                            {selectedJobId === job.id && <Check className="ml-auto h-4 w-4 text-primary" />}
                          </CommandItem>
                        ))}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                </div>

                {/* Contractor filter */}
                <div className="flex-1 min-w-0">
                <Popover open={vendorPopoverOpen} onOpenChange={setVendorPopoverOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="h-10 w-full flex items-center justify-between gap-2 px-3 border border-slate-200 rounded-lg text-sm bg-white hover:bg-slate-50 transition-colors"
                    >
                      <span className={`truncate ${selectedVendorId === null ? "text-slate-400" : "text-slate-900"}`}>
                        {selectedVendorId === null ? "All Contractors" : vendors.find(v => v.id === selectedVendorId)?.name ?? "All Contractors"}
                      </span>
                      <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="p-0 w-64" align="start">
                    <Command>
                      <CommandInput placeholder="Search contractor…" />
                      <CommandList>
                        <CommandEmpty>No contractor found.</CommandEmpty>
                        <CommandItem value="all-contractors" onSelect={() => { setSelectedVendorId(null); setVendorPopoverOpen(false); }}>
                          All Contractors
                          {selectedVendorId === null && <Check className="ml-auto h-4 w-4 text-primary" />}
                        </CommandItem>
                        {vendors.map((vendor) => (
                          <CommandItem key={vendor.id} value={vendor.name ?? ""} onSelect={() => { setSelectedVendorId(vendor.id); setVendorPopoverOpen(false); }}>
                            {vendor.name}
                            {selectedVendorId === vendor.id && <Check className="ml-auto h-4 w-4 text-primary" />}
                          </CommandItem>
                        ))}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                </div>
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
                  {filter === "all" ? "No requests yet" : `No ${filter} requests`}
                </h3>
                <p className="text-slate-500 max-w-sm">
                  {filter === "pending"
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
                      <DrawRequestCard dr={item as DrawRequest} isManager={isManager} isOwner={isOwner} showLinkedBadge />
                    ) : kind === "missing" ? (
                      <MissingItemCard req={item as MissingLineItemRequest} isManager={isManager} isOwner={isOwner} showLinkedBadge />
                    ) : (
                      <VendorRequestCard
                        vpr={item as VendorPaymentRequest}
                        linked={(item as VendorPaymentRequest).jobId !== null}
                        onApprove={() => setApprovingVpr(item as VendorPaymentRequest)}
                        onReject={() => setRejectingVpr(item as VendorPaymentRequest)}
                      />
                    )}
                  </motion.div>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Guest link modal and vendor approval modals */}
      <GuestLinkModal open={guestLinkOpen} onClose={() => setGuestLinkOpen(false)} />
      {approvingVpr && <VendorApproveModal vpr={approvingVpr} onClose={() => setApprovingVpr(null)} />}
      {rejectingVpr && <VendorRejectModal vpr={rejectingVpr} onClose={() => setRejectingVpr(null)} />}
    </div>
  );
}
