import { useState, useEffect } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { useJob } from "@/hooks/use-jobs";
import { useLineItemBudgets, type LineItemBudget } from "@/hooks/use-draw-requests";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Loader2, FileText, AlertCircle, FilePlus, DollarSign } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

const PERCENTS = [0, 20, 40, 60, 80, 100];
const DRAFT_KEY = "neumann_draw_draft";
const CO_RETURN_FLAG = "neumann_co_submitted";

const formatMoney = (n: number | string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

type SelectionMode = "percent" | "amount";

interface LineItemSelection {
  mode: SelectionMode;
  value: number; // percent (0-100) or dollar amount
}

function PercentSelector({
  budget,
  selected,
  onSelect,
}: {
  budget: LineItemBudget;
  selected: number;
  onSelect: (pct: number) => void;
}) {
  const { toast } = useToast();

  return (
    <div className="flex gap-2 flex-wrap">
      {PERCENTS.map((pct) => {
        const wouldDraw = budget.totalAuthorized * (pct / 100);
        const wouldTotal = budget.totalDrawn + wouldDraw;
        const disabled = pct > 0 && wouldTotal > budget.totalAuthorized + 0.01;
        const isSelected = selected === pct;

        return (
          <button
            key={pct}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(pct)}
            className={[
              "w-16 h-11 rounded-xl text-sm font-bold border-2 transition-all",
              isSelected
                ? "bg-primary text-primary-foreground border-primary shadow-md scale-105"
                : disabled
                ? "bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed"
                : "bg-white text-slate-700 border-slate-200 hover:border-primary/50 hover:bg-primary/5 cursor-pointer",
            ].join(" ")}
          >
            {pct}%
          </button>
        );
      })}
    </div>
  );
}

