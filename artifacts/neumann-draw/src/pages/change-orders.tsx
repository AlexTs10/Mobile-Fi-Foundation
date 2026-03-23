import { useState } from "react";
import { Link } from "wouter";
import {
  useChangeOrders,
  useApproveChangeOrder,
  useRejectChangeOrder,
  useOverrideChangeOrder,
  type ChangeOrder,
} from "@/hooks/use-change-orders";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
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

// ─── Approve Modal ────────────────────────────────────────────────────────────
function ApproveModal({
  co,
  changeOrders,
  onClose,
}: {
  co: ChangeOrder;
  changeOrders: ChangeOrder[];
  onClose: () => void;
}) {
  const [explanation, setExplanation] = useState("");
  const approve = useApproveChangeOrder();
  const { toast } = useToast();

  const len = explanation.trim().length;
  const canSubmit = len >= 20;

  // Compute new total authorized: totalBudgeted + already-approved COs + this CO's amount
  const totalBudgeted = parseFloat(co.lineItemTotalBudgeted || "0");
  const alreadyApproved = changeOrders
    .filter((c) => c.lineItemId === co.lineItemId && c.status === "approved" && c.id !== co.id)
    .reduce((sum, c) => sum + parseFloat(c.amountRequested), 0);
  const currentAuthorized = totalBudgeted + alreadyApproved;
  const newAuthorized = currentAuthorized + parseFloat(co.amountRequested);

  const handleApprove = async () => {
    try {
      await approve.mutateAsync({ id: co.id, pmExplanation: explanation.trim() });
      toast({ title: "Change order approved" });
      onClose();
    } catch (err: unknown) {
      toast({
        title: "Approval failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Approve Change Order</DialogTitle>
          <DialogDescription>Review the details below before approving.</DialogDescription>
        </DialogHeader>

        <div className="py-2 space-y-4">
          <div className="bg-slate-50 rounded-lg p-4 text-sm space-y-2 border border-slate-100">
            <div className="flex justify-between">
              <span className="text-slate-500">Job</span>
              <span className="font-medium text-right">{co.jobAddress}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Contractor</span>
              <span className="font-medium">{co.contractorName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Trade</span>
              <span className="font-medium">{co.trade}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Amount requested</span>
              <span className="font-bold text-primary">{formatMoney(co.amountRequested)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 mt-1">
              <span className="text-slate-500">Current authorized</span>
              <span>{formatMoney(currentAuthorized)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 font-medium">New total if approved</span>
              <span className="font-bold text-green-700">{formatMoney(newAuthorized)}</span>
            </div>
          </div>

          <div>
            <Label className="text-sm font-semibold text-slate-700 mb-2 block">
              Explanation — why wasn't this in the original budget?{" "}
              <span className="text-destructive">*</span>
            </Label>
            <Textarea
              placeholder="Explain the reason for approving this change order…"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="min-h-[100px] resize-none"
            />
            <div className="flex justify-between mt-1">
              <span className={`text-xs ${canSubmit ? "text-green-600" : "text-slate-400"}`}>
                {canSubmit ? "✓ Minimum met" : `${20 - len} more characters needed`}
              </span>
              <span className="text-xs text-slate-400">{len} chars</span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={approve.isPending}>
            Cancel
          </Button>
          <Button
            className="bg-green-600 hover:bg-green-700 text-white"
            onClick={handleApprove}
            disabled={!canSubmit || approve.isPending}
          >
            {approve.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Approving…</>
            ) : (
              <><CheckCircle className="w-4 h-4 mr-2" /> Confirm Approve</>
            )}
          </Button>
        </DialogFooter>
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
                      </>
                    )}
                    {isOwner && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={(e) => { e.stopPropagation(); setOverrideOpen(true); }}
                      >
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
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

      {approveOpen && (
        <ApproveModal co={co} changeOrders={allChangeOrders} onClose={() => setApproveOpen(false)} />
      )}
      {rejectOpen && <RejectModal co={co} onClose={() => setRejectOpen(false)} />}
      {overrideOpen && <OverrideModal co={co} onClose={() => setOverrideOpen(false)} />}
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ChangeOrdersList() {
  const { user } = useAuth();
  const { data: changeOrders, isLoading, error } = useChangeOrders();
  const [filter, setFilter] = useState<FilterTab>("pending");

  const isContractor = user?.role === "contractor";
  const isPrivileged = user?.role === "pm" || user?.role === "ops" || user?.role === "owner";
  const isOwner = user?.role === "owner";

  const filtered =
    isPrivileged && filter !== "all"
      ? (changeOrders || []).filter((co) => co.status === filter)
      : (changeOrders || []);

  const pendingCount = (changeOrders || []).filter((co) => co.status === "pending").length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Header */}
        <div className="flex items-start justify-between mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
              Change Orders
            </h1>
            <p className="mt-2 text-slate-600">
              {isContractor
                ? "Track the status of your submitted change orders."
                : "Review and approve or reject pending change orders."}
            </p>
          </div>

          {isContractor && (
            <Link href="/change-orders/new">
              <Button className="shadow-sm flex-shrink-0">
                <Plus className="w-4 h-4 mr-2" />
                Request Change Order
              </Button>
            </Link>
          )}
        </div>

        {/* Filter Tabs — privileged only */}
        {isPrivileged && (
          <div className="flex gap-1 p-1 bg-white border border-slate-200 rounded-xl mb-6 shadow-sm">
            {(["pending", "all", "approved", "rejected"] as FilterTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={[
                  "flex-1 py-2 text-sm font-medium rounded-lg capitalize transition-colors relative",
                  filter === tab
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-slate-500 hover:text-slate-700 hover:bg-slate-50",
                ].join(" ")}
              >
                {tab === "pending" && pendingCount > 0 && filter !== "pending" && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-yellow-400 text-yellow-900 text-[10px] font-bold flex items-center justify-center">
                    {pendingCount}
                  </span>
                )}
                {tab}
              </button>
            ))}
          </div>
        )}

        {/* Content */}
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
              {isContractor ? "No change orders yet" : `No ${filter !== "all" ? filter : ""} change orders`}
            </h3>
            <p className="text-slate-500 max-w-sm">
              {isContractor
                ? "Request a change order from the draw request builder or the button above."
                : "Nothing to review here."}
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
                  isPrivileged={isPrivileged}
                  isOwner={isOwner}
                />
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
