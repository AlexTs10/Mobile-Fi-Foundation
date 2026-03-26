import { useState } from "react";
import { Link } from "wouter";
import {
  useChangeOrders,
  useApproveChangeOrder,
  useRejectChangeOrder,
  useOverrideChangeOrder,
  useCreateChangeOrder,
  type ChangeOrder,
} from "@/hooks/use-change-orders";
import { useAuth } from "@/hooks/use-auth";
import { useJobs, useJob } from "@/hooks/use-jobs";
import { useContractors } from "@/hooks/use-contractors";
import {
  useContractorRequests,
  useClassifyContractorRequest,
  type ContractorRequest,
} from "@/hooks/use-contractor-requests";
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
  UserCog,
  ShieldAlert,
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
  const [rootCauseCategory, setRootCauseCategory] = useState("");
  const approve = useApproveChangeOrder();
  const { toast } = useToast();

  const len = explanation.trim().length;
  const canSubmit = len >= 20 && rootCauseCategory !== "";

  // Compute new total authorized: totalBudgeted + already-approved COs + this CO's amount
  const totalBudgeted = parseFloat(co.lineItemTotalBudgeted || "0");
  const alreadyApproved = changeOrders
    .filter((c) => c.lineItemId === co.lineItemId && c.status === "approved" && c.id !== co.id)
    .reduce((sum, c) => sum + parseFloat(c.amountRequested), 0);
  const currentAuthorized = totalBudgeted + alreadyApproved;
  const newAuthorized = currentAuthorized + parseFloat(co.amountRequested);

  const handleApprove = async () => {
    try {
      await approve.mutateAsync({ id: co.id, pmExplanation: explanation.trim(), rootCauseCategory });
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
              Root Cause Category <span className="text-destructive">*</span>
            </Label>
            <Select value={rootCauseCategory} onValueChange={setRootCauseCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Select root cause…" />
              </SelectTrigger>
              <SelectContent>
                {ROOT_CAUSE_CATEGORIES.map(rc => (
                  <SelectItem key={rc.value} value={rc.value}>{rc.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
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
              <span className={`text-xs ${len >= 20 ? "text-green-600" : "text-slate-400"}`}>
                {len >= 20 ? "✓ Minimum met" : `${20 - len} more characters needed`}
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
  const matched = (budgets || []).filter((b) => b.trade.toLowerCase().trim() === tradeNorm);
  const rest = (budgets || []).filter((b) => b.trade.toLowerCase().trim() !== tradeNorm);

  return (
    <Select value={value} onValueChange={onChange} disabled={isLoading || !budgets}>
      <SelectTrigger>
        <SelectValue placeholder={isLoading ? "Loading line items…" : "Select a line item…"} />
      </SelectTrigger>
      <SelectContent>
        {filterTrade && matched.length > 0 && (
          <>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {filterTrade} (matching trade)
            </div>
            {matched.map((b) => (
              <SelectItem key={b.lineItemId} value={b.lineItemId.toString()}>
                {b.trade} — {b.description.slice(0, 40)}
              </SelectItem>
            ))}
            {rest.length > 0 && (
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-t mt-1 pt-2">
                Other Trades
              </div>
            )}
          </>
        )}
        {(filterTrade ? rest : (budgets || [])).map((b) => (
          <SelectItem key={b.lineItemId} value={b.lineItemId.toString()}>
            {b.trade} — {b.description.slice(0, 40)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type ClassifyAction = "change_order" | "missing_line_item" | "reject";

function ClassifyModal({
  cr,
  onClose,
}: {
  cr: ContractorRequest;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const classify = useClassifyContractorRequest();

  const [action, setAction] = useState<ClassifyAction | "">("");
  const [lineItemId, setLineItemId] = useState(cr.lineItemId?.toString() || "");
  const [trade, setTrade] = useState(cr.trade || cr.lineItemTrade || "");
  const [explanation, setExplanation] = useState("");
  const [adjustedAmount, setAdjustedAmount] = useState("");

  const requestTrade = cr.trade || cr.lineItemTrade || null;

  const canSubmit = (() => {
    if (!action || classify.isPending) return false;
    if (action === "change_order") return !!lineItemId;
    if (action === "missing_line_item") return trade.trim().length >= 2;
    return true;
  })();

  const handleSubmit = async () => {
    if (!action || !canSubmit) return;
    try {
      await classify.mutateAsync({
        id: cr.id,
        action: action as ClassifyAction,
        lineItemId: action === "change_order" ? parseInt(lineItemId) : null,
        trade: action !== "change_order" ? trade.trim() : undefined,
        pmExplanation: explanation.trim() || undefined,
        pmAdjustedAmount:
          action === "missing_line_item" && adjustedAmount
            ? parseFloat(adjustedAmount)
            : undefined,
      });
      toast({
        title:
          action === "reject"
            ? "Request rejected"
            : action === "change_order"
            ? "Classified as change order"
            : "Classified as missing line item",
        description: "Request has been processed.",
      });
      onClose();
    } catch (err: unknown) {
      toast({
        title: "Classification failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Classify Request</DialogTitle>
          <DialogDescription>
            Review this contractor request and decide how to handle it.
          </DialogDescription>
        </DialogHeader>

        {/* Trade badge — shown prominently */}
        {requestTrade && (
          <div className="flex items-center gap-2 px-3 py-2.5 bg-primary/5 border border-primary/20 rounded-lg">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Trade</span>
            <span className="ml-auto text-sm font-bold text-primary px-3 py-1 bg-primary/10 rounded-full">
              {requestTrade}
            </span>
          </div>
        )}

        {/* Request summary */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs uppercase tracking-wide font-semibold">Contractor</span>
            <span className="font-medium text-slate-900">{cr.contractorName}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs uppercase tracking-wide font-semibold">Job</span>
            <span className="text-slate-700 text-right max-w-[60%]">{cr.jobAddress}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs uppercase tracking-wide font-semibold">Amount</span>
            <span className="font-bold text-slate-900">{formatMoney(cr.amountRequested)}</span>
          </div>
          <div className="pt-1 border-t border-slate-200">
            <p className="text-slate-600 leading-snug">{cr.description}</p>
          </div>
        </div>

        {/* Classification options */}
        <div className="space-y-2">
          <Label className="text-sm font-semibold text-slate-700">How should this be handled?</Label>
          <div className="grid grid-cols-1 gap-2">
            {(
              [
                { value: "change_order", label: "Change Order", desc: "Approve as a change to an existing line item" },
                { value: "missing_line_item", label: "Missing Line Item", desc: "Add to the SOW as a new line item" },
                { value: "reject", label: "Reject", desc: "Deny this request" },
              ] as { value: ClassifyAction; label: string; desc: string }[]
            ).map((opt) => (
              <button
                key={opt.value}
                onClick={() => setAction(opt.value)}
                className={[
                  "text-left px-4 py-3 rounded-lg border-2 transition-all",
                  action === opt.value
                    ? opt.value === "reject"
                      ? "border-red-500 bg-red-50"
                      : "border-primary bg-primary/5"
                    : "border-slate-200 hover:border-slate-300 bg-white",
                ].join(" ")}
              >
                <div className="font-semibold text-sm text-slate-900">{opt.label}</div>
                <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Conditional fields */}
        {action === "change_order" && (
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">
              Line Item <span className="text-destructive">*</span>
            </Label>
            <LineItemPicker jobId={cr.jobId} value={lineItemId} onChange={setLineItemId} filterTrade={requestTrade} />
          </div>
        )}

        {action === "missing_line_item" && (
          <>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">
                Trade / Category <span className="text-destructive">*</span>
              </Label>
              <Input
                placeholder="e.g. Electrical, Plumbing, HVAC…"
                value={trade}
                onChange={(e) => setTrade(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">
                PM Adjusted Amount <span className="text-slate-400 font-normal">(optional)</span>
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">$</span>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder={formatMoney(cr.amountRequested).replace("$", "")}
                  value={adjustedAmount}
                  onChange={(e) => setAdjustedAmount(e.target.value)}
                  className="pl-7"
                />
              </div>
              <p className="text-xs text-slate-400">Leave blank to use contractor's requested amount.</p>
            </div>
          </>
        )}

        {action && (
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">
              Notes / Explanation{" "}
              <span className="text-slate-400 font-normal">(optional)</span>
            </Label>
            <Textarea
              placeholder={
                action === "reject"
                  ? "Reason for rejection…"
                  : "Any notes for the contractor…"
              }
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="min-h-[80px] resize-none"
            />
          </div>
        )}

        <DialogFooter className="gap-2 flex-wrap">
          <Button variant="outline" onClick={onClose} disabled={classify.isPending}>
            Cancel
          </Button>
          <Button
            disabled={!canSubmit}
            variant={action === "reject" ? "destructive" : "default"}
            onClick={handleSubmit}
          >
            {classify.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing…</>
            ) : action === "reject" ? (
              "Reject Request"
            ) : action === "change_order" ? (
              "Create Change Order"
            ) : action === "missing_line_item" ? (
              "Add to SOW"
            ) : (
              "Confirm"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Unclassified Request Card ────────────────────────────────────────────────
function UnclassifiedRequestCard({ cr }: { cr: ContractorRequest }) {
  const [classifyOpen, setClassifyOpen] = useState(false);

  return (
    <>
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <div className="flex items-start gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <Badge
                  variant="outline"
                  className="bg-yellow-100 text-yellow-800 border-yellow-200 capitalize text-xs font-medium"
                >
                  Pending
                </Badge>
                {(cr.trade || cr.lineItemTrade) && (
                  <span className="text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                    {cr.trade || cr.lineItemTrade}
                  </span>
                )}
                <span className="text-xs text-slate-400">{formatDate(cr.createdAt)}</span>
                <span className="text-xs text-slate-500 font-medium">{cr.contractorName}</span>
                {cr.contractorCompany && (
                  <span className="text-xs text-slate-400">· {cr.contractorCompany}</span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mb-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                <span className="text-xs text-slate-500 truncate">{cr.jobAddress}</span>
              </div>
              <p className="text-sm text-slate-700 leading-snug mt-1">{cr.description}</p>
            </div>
            <div className="flex-shrink-0 text-right">
              <div className="text-lg font-display font-bold text-slate-900 mb-2">
                {formatMoney(cr.amountRequested)}
              </div>
              <Button
                size="sm"
                className="text-xs h-8"
                onClick={() => setClassifyOpen(true)}
              >
                <UserCog className="w-3.5 h-3.5 mr-1.5" />
                Classify
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {classifyOpen && (
        <ClassifyModal cr={cr} onClose={() => setClassifyOpen(false)} />
      )}
    </>
  );
}

// ─── Unclassified Requests List ───────────────────────────────────────────────
function UnclassifiedRequestsList() {
  const { data: allRequests, isLoading, error } = useContractorRequests();
  const pending = (allRequests || []).filter((cr) => cr.status === "pending");

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
        <p>Loading requests…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
        Failed to load contractor requests.
      </div>
    );
  }

  if (pending.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <CheckCircle className="w-12 h-12 text-green-200 mb-4" />
        <h3 className="text-xl font-bold text-slate-900 mb-2">All caught up</h3>
        <p className="text-slate-500 max-w-sm">
          No pending contractor requests to review.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pending.map((cr, i) => (
        <motion.div
          key={cr.id}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: i * 0.04 }}
        >
          <UnclassifiedRequestCard cr={cr} />
        </motion.div>
      ))}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
type PageTab = "change-orders" | "unclassified";

export default function ChangeOrdersList() {
  const { user } = useAuth();
  const { data: changeOrders, isLoading, error } = useChangeOrders();
  const { data: contractorRequests } = useContractorRequests();
  const [filter, setFilter] = useState<FilterTab>("pending");
  const [pageTab, setPageTab] = useState<PageTab>("change-orders");

  const isContractor = user?.role === "contractor";
  const isPrivileged = user?.role === "pm" || user?.role === "ops" || user?.role === "owner";
  const isOwner = user?.role === "owner";

  const filtered =
    isPrivileged && filter !== "all"
      ? (changeOrders || []).filter((co) => co.status === filter)
      : (changeOrders || []);

  const pendingCount = (changeOrders || []).filter((co) => co.status === "pending").length;
  const unclassifiedCount = (contractorRequests || []).filter((cr) => cr.status === "pending").length;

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

        {/* Top-level page tabs — privileged only */}
        {isPrivileged && (
          <div className="flex gap-1 p-1 bg-slate-100 rounded-xl mb-6">
            {(
              [
                { value: "change-orders", label: "Change Orders", count: pendingCount },
                { value: "unclassified", label: "Unclassified Requests", count: unclassifiedCount },
              ] as { value: PageTab; label: string; count: number }[]
            ).map((t) => (
              <button
                key={t.value}
                onClick={() => setPageTab(t.value)}
                className={[
                  "relative flex-1 py-2 px-3 rounded-lg text-sm font-semibold transition-all",
                  pageTab === t.value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700",
                ].join(" ")}
              >
                {t.label}
                {t.count > 0 && pageTab !== t.value && (
                  <span className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-yellow-400 text-yellow-900 text-[10px] font-bold">
                    {t.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        <AnimatePresence mode="wait">
          {pageTab === "unclassified" && isPrivileged ? (
            <motion.div key="unclassified" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <UnclassifiedRequestsList />
            </motion.div>
          ) : (
            <motion.div key="change-orders" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {/* Filter Tabs — privileged only */}
              {isPrivileged && (
                <div className="flex gap-1 p-1 bg-white border border-slate-200 rounded-xl mb-6 shadow-sm">
                  {(["pending", "all", "approved", "rejected"] as FilterTab[]).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setFilter(tab)}
                      className={[
                        "flex-1 py-2 min-h-[44px] text-sm font-medium rounded-lg capitalize transition-colors relative",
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
                      ? "Request a change order from the payment request builder or the button above."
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
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