export default function DrawRequestBuilder() {
  const [, params] = useRoute("/jobs/:id/draw-request/new");
  const jobId = parseInt(params?.id || "0");
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();

  const { data: job, isLoading: jobLoading } = useJob(jobId);
  const { data: budgets, isLoading: budgetLoading } = useLineItemBudgets(jobId);

  const [selections, setSelections] = useState<Record<number, LineItemSelection>>({});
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

  const runningTotal = (budgets || []).reduce((sum, b) => {
    const sel = selections[b.lineItemId];
    if (!sel) return sum;
    if (sel.mode === "percent") {
      return sum + b.totalAuthorized * (sel.value / 100);
    } else {
      return sum + sel.value;
    }
  }, 0);

  const hasNonZero = Object.values(selections).some((s) => s && s.value > 0);
  const canReview = hasNonZero && description.trim().length > 0;

  const handleReview = () => {
    if (!job || !budgets) return;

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

        <div className="space-y-4">
          {budgets.map((budget, index) => {
            const sel = selections[budget.lineItemId];
            const mode = sel?.mode ?? "percent";
            const value = sel?.value ?? 0;
            const selectedDollar = mode === "percent" ? budget.totalAuthorized * (value / 100) : value;

            return (
              <motion.div
                key={budget.lineItemId}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: index * 0.06 }}
              >
                <Card className="border-slate-200 shadow-sm">
                  <CardContent className="p-5 sm:p-6">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-5">
                      <div>
                        <h3 className="font-bold text-slate-900 text-base">{budget.trade}</h3>
                        <p className="text-sm text-slate-500 mt-0.5">{budget.description}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-0.5">Authorized</div>
                        <div className="font-bold text-slate-900">{formatMoney(budget.totalAuthorized)}</div>
                      </div>
                    </div>

                    {/* 5-row budget breakdown */}
                    <div className="mb-5 divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden text-sm">
                      <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50">
                        <span className="text-slate-500">Original budget</span>
                        <span className="font-medium text-slate-800">{formatMoney(budget.totalBudgeted)}</span>
                      </div>
                      <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50">
                        <span className="text-slate-500">Approved change orders</span>
                        <span className="font-medium text-slate-800">+{formatMoney(budget.approvedChangeOrderTotal)}</span>
                      </div>
                      <div className="flex justify-between items-center px-4 py-2.5 bg-white">
                        <span className="font-semibold text-slate-700">Total authorized</span>
                        <span className="font-bold text-slate-900">{formatMoney(budget.totalAuthorized)}</span>
                      </div>
                      <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50">
                        <span className="text-slate-500">Drawn to date</span>
                        <span className="font-medium text-slate-700">
                          {formatMoney(budget.totalDrawn)}
                          <span className="text-slate-400 text-xs ml-1.5">({budget.percentDrawn.toFixed(0)}%)</span>
                        </span>
                      </div>
                      <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50">
                        <span className="text-slate-500">Remaining</span>
                        <span className={`font-semibold ${budget.remaining <= 0 ? "text-red-600" : "text-green-600"}`}>
                          {formatMoney(budget.remaining)}
                        </span>
                      </div>
                    </div>

                    {/* Request amount display and mode toggle */}
                    <div className="mb-5 flex flex-col gap-3">
                      {selectedDollar > 0 && (
                        <div className="flex justify-between items-center px-4 py-2.5 bg-primary/5 border border-primary/10 rounded-xl text-sm">
                          <span className="text-slate-500 font-medium">Requesting in this draw</span>
                          <span className="font-bold text-primary">{formatMoney(selectedDollar)}</span>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelections((prev) => ({
                              ...prev,
                              [budget.lineItemId]: { mode: "percent", value: mode === "percent" ? value : 0 },
                            }))
                          }
                          className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium border transition-all ${
                            mode === "percent"
                              ? "bg-slate-800 text-white border-slate-800"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          By %
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSelections((prev) => ({
                              ...prev,
                              [budget.lineItemId]: { mode: "amount", value: mode === "amount" ? value : 0 },
                            }))
                          }
                          className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium border transition-all ${
                            mode === "amount"
                              ? "bg-slate-800 text-white border-slate-800"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <DollarSign className="w-3 h-3 inline mr-1" /> By Amount
                        </button>
                      </div>
                    </div>

                    {/* Selector based on mode */}
                    {mode === "percent" ? (
                      <PercentSelector
                        budget={budget}
                        selected={value}
                        onSelect={(pct) =>
                          setSelections((prev) => ({
                            ...prev,
                            [budget.lineItemId]: { mode: "percent", value: pct },
                          }))
                        }
                      />
                    ) : (
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider">
                          Amount to request
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium">$</span>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            max={budget.remaining}
                            value={value || ""}
                            onChange={(e) => {
                              const amt = parseFloat(e.target.value) || 0;
                              setSelections((prev) => ({
                                ...prev,
                                [budget.lineItemId]: { mode: "amount", value: Math.min(amt, budget.remaining) },
                              }));
                            }}
                            placeholder="0.00"
                            className="pl-7"
                          />
                        </div>
                        <p className="text-xs text-slate-500">
                          Max available: {formatMoney(budget.remaining)}
                        </p>
                      </div>
                    )}

                    <div className="mt-4 pt-4 border-t border-slate-100">
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs text-slate-600 border-slate-200 h-8 hover:bg-slate-50"
                        onClick={() => {
                          const returnTo = encodeURIComponent(`/jobs/${jobId}/draw-request/new`);
                          const tradePart = encodeURIComponent(budget.trade);
                          setLocation(
                            `/change-orders/new?jobId=${jobId}&lineItemId=${budget.lineItemId}&trade=${tradePart}&returnTo=${returnTo}`
                          );
                        }}
                      >
                        <FilePlus className="w-3.5 h-3.5 mr-1.5" />
                        Request Change Order
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>

        {/* Description + Total + Submit */}
        <div className="mt-8 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Describe work completed <span className="text-destructive">*</span>
            </label>
            <Textarea
              placeholder="Describe the work that has been completed for this payment request…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-[120px] resize-none"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-500">Total request amount</div>
              <div className="text-2xl font-display font-bold text-primary">{formatMoney(runningTotal)}</div>
            </div>
            <div className="flex items-center gap-1.5 text-slate-400">
              <FileText className="w-4 h-4" />
              <span className="text-sm font-medium">
                {Object.values(selections).filter((p) => p > 0).length} line item(s)
              </span>
            </div>
          </div>

          <Button
            className="w-full h-12 text-base font-semibold"
            disabled={!canReview}
            onClick={handleReview}
          >
            Review Request →
          </Button>

          {!hasNonZero && (
            <p className="text-center text-sm text-slate-400">
              Select a percentage or amount for at least one line item to continue.
            </p>
          )}
          {hasNonZero && !description.trim() && (
            <p className="text-center text-sm text-slate-400">
              Add a work description to continue.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
