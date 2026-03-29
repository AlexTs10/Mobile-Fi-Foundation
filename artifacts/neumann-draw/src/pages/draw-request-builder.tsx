import { useState } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { useJob } from "@/hooks/use-jobs";
import { useLineItemBudgets, type LineItemBudget } from "@/hooks/use-draw-requests";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Loader2, AlertCircle, PlusCircle, ChevronDown, ChevronRight, Clock } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const DRAFT_KEY = "neumann_draw_draft";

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
  index,
}: {
  budget: LineItemBudget;
  state: LineItemState;
  onChange: (s: LineItemState) => void;
  index: number;
}) {
  const customAmount = parseFloat(state.customInput) || 0;
  const exceedsBalance = state.type === "custom" && customAmount > budget.remaining + 0.01;
  const isFullActive = state.type === "full";
  const isCustomActive = state.type === "custom";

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
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: index * 0.04 }}
    >
      <Card className={`border-slate-200 shadow-sm transition-all ${isFullActive || (isCustomActive && customAmount > 0 && !exceedsBalance) ? "border-primary/30 shadow-primary/5" : ""}`}>
        <CardContent className="p-4 sm:p-5">
          <div className="mb-3">
            <h3 className="font-bold text-slate-900 text-sm leading-tight">{budget.trade}</h3>
            {budget.description && (
              <p className="text-xs text-slate-400 mt-0.5 leading-snug">{budget.description}</p>
            )}
          </div>

          <div className="mb-4 inline-flex items-baseline gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50">
            <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Available</span>
            <span className="text-base font-bold text-emerald-700">{formatMoney(budget.remaining)}</span>
          </div>

          <div className="mb-1">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleFullAmount}
                className={[
                  "flex-1 px-3 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all text-center",
                  isFullActive
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50",
                ].join(" ")}
              >
                <div className="font-semibold text-xs">Request full amount</div>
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
                  "flex-1 px-3 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all text-center",
                  isCustomActive
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50",
                ].join(" ")}
              >
                <span className="text-xs">Enter specific amount</span>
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
        </CardContent>
      </Card>
    </motion.div>
  );
}

function FullyDrawnRow({ budget }: { budget: LineItemBudget }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 px-1">
      <div className="min-w-0">
        <p className="font-semibold text-slate-500 text-sm leading-tight truncate">{budget.trade}</p>
        {budget.description && (
          <p className="text-xs text-slate-400 mt-0.5 leading-snug">{budget.description}</p>
        )}
      </div>
      <span className="shrink-0 text-xs font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full whitespace-nowrap">
        Fully drawn
      </span>
    </div>
  );
}

function PendingRow({ budget }: { budget: LineItemBudget }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 px-3 bg-amber-50 rounded-xl border border-amber-200">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-slate-700 text-sm leading-tight truncate">{budget.trade}</p>
        {budget.description && (
          <p className="text-xs text-slate-500 mt-0.5 leading-snug">{budget.description}</p>
        )}
        <p className="text-xs text-amber-700 font-medium mt-1">
          {formatMoney(budget.pendingAmount)} under review
        </p>
      </div>
      <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full whitespace-nowrap">
        <Clock className="w-3 h-3" /> Pending
      </span>
    </div>
  );
}

interface TradeGroup {
  key: string;
  parentTrade: string;
  items: LineItemBudget[];
}

function buildTradeGroups(budgets: LineItemBudget[]): TradeGroup[] {
  const groupMap = new Map<string, TradeGroup>();
  for (const b of budgets) {
    // Parentless leaves group by their own trade name so they share a header
    const key = b.parentLineItemId != null ? String(b.parentLineItemId) : `__trade__${b.trade}`;
    const label = b.parentTrade ?? b.trade;
    if (!groupMap.has(key)) {
      groupMap.set(key, { key, parentTrade: label, items: [] });
    }
    groupMap.get(key)!.items.push(b);
  }
  return Array.from(groupMap.values());
}

