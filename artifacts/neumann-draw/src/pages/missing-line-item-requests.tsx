import { useState } from "react";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  useMissingLineItemRequests,
  useApproveMissingLineItemRequest,
  useRejectMissingLineItemRequest,
  type MissingLineItemRequest,
} from "@/hooks/use-missing-line-item-requests";
import {
  Loader2,
  CheckCircle,
  XCircle,
  AlertTriangle,
  MapPin,
  FileText,
  Clock,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type FilterTab = "pending" | "all" | "approved" | "rejected";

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
function ApproveModal({ req, onClose }: { req: MissingLineItemRequest; onClose: () => void }) {
  const [pmAdjustedAmount, setPmAdjustedAmount] = useState(req.quotedAmount);
  const [unit, setUnit] = useState("lot");
  const [quantity, setQuantity] = useState("1");
  const [pricePerUnit, setPricePerUnit] = useState(req.quotedAmount);
  const approve = useApproveMissingLineItemRequest();
  const { toast } = useToast();

  const qty = parseFloat(quantity) || 0;
  const ppu = parseFloat(pricePerUnit) || 0;
  const lineTotal = (qty * ppu).toFixed(2);
  const quotedNum = parseFloat(req.quotedAmount);
  const adjustedNum = parseFloat(pmAdjustedAmount) || 0;
  const adjustedDiff = adjustedNum - quotedNum;

  const canSubmit = unit.trim() && qty > 0 && ppu > 0;

  const handleApprove = async () => {
    try {
      await approve.mutateAsync({
        id: req.id,
        pmAdjustedAmount: adjustedNum !== quotedNum ? adjustedNum : undefined,
        unit: unit.trim(),
        quantity: qty,
        pricePerUnit: ppu,
      });
      toast({ title: "Request approved", description: "Line item added to the job." });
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
          <DialogTitle>Approve Missing Line Item</DialogTitle>
          <DialogDescription>
            Approving will create a new line item on this job tagged as missing from SOW.
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 space-y-4">
          <div className="bg-slate-50 rounded-lg p-4 text-sm space-y-2 border border-slate-100">
            <div className="flex justify-between">
              <span className="text-slate-500">Job</span>
              <span className="font-medium text-right max-w-[60%]">{req.jobAddress}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Contractor</span>
              <span className="font-medium">{req.contractorName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Contractor's quote</span>
              <span className="font-bold text-primary">{formatMoney(req.quotedAmount)}</span>
            </div>
            <div className="pt-1 border-t border-slate-200">
              <div className="text-slate-500 text-xs mb-1">Work description</div>
              <p className="text-slate-700 leading-snug">{req.description}</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label>PM-Adjusted Amount (optional)</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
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

          <div className="border-t pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Line Item Pricing Breakdown
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Quantity</Label>
                <Input
                  type="number"
                  step="any"
                  min="0.01"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Unit</Label>
                <Input
                  placeholder="lot, sqft…"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Price/Unit</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={pricePerUnit}
                  onChange={(e) => setPricePerUnit(e.target.value)}
                />
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-2">
              Line total: <strong>{formatMoney(lineTotal)}</strong>
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={approve.isPending}>Cancel</Button>
          <Button
            className="bg-green-600 hover:bg-green-700 text-white"
            onClick={handleApprove}
            disabled={!canSubmit || approve.isPending}
          >
            {approve.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Approving…</>
            ) : (
              <><CheckCircle className="w-4 h-4 mr-2" /> Approve & Create Line Item</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Reject Modal ─────────────────────────────────────────────────────────────
function RejectModal({ req, onClose }: { req: MissingLineItemRequest; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const reject = useRejectMissingLineItemRequest();
  const { toast } = useToast();

  const handleReject = async () => {
    try {
      await reject.mutateAsync({ id: req.id, reason: reason.trim() || undefined });
      toast({ title: "Request rejected" });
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
          <DialogTitle>Reject Request</DialogTitle>
          <DialogDescription>
            Rejecting {formatMoney(req.quotedAmount)} from {req.contractorName}:{" "}
            "{req.description.slice(0, 80)}{req.description.length > 80 ? "…" : ""}"
          </DialogDescription>
        </DialogHeader>
        <div className="py-2">
          <Label className="text-sm font-semibold text-slate-700 mb-2 block">
            Reason (optional)
          </Label>
          <Textarea
            placeholder="Briefly explain why this is being rejected…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-[90px] resize-none"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={reject.isPending}>Cancel</Button>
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

// ─── Request Row ──────────────────────────────────────────────────────────────
function RequestRow({ req }: { req: MissingLineItemRequest }) {
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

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
                  className={`${STATUS_COLORS[req.status]} border capitalize text-xs font-medium`}
                >
                  {req.status}
                </Badge>
                <span className="text-xs text-slate-400">{formatDate(req.createdAt)}</span>
              </div>
              <div className="flex items-start gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                <span className="font-semibold text-slate-900 text-sm">{req.jobAddress}</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 ml-5">
                {req.contractorName}
              </p>
              <p className="text-xs text-slate-400 mt-0.5 ml-5 line-clamp-1">
                {req.description}
              </p>
            </div>

            <div className="text-right flex-shrink-0">
              <span className="text-lg font-display font-bold text-slate-900">
                {formatMoney(req.quotedAmount)}
              </span>
              {req.pmAdjustedAmount && req.pmAdjustedAmount !== req.quotedAmount && (
                <div className="text-xs text-emerald-600 font-medium">
                  PM: {formatMoney(req.pmAdjustedAmount)}
                </div>
              )}
            </div>
          </button>

          {expanded && (
            <div className="border-t border-slate-100 px-5 py-4 space-y-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Description
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{req.description}</p>
              </div>
              {req.reason && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    PM Reason
                  </div>
                  <p className="text-sm text-slate-600 italic">"{req.reason}"</p>
                </div>
              )}
              {req.status === "pending" && (
                <div className="flex gap-2 pt-2">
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
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {approveOpen && <ApproveModal req={req} onClose={() => setApproveOpen(false)} />}
      {rejectOpen && <RejectModal req={req} onClose={() => setRejectOpen(false)} />}
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function MissingLineItemRequests() {
  const { data: requests, isLoading, error } = useMissingLineItemRequests();
  const [filter, setFilter] = useState<FilterTab>("pending");

  const pendingCount = (requests || []).filter((r) => r.status === "pending").length;

  const filtered =
    filter === "all"
      ? (requests || [])
      : (requests || []).filter((r) => r.status === filter);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <AlertTriangle className="w-6 h-6 text-amber-500" />
            <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
              Missing Line Items
            </h1>
          </div>
          <p className="text-slate-600">
            Review contractor requests for items that were missing from the original SOW.
          </p>
        </div>

        {/* Filter Tabs */}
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

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
            <p>Loading requests…</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
            Failed to load requests.
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            {filter === "pending" ? (
              <>
                <Clock className="w-12 h-12 text-slate-300 mb-4" />
                <h3 className="text-xl font-bold text-slate-900 mb-2">No pending requests</h3>
                <p className="text-slate-500 max-w-sm">
                  All missing line item requests have been reviewed.
                </p>
              </>
            ) : (
              <>
                <FileText className="w-12 h-12 text-slate-300 mb-4" />
                <h3 className="text-xl font-bold text-slate-900 mb-2">No {filter} requests</h3>
                <p className="text-slate-500">Nothing here yet.</p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((req) => (
              <RequestRow key={req.id} req={req} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
