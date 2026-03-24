import { useState, useEffect } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { useJob } from "@/hooks/use-jobs";
import { useLineItemBudgets, type LineItemBudget } from "@/hooks/use-draw-requests";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Loader2, AlertCircle, FilePlus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

const DRAFT_KEY = "neumann_draw_draft";
const CO_RETURN_FLAG = "neumann_co_submitted";

const formatMoney = (n: number | string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

interface LineItemState {
  type: "full" | "custom" | "none";
  customInput: string;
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
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (sessionStorage.getItem(CO_RETURN_FLAG)) {
      sessionStorage.removeItem(CO_RETURN_FLAG);
      toast({
        title: "Change order submitted",
        description: "Once approved you can include this amount in a payment request.",
      });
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

  const descriptionValid = description.trim().length >= 20;
  const canReview = hasValidAmount && descriptionValid;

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
      workCompletedDescription: description.trim(),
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

        {/* Work description — first step */}
        <div className="mb-6">
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Describe the work completed <span className="text-destructive">*</span>
          </label>
          <Textarea
            placeholder="Describe the work that has been completed for this payment request…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="min-h-[120px] resize-none"
          />
          {description.trim().length > 0 && description.trim().length < 20 && (
            <p className="text-xs text-slate-400 mt-1.5">
              {20 - description.trim().length} more character{20 - description.trim().length !== 1 ? "s" : ""} required
            </p>
          )}
        </div>

        {/* Line item cards */}
        <div className="space-y-4">
          {budgets.map((budget, index) => (
            <LineItemCard
              key={budget.lineItemId}
              budget={budget}
              state={getState(budget.lineItemId)}
              onChange={(s) => setItemState(budget.lineItemId, s)}
              onChangeOrder={() => {
                const returnTo = encodeURIComponent(`/jobs/${jobId}/draw-request/new`);
                const tradePart = encodeURIComponent(budget.trade);
                setLocation(
                  `/change-orders/new?jobId=${jobId}&lineItemId=${budget.lineItemId}&trade=${tradePart}&returnTo=${returnTo}`
                );
              }}
              index={index}
            />
          ))}
        </div>

        {/* Running total + submit */}
        <div className="mt-6 space-y-3">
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

          {!hasValidAmount && (
            <p className="text-center text-sm text-slate-400">
              Choose an amount for at least one line item to continue.
            </p>
          )}
          {hasValidAmount && !descriptionValid && (
            <p className="text-center text-sm text-slate-400">
              Work description must be at least 20 characters.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
