import { useState, useEffect } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { useJob } from "@/hooks/use-jobs";
import { useLineItemBudgets, type LineItemBudget } from "@/hooks/use-draw-requests";
import { useSubmitContractorRequest } from "@/hooks/use-contractor-requests";
import { useCreateMissingLineItemRequest } from "@/hooks/use-missing-line-item-requests";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { ArrowLeft, Loader2, AlertCircle, FilePlus, Send, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

const TRADES = [
  "Concrete", "Framing", "Roofing", "Electrical", "Plumbing", "HVAC",
  "Drywall", "Flooring", "Painting", "Cabinetry", "Tile", "Insulation",
  "Windows", "Doors", "Landscaping", "Cleanup", "Other",
];

const DRAFT_KEY = "neumann_draw_draft";
const CO_RETURN_FLAG = "neumann_co_submitted";

const formatMoney = (n: number | string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

interface LineItemState {
  type: "full" | "custom" | "none";
  customInput: string;
}

// ─── Change Order Modal ────────────────────────────────────────────────────────
function ChangeOrderModal({
  jobId,
  budget,
  onClose,
  onSuccess,
}: {
  jobId: number;
  budget: LineItemBudget;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { toast } = useToast();
  const submit = useSubmitContractorRequest();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");

  const descLen = description.trim().length;
  const amountNum = parseFloat(amount);
  const canSubmit = descLen >= 20 && !isNaN(amountNum) && amountNum > 0 && !submit.isPending;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    try {
      await submit.mutateAsync({
        jobId,
        lineItemId: budget.lineItemId,
        description: description.trim(),
        amountRequested: amountNum,
      });
      toast({
        title: "Request submitted",
        description: "Your request has been submitted for review.",
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      toast({
        title: "Submission failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Request Change Order</DialogTitle>
          <DialogDescription>
            {budget.trade} — {budget.description.slice(0, 50)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold text-slate-700">
                Description <span className="text-destructive">*</span>
              </Label>
              <span className={`text-xs ${descLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
                {descLen >= 20 ? "✓" : `${20 - descLen} more chars needed`}
              </span>
            </div>
            <Textarea
              placeholder="Describe what you need and why…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-[100px] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">
              Amount requested <span className="text-destructive">*</span>
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">$</span>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-7"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={submit.isPending}>Cancel</Button>
          <Button disabled={!canSubmit} onClick={handleSubmit}>
            {submit.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Submitting…</>
            ) : (
              <><Send className="w-4 h-4 mr-2" /> Submit Request</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Missing Line Item Modal ───────────────────────────────────────────────────
function MissingLineItemModal({
  jobId,
  onClose,
}: {
  jobId: number;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const create = useCreateMissingLineItemRequest();
  const [trade, setTrade] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");

  const descLen = description.trim().length;
  const amountNum = parseFloat(amount);
  const canSubmit =
    trade &&
    descLen >= 20 &&
    !isNaN(amountNum) &&
    amountNum > 0 &&
    !create.isPending;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    try {
      await create.mutateAsync({
        jobId,
        trade,
        description: description.trim(),
        quotedAmount: amountNum,
      });
      toast({
        title: "Request submitted",
        description: "Your project manager has been notified and will review your request.",
      });
      onClose();
    } catch (err: unknown) {
      toast({
        title: "Submission failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Report Missing Line Item</DialogTitle>
          <DialogDescription>
            Flag work that should have been in the original scope but wasn't. Your PM will review and add it if approved.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-lg">
          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-amber-700 leading-relaxed">
            Use this only for work missing from the original SOW — not for cost increases on existing items (use Change Order for that).
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">
              Trade / Category <span className="text-destructive">*</span>
            </Label>
            <Select value={trade} onValueChange={setTrade}>
              <SelectTrigger>
                <SelectValue placeholder="Select a trade…" />
              </SelectTrigger>
              <SelectContent>
                {TRADES.map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold text-slate-700">
                Description <span className="text-destructive">*</span>
              </Label>
              <span className={`text-xs ${descLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
                {descLen >= 20 ? "✓" : `${20 - descLen} more chars needed`}
              </span>
            </div>
            <Textarea
              placeholder="Describe the missing work, why it was missed, and how you discovered the gap…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-[100px] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">
              Your Quoted Amount <span className="text-destructive">*</span>
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">$</span>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-7"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={create.isPending}>Cancel</Button>
          <Button disabled={!canSubmit} onClick={handleSubmit}>
            {create.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Submitting…</>
            ) : (
              <><Send className="w-4 h-4 mr-2" /> Submit Request</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function resolveAmount(state: LineItemState, budget: LineItemBudget): number {
  if (state.type === "full") return budget.remaining;
  if (state.type === "custom") {
    const parsed = parseFloat(state.customInput);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function LineItemCard({
  budget,
  state,
  onChange,
  onChangeOrder,
  index,
}: {
  budget: LineItemBudget;
  state: LineItemState;
  onChange: (s: LineItemState) => void;
  onChangeOrder: () => void;
  index: number;
}) {
  const customAmount = parseFloat(state.customInput) || 0;
  const exceedsBalance = state.type === "custom" && customAmount > budget.remaining + 0.01;
  const isFullActive = state.type === "full";
  const isCustomActive = state.type === "custom";
  const isExhausted = budget.remaining <= 0;

  const handleFullAmount = () => {
    if (isFullActive) {
      onChange({ type: "none", customInput: "" });
    } else {
      onChange({ type: "full", customInput: "" });
    }
  };

  const handleCustomChange = (val: string) => {
    onChange({ type: "custom", customInput: val });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.06 }}
    >
      <Card className={`border-slate-200 shadow-sm transition-all ${isFullActive || (isCustomActive && customAmount > 0 && !exceedsBalance) ? "border-primary/30 shadow-primary/5" : ""}`}>
        <CardContent className="p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="font-bold text-slate-900 text-base leading-tight">{budget.trade}</h3>
            <p className="text-sm text-slate-500 mt-0.5 leading-snug">{budget.description}</p>
          </div>

          <div className={`mb-5 inline-flex items-baseline gap-1.5 px-3 py-1.5 rounded-lg ${isExhausted ? "bg-slate-100" : "bg-emerald-50"}`}>
            <span className={`text-xs font-semibold uppercase tracking-wide ${isExhausted ? "text-slate-400" : "text-emerald-700"}`}>Available</span>
            <span className={`text-lg font-bold ${isExhausted ? "text-slate-400" : "text-emerald-700"}`}>{formatMoney(budget.remaining)}</span>
          </div>

          {isExhausted ? (
            <p className="text-sm text-slate-400 italic mb-4">No remaining balance to request.</p>
          ) : (
            <div className="mb-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleFullAmount}
                  className={[
                    "flex-1 px-4 py-3 rounded-xl text-sm font-semibold border-2 transition-all text-center",
                    isFullActive
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50",
                  ].join(" ")}
                >
                  <div className="font-semibold">Request full amount</div>
                  <div className="text-xs opacity-80 mt-0.5 font-normal">{formatMoney(budget.remaining)}</div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (isCustomActive) {
                      onChange({ type: "none", customInput: "" });
                    } else {
                      onChange({ type: "custom", customInput: "" });
                    }
                  }}
                  className={[
                    "flex-1 px-4 py-3 rounded-xl text-sm font-semibold border-2 transition-all text-center",
                    isCustomActive
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50",
                  ].join(" ")}
                >
                  Enter specific amount
                </button>
              </div>

              {isCustomActive && (
                <div className="mt-3 flex flex-col gap-1">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium text-sm select-none">$</span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={state.customInput}
                      autoFocus
                      onChange={(e) => handleCustomChange(e.target.value)}
                      className={[
                        "pl-7 h-11 text-sm font-medium border-2 transition-all w-full",
                        exceedsBalance
                          ? "border-destructive ring-1 ring-destructive/20"
                          : "border-primary ring-1 ring-primary/10",
                      ].join(" ")}
                    />
                  </div>
                  {exceedsBalance && (
                    <p className="text-xs text-destructive font-medium">Exceeds available balance of {formatMoney(budget.remaining)}</p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              className="text-xs text-slate-600 border-slate-200 h-8 hover:bg-slate-50"
              onClick={onChangeOrder}
            >
              <FilePlus className="w-3.5 h-3.5 mr-1.5" />
              Request Change Order
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export default function DrawRequestBuilder() {
  const [, params] = useRoute("/jobs/:id/draw-request/new");
  const jobId = parseInt(params?.id || "0");
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const { data: job, isLoading: jobLoading } = useJob(jobId);
  const { data: budgets, isLoading: budgetLoading } = useLineItemBudgets(jobId);

  const [states, setStates] = useState<Record<number, LineItemState>>({});
  const [modalBudget, setModalBudget] = useState<LineItemBudget | null>(null);
  const [showMissingModal, setShowMissingModal] = useState(false);
  const [workDescription, setWorkDescription] = useState("");

  useEffect(() => {
    if (sessionStorage.getItem(CO_RETURN_FLAG)) {
      sessionStorage.removeItem(CO_RETURN_FLAG);
    }
  }, []);

  const isLoading = jobLoading || budgetLoading;

  const getState = (id: number): LineItemState =>
    states[id] ?? { type: "none", customInput: "" };

  const setItemState = (id: number, s: LineItemState) =>
    setStates((prev) => ({ ...prev, [id]: s }));

  const runningTotal = (budgets || []).reduce((sum, b) => {
    return sum + resolveAmount(getState(b.lineItemId), b);
  }, 0);

  const hasValidAmount = (budgets || []).some((b) => {
    const amt = resolveAmount(getState(b.lineItemId), b);
    const input = getState(b.lineItemId).customInput;
    const exceedsBalance = getState(b.lineItemId).type === "custom" && (parseFloat(input) || 0) > b.remaining + 0.01;
    return amt > 0 && !exceedsBalance;
  });

  const descLen = workDescription.trim().length;
  const canReview = hasValidAmount && descLen >= 20;

  const handleReview = () => {
    if (!job || !budgets) return;

    const selections: Record<number, number> = {};
    for (const b of budgets) {
      const amt = resolveAmount(getState(b.lineItemId), b);
      if (amt > 0) selections[b.lineItemId] = amt;
    }

    const draft = {
      jobId,
      jobAddress: job.address,
      workCompletedDescription: workDescription.trim(),
      selections,
      budgets,
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    setLocation(`/jobs/${jobId}/draw-request/review`);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  if (!job || !budgets) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <div className="p-8 text-center text-red-600">Failed to load job data.</div>
      </div>
    );
  }

  if (budgets.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8">
          <Link href={`/jobs/${jobId}`}>
            <Button variant="ghost" size="sm" className="-ml-2 mb-6 text-slate-600">
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to Job
            </Button>
          </Link>
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <AlertCircle className="w-12 h-12 text-slate-300 mb-4" />
            <h3 className="text-xl font-bold text-slate-900 mb-2">No line items assigned</h3>
            <p className="text-slate-500">You have no line items assigned to you for this job.</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-24">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <Link href={`/jobs/${jobId}`}>
          <Button variant="ghost" size="sm" className="-ml-2 mb-6 text-slate-600 hover:text-slate-900">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Job
          </Button>
        </Link>

        <div className="mb-8">
          <h1 className="text-2xl font-display font-bold text-slate-900">Submit Payment Request</h1>
          <p className="text-slate-500 mt-1">{job.address}</p>
        </div>

        {/* Line item cards */}
        <div className="space-y-4">
          {budgets.map((budget, index) => (
            <LineItemCard
              key={budget.lineItemId}
              budget={budget}
              state={getState(budget.lineItemId)}
              onChange={(s) => setItemState(budget.lineItemId, s)}
              onChangeOrder={() => setModalBudget(budget)}
              index={index}
            />
          ))}
        </div>

        {/* Work description */}
        <div className="mt-6">
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Description of Work Completed <span className="text-red-500">*</span>
          </label>
          <textarea
            value={workDescription}
            onChange={(e) => setWorkDescription(e.target.value)}
            placeholder="Describe the work you've completed in detail…"
            rows={4}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary resize-none"
          />
          <p className={`text-xs mt-1 ${descLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
            {descLen >= 20 ? "✓ Good to go" : `${descLen} / 20 characters minimum`}
          </p>
        </div>

        {/* Running total + submit */}
        <div className="mt-4 space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between shadow-sm">
            <div className="text-sm font-semibold text-slate-500">Total requesting</div>
            <div className="text-2xl font-display font-bold text-primary">{formatMoney(runningTotal)}</div>
          </div>

          <Button
            className="w-full h-12 text-base font-semibold"
            disabled={!canReview}
            onClick={handleReview}
          >
            Review Request →
          </Button>

          {(!hasValidAmount || descLen < 20) && (
            <p className="text-center text-sm text-slate-400">
              {!hasValidAmount
                ? "Choose an amount for at least one line item to continue."
                : "Add a description of work completed (20 chars min) to continue."}
            </p>
          )}

          <div className="pt-2 border-t border-slate-100">
            <Button
              variant="ghost"
              className="w-full text-slate-500 hover:text-slate-700 text-sm"
              onClick={() => setShowMissingModal(true)}
            >
              <AlertTriangle className="w-4 h-4 mr-2 text-amber-500" />
              Missing a line item? Report it here
            </Button>
          </div>
        </div>
      </main>

      {modalBudget && (
        <ChangeOrderModal
          jobId={jobId}
          budget={modalBudget}
          onClose={() => setModalBudget(null)}
          onSuccess={() => {}}
        />
      )}

      {showMissingModal && (
        <MissingLineItemModal
          jobId={jobId}
          onClose={() => setShowMissingModal(false)}
        />
      )}
    </div>
  );
}