function TradeGroupSection({
  group,
  getState,
  setItemState,
  groupIndex,
}: {
  group: TradeGroup;
  getState: (id: number) => LineItemState;
  setItemState: (id: number, s: LineItemState) => void;
  groupIndex: number;
}) {
  const pendingItems = group.items.filter((b) => (b.pendingAmount ?? 0) > 0);
  const pendingIds = new Set(pendingItems.map((b) => b.lineItemId));
  const activeItems = group.items.filter((b) => b.remaining > 0 && !pendingIds.has(b.lineItemId));
  const drawnItems = group.items.filter((b) => b.remaining <= 0 && !pendingIds.has(b.lineItemId));

  const totalAvailable = activeItems.reduce((sum, b) => sum + Math.max(0, b.remaining), 0);
  const allUnavailable = activeItems.length === 0;

  const [groupExpanded, setGroupExpanded] = useState(!allUnavailable || pendingItems.length > 0);
  const [drawnExpanded, setDrawnExpanded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: groupIndex * 0.07 }}
      className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
    >
      {/* Group header */}
      <button
        type="button"
        onClick={() => setGroupExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50 transition-colors text-left"
      >
        <div className="min-w-0">
          <span className="font-bold text-slate-900 text-base leading-tight">{group.parentTrade}</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {pendingItems.length > 0 && activeItems.length === 0 ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">
              <Clock className="w-3 h-3" /> Pending review
            </span>
          ) : (
            <span className={`text-sm font-bold ${allUnavailable ? "text-slate-400" : "text-emerald-700"}`}>
              {formatMoney(totalAvailable)} available
            </span>
          )}
          {groupExpanded
            ? <ChevronDown className="w-4 h-4 text-slate-400" />
            : <ChevronRight className="w-4 h-4 text-slate-400" />}
        </div>
      </button>

      {/* Expanded content */}
      <AnimatePresence initial={false}>
        {groupExpanded && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 border-t border-slate-100 pt-3 space-y-3">
              {/* Active items */}
              {activeItems.map((b, i) => (
                <LineItemCard
                  key={b.lineItemId}
                  budget={b}
                  state={getState(b.lineItemId)}
                  onChange={(s) => setItemState(b.lineItemId, s)}
                  index={i}
                />
              ))}

              {/* Pending items — locked, cannot re-request */}
              {pendingItems.length > 0 && (
                <div className="space-y-2">
                  {pendingItems.map((b) => (
                    <PendingRow key={b.lineItemId} budget={b} />
                  ))}
                </div>
              )}

              {/* Fully drawn sub-section — always behind a collapsible toggle */}
              {drawnItems.length > 0 && (
                <div className="mt-1">
                  <button
                    type="button"
                    onClick={() => setDrawnExpanded((v) => !v)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-600 transition-colors py-1"
                  >
                    {drawnExpanded
                      ? <ChevronDown className="w-3.5 h-3.5" />
                      : <ChevronRight className="w-3.5 h-3.5" />}
                    Fully drawn ({drawnItems.length} item{drawnItems.length !== 1 ? "s" : ""})
                  </button>

                  <AnimatePresence initial={false}>
                    {drawnExpanded && (
                      <motion.div
                        key="drawn"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden"
                      >
                        <div className="border-l-2 border-slate-100 ml-1 pl-3 divide-y divide-slate-100">
                          {drawnItems.map((b) => (
                            <FullyDrawnRow key={b.lineItemId} budget={b} />
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function DrawRequestBuilder() {
  const [, params] = useRoute("/jobs/:id/draw-request/new");
  const jobId = parseInt(params?.id || "0");
  const [, setLocation] = useLocation();

  const { data: job, isLoading: jobLoading } = useJob(jobId);
  const { data: budgets, isLoading: budgetLoading } = useLineItemBudgets(jobId);

  const [states, setStates] = useState<Record<number, LineItemState>>({});
  const [workDescription, setWorkDescription] = useState("");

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

  const tradeGroups = buildTradeGroups(budgets);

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

        {/* Trade group sections */}
        <div className="space-y-3">
          {tradeGroups.map((group, i) => (
            <TradeGroupSection
              key={group.key}
              group={group}
              getState={getState}
              setItemState={setItemState}
              groupIndex={i}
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

        {/* Request change order link */}
        <div className="mt-6">
          <Link href={`/change-orders/new?jobId=${jobId}&returnTo=/jobs/${jobId}/draw-request/new`}>
            <Button
              variant="outline"
              className="w-full h-11 text-sm font-semibold border-slate-300 text-slate-700 hover:bg-slate-50 hover:border-slate-400"
            >
              <PlusCircle className="w-4 h-4 mr-2 text-slate-500" />
              Request a Change Order or Additional Payment
            </Button>
          </Link>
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

          {!canReview && (
            <p className="text-center text-sm text-slate-400">
              {hasValidAmount && descLen < 20
                ? "Add a description of work completed (20 chars min) to continue."
                : "Choose an amount for at least one line item and add a description to continue."}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
