import { useState, useRef, Fragment } from "react";
import { useBudgetTracker, useUpdateMaterialsActuals, type BudgetJob, type BudgetTotals } from "@/hooks/use-budget-tracker";
import { Navbar } from "@/components/layout/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, ChevronDown, ChevronUp, ChevronRight, TrendingUp, AlertTriangle, Package } from "lucide-react";
import { motion } from "framer-motion";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

const fmtPct = (n: number) => `${n.toFixed(1)}%`;

function getJobHeaderColor(totals: BudgetTotals): string {
  if (totals.totalDrawn > totals.totalAuthorized) return "border-l-4 border-l-red-500";
  if (totals.percentDrawn >= 80) return "border-l-4 border-l-yellow-400";
  return "border-l-4 border-l-transparent";
}

function ProgressBar({ pct }: { pct: number }) {
  const clamped = Math.min(pct, 100);
  const isOver = pct > 100;
  const isHigh = pct >= 80;
  const barColor = isOver ? "bg-red-500" : isHigh ? "bg-yellow-400" : "bg-emerald-500";
  return (
    <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${clamped}%` }} />
    </div>
  );
}

function MaterialsBar({ spent, budget }: { spent: number; budget: number }) {
  const pct = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
  const isOver = budget > 0 && spent > budget;
  const isHigh = pct >= 80;
  const barColor = isOver ? "bg-red-500" : isHigh ? "bg-yellow-400" : "bg-violet-500";
  return (
    <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function PortfolioSummary({ totals }: { totals: BudgetTotals }) {
  const hasMaterials = totals.totalMaterialsBudget > 0 || totals.totalMaterialsSpent > 0;
  return (
    <Card className="border-slate-200 shadow-sm mb-6 bg-slate-900 text-white">
      <CardContent className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-emerald-400" />
          <h2 className="font-display font-bold text-lg text-white">Portfolio Summary</h2>
        </div>

        <div className="mb-3">
          <div className="text-xs text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
            Labor &amp; Draw Authorization
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Labor Budget</div>
              <div className="text-lg font-bold text-white font-display">{fmt(totals.laborTotal)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Change Orders</div>
              <div className="text-lg font-bold text-emerald-400 font-display">+{fmt(totals.approvedChangeOrderTotal)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Authorized</div>
              <div className="text-lg font-bold text-white font-display">{fmt(totals.totalAuthorized)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Drawn</div>
              <div className="text-lg font-bold text-blue-400 font-display">{fmt(totals.totalDrawn)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">
                {totals.remaining < 0 ? "Over Budget" : "Remaining"}
              </div>
              <div className={`text-lg font-bold font-display ${totals.remaining < 0 ? "text-red-400" : "text-white"}`}>
                {totals.remaining < 0 ? `Over by ${fmt(Math.abs(totals.remaining))}` : fmt(totals.remaining)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">% Drawn</div>
              <div className={`text-lg font-bold font-display ${totals.percentDrawn > 100 ? "text-red-400" : totals.percentDrawn >= 80 ? "text-yellow-400" : "text-emerald-400"}`}>
                {fmtPct(totals.percentDrawn)}
              </div>
            </div>
          </div>
          <div className="mt-3">
            <ProgressBar pct={totals.percentDrawn} />
          </div>
        </div>

        {hasMaterials && (
          <div className="mt-4 pt-4 border-t border-slate-700">
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Package className="w-3 h-3 text-violet-400" />
              Materials Spending
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Mat. Budget</div>
                <div className="text-lg font-bold text-white font-display">{fmt(totals.totalMaterialsBudget)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Mat. Spent</div>
                <div className="text-lg font-bold text-violet-400 font-display">{fmt(totals.totalMaterialsSpent)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Mat. Remaining</div>
                <div className={`text-lg font-bold font-display ${totals.materialsRemaining < 0 ? "text-red-400" : "text-white"}`}>
                  {fmt(totals.materialsRemaining)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">% Used</div>
                <div className={`text-lg font-bold font-display ${totals.materialsVariancePct > 100 ? "text-red-400" : totals.materialsVariancePct >= 80 ? "text-yellow-400" : "text-violet-400"}`}>
                  {fmtPct(totals.materialsVariancePct)}
                </div>
              </div>
            </div>
            <div className="mt-3">
              <MaterialsBar spent={totals.totalMaterialsSpent} budget={totals.totalMaterialsBudget} />
            </div>
          </div>
        )}

        {hasMaterials && (
          <div className="mt-4 pt-4 border-t border-slate-700">
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-2">True Total (Labor + Materials)</div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <div className="text-xs text-slate-400 mb-1">Total Budget</div>
                <div className="text-lg font-bold text-white font-display">{fmt(totals.trueTotalBudget)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400 mb-1">Total Cost</div>
                <div className="text-lg font-bold text-blue-400 font-display">{fmt(totals.trueTotalCost)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400 mb-1">
                  {totals.trueRemaining < 0 ? "Over Budget" : "Remaining"}
                </div>
                <div className={`text-lg font-bold font-display ${totals.trueRemaining < 0 ? "text-red-400" : "text-white"}`}>
                  {totals.trueRemaining < 0 ? `Over by ${fmt(Math.abs(totals.trueRemaining))}` : fmt(totals.trueRemaining)}
                </div>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function VarianceBadge({ paid, expected }: { paid: number; expected: number }) {
  if (paid === 0) return <span className="text-slate-400 tabular-nums">—</span>;
  const pct = expected > 0 ? ((paid - expected) / expected) * 100 : 0;
  const label = `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
  if (pct <= 0) return <span className="text-emerald-600 font-medium tabular-nums">{label}</span>;
  if (pct <= 15) return <span className="text-amber-600 font-medium tabular-nums">{label}</span>;
  return <span className="text-red-600 font-medium tabular-nums">{label}</span>;
}

function InlineActualInput({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const startEdit = () => {
    setDraft(value === 0 ? "" : String(value));
    setEditing(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const commit = () => {
    const num = parseFloat(draft.replace(/[^0-9.]/g, ""));
    if (!isNaN(num)) onSave(num);
    else onSave(value);
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
        className="w-24 text-right text-sm font-semibold bg-white border border-primary rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-primary"
        placeholder="0"
      />
    );
  }

  return (
    <button
      onClick={startEdit}
      className="text-sm font-semibold text-violet-700 hover:underline hover:text-violet-900 transition-colors cursor-pointer tabular-nums"
      title="Click to edit actual"
    >
      {fmt(value)}
    </button>
  );
}

function TradeTable({ job }: { job: BudgetJob }) {
  const updateMaterialsActuals = useUpdateMaterialsActuals(job.id);
  const { jobTotals } = job;
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  const toggleExpand = (id: number) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const tradeGroups = job.lineItems;
  const constMatBudget = jobTotals.materialsTotal;
  const desMatBudget = jobTotals.designMaterialsTotal;
  const constMatActuals = job.constructionMaterialsActuals;
  const desMatActuals = job.designMaterialsActuals;
  const hasMaterials = constMatBudget > 0 || desMatBudget > 0;

  const totalLaborBudget = tradeGroups.reduce((s, li) => s + li.laborTotal, 0);
  const totalCOs = tradeGroups.reduce((s, li) => s + li.approvedChangeOrderTotal, 0);
  const totalLaborExpected = tradeGroups.reduce((s, li) => s + li.laborTotal + li.approvedChangeOrderTotal, 0);
  const totalPaidLabor = tradeGroups.reduce((s, li) => s + li.totalDrawn, 0);

  const totalBudget = totalLaborBudget + constMatBudget + desMatBudget;
  const totalExpected = totalLaborExpected + constMatBudget + desMatBudget;
  const totalPaid = totalPaidLabor + constMatActuals + desMatActuals;

  const coAmt = (amount: number) =>
    amount > 0
      ? <span className="text-emerald-600 font-medium tabular-nums">+{fmt(amount)}</span>
      : <span className="text-slate-400">—</span>;

  return (
    <div className="overflow-x-auto border-t border-slate-100">
      {tradeGroups.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-400 text-center">No line items on this job yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">Trade / Line Item</th>
              <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">Original Budget</th>
              <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">Change Orders</th>
              <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">Expected Final</th>
              <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">Paid to Date</th>
              <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">Variance</th>
            </tr>
          </thead>
          <tbody>
            {tradeGroups.map((li, i) => {
              const isExpanded = expandedIds.has(li.id);
              const hasChildren = li.children.length > 0;
              const rowBg = i % 2 === 1 ? "bg-slate-50/50" : "bg-white";

              return (
                <Fragment key={li.id}>
                  {/* Trade group row */}
                  <tr
                    className={`border-b border-slate-100 ${rowBg} ${hasChildren ? "cursor-pointer hover:bg-slate-100/60 transition-colors" : ""}`}
                    onClick={() => hasChildren && toggleExpand(li.id)}
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        {hasChildren ? (
                          isExpanded
                            ? <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            : <ChevronRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        ) : (
                          <span className="w-3.5 h-3.5 flex-shrink-0" />
                        )}
                        {li.trade}
                        {hasChildren && (
                          <span className="text-xs font-normal text-slate-400">· {li.children.length} {li.children.length === 1 ? "item" : "items"}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{fmt(li.laborTotal)}</td>
                    <td className="px-4 py-3 text-right">{coAmt(li.approvedChangeOrderTotal)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{fmt(li.laborTotal + li.approvedChangeOrderTotal)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{fmt(li.totalDrawn)}</td>
                    <td className="px-4 py-3 text-right">
                      <VarianceBadge paid={li.laborTotal + li.approvedChangeOrderTotal} expected={li.laborTotal} />
                    </td>
                  </tr>

                  {/* Child line item rows */}
                  {isExpanded && li.children.map((child) => {
                    const contractorLabel = child.contractorName
                      ? child.contractorName + (child.contractorCompany ? ` · ${child.contractorCompany}` : "")
                      : child.placeholderName ?? "TBD";
                    const displayName = child.description || child.trade;
                    const childExpected = child.laborTotal + child.approvedChangeOrderTotal;

                    return (
                      <Fragment key={child.id}>
                        <tr className="border-b border-slate-100 bg-blue-50/30">
                          <td className="pl-10 pr-4 py-2.5">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-slate-800 text-xs">{displayName}</span>
                                {child.wasMissingFromSow && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200">
                                    <AlertTriangle className="w-2.5 h-2.5" />
                                    Missing from SOW
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-400">{contractorLabel}</span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 text-xs">{fmt(child.laborTotal)}</td>
                          <td className="px-4 py-2.5 text-right text-xs">{coAmt(child.approvedChangeOrderTotal)}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 text-xs">{fmt(childExpected)}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 text-xs">{fmt(child.totalDrawn)}</td>
                          <td className="px-4 py-2.5 text-right">
                            <VarianceBadge paid={childExpected} expected={child.laborTotal} />
                          </td>
                        </tr>

                        {/* CO detail rows for this line item */}
                        {child.changeOrders.map((co) => (
                          <tr key={`co-${co.id}`} className="border-b border-slate-100 bg-emerald-50/40">
                            <td className="pl-14 pr-4 py-2 text-[11px] text-slate-500" colSpan={2}>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-emerald-700">+{fmt(co.amount)} CO</span>
                                {co.rootCauseCategory && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-medium text-[10px]">{co.rootCauseCategory}</span>
                                )}
                                {co.pmExplanation && (
                                  <span className="text-slate-400 italic">"{co.pmExplanation}"</span>
                                )}
                              </div>
                            </td>
                            <td colSpan={4} />
                          </tr>
                        ))}
                      </Fragment>
                    );
                  })}
                </Fragment>
              );
            })}

            {hasMaterials && (
              <>
                {constMatBudget > 0 && (
                  <tr className="border-b border-slate-100 border-t-2 border-t-slate-200 bg-white">
                    <td className="px-4 py-3 text-slate-600 font-medium">
                      <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 flex-shrink-0" />
                        Construction Materials
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{fmt(constMatBudget)}</td>
                    <td className="px-4 py-3 text-right text-slate-400">—</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{fmt(constMatBudget)}</td>
                    <td className="px-4 py-3 text-right">
                      <InlineActualInput value={constMatActuals} onSave={v => updateMaterialsActuals.mutate({ constructionMaterialsActuals: v })} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <VarianceBadge paid={constMatActuals} expected={constMatBudget} />
                    </td>
                  </tr>
                )}
                {desMatBudget > 0 && (
                  <tr className={`border-b border-slate-100 bg-slate-50/50 ${constMatBudget === 0 ? "border-t-2 border-t-slate-200" : ""}`}>
                    <td className="px-4 py-3 text-slate-600 font-medium">
                      <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 flex-shrink-0" />
                        Design Materials
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{fmt(desMatBudget)}</td>
                    <td className="px-4 py-3 text-right text-slate-400">—</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{fmt(desMatBudget)}</td>
                    <td className="px-4 py-3 text-right">
                      <InlineActualInput value={desMatActuals} onSave={v => updateMaterialsActuals.mutate({ designMaterialsActuals: v })} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <VarianceBadge paid={desMatActuals} expected={desMatBudget} />
                    </td>
                  </tr>
                )}
              </>
            )}

            <tr className="border-t-2 border-slate-300 bg-slate-50">
              <td className="px-4 py-3 font-bold text-slate-900">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 flex-shrink-0" />
                  Total
                </div>
              </td>
              <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">{fmt(totalBudget)}</td>
              <td className="px-4 py-3 text-right font-bold">{coAmt(totalCOs)}</td>
              <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">{fmt(totalExpected)}</td>
              <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">{fmt(totalPaid)}</td>
              <td className="px-4 py-3 text-right font-bold">
                <VarianceBadge paid={totalExpected} expected={totalBudget} />
              </td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  );
}

function JobCard({ job }: { job: BudgetJob }) {
  const [expanded, setExpanded] = useState(false);
  const { jobTotals } = job;
  const borderColor = getJobHeaderColor(jobTotals);
  const laborBudget = jobTotals.laborTotal;

  return (
    <Card className={`border-slate-200 shadow-sm overflow-hidden ${borderColor}`}>
      <CardContent className="p-0">
        <button
          className="w-full text-left p-5 hover:bg-slate-50/60 transition-colors"
          onClick={() => setExpanded((v) => !v)}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <h3 className="font-display font-bold text-slate-900 text-base mb-3">{job.address}</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Initial Budget:</span>
                  <span className="font-semibold text-slate-900">{fmt(laborBudget)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Change Orders/Missing Items:</span>
                  <span className={`font-semibold ${jobTotals.approvedChangeOrderTotal > 0 ? "text-emerald-600" : "text-slate-500"}`}>
                    {jobTotals.approvedChangeOrderTotal > 0 ? `+${fmt(jobTotals.approvedChangeOrderTotal)}` : "$0"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Current Budget:</span>
                  <span className="font-semibold text-slate-900">{fmt(jobTotals.totalAuthorized)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Paid to Date:</span>
                  <span className="font-semibold text-slate-900">{fmt(jobTotals.totalDrawn)}</span>
                </div>
              </div>
            </div>
            <div className="flex-shrink-0 pt-1">
              {expanded ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </div>
        </button>

        <div
          className={`grid overflow-hidden transition-[grid-template-rows] duration-200 ${
            expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
        >
          <div className="min-h-0">
            <TradeTable job={job} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

type FilterTab = "all" | "active" | "archived";

export default function BudgetTracker() {
  const { data, isLoading, error } = useBudgetTracker();
  const [filter, setFilter] = useState<FilterTab>("active");

  const filteredJobs = data
    ? filter === "all"
      ? data.jobs
      : data.jobs.filter(j => j.status === filter)
    : [];

  const counts = data
    ? {
        all: data.jobs.length,
        active: data.jobs.filter(j => j.status === "active").length,
        archived: data.jobs.filter(j => j.status === "archived").length,
      }
    : { all: 0, active: 0, archived: 0 };

  const tabs: { key: FilterTab; label: string }[] = [
    { key: "all", label: "All" },
    { key: "active", label: "Active" },
    { key: "archived", label: "Archived" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-6">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Budget Tracker</h1>
          <p className="mt-2 text-slate-600">Live budget math across all jobs and line items.</p>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
            <p>Loading budget data…</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
            Failed to load budget data. Please try again.
          </div>
        ) : !data || data.jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <TrendingUp className="w-12 h-12 text-slate-300 mb-4" />
            <h3 className="text-xl font-bold text-slate-900 mb-2">No jobs yet</h3>
            <p className="text-slate-500 max-w-sm">Create jobs and add line items to start tracking your budget.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {data && <PortfolioSummary totals={data.portfolioTotals} />}

            <div className="flex gap-2">
              {tabs.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    filter === key
                      ? "bg-slate-800 text-white border-slate-800"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  {label}
                  <span className="ml-1.5 opacity-60">{counts[key]}</span>
                </button>
              ))}
            </div>

            {filteredJobs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <TrendingUp className="w-10 h-10 text-slate-300 mb-3" />
                <p className="text-slate-500">No jobs match the selected filter.</p>
              </div>
            ) : (
              filteredJobs.map((job, i) => (
                <motion.div
                  key={job.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: i * 0.06 }}
                >
                  <JobCard job={job} />
                </motion.div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
