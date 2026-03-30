import { useState, useRef } from "react";
import { useBudgetTracker, useUpdateMaterialsActuals, type BudgetJob, type BudgetLineItem, type BudgetTotals } from "@/hooks/use-budget-tracker";
import { Navbar } from "@/components/layout/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, ChevronDown, ChevronUp, TrendingUp, AlertTriangle, CheckCircle2, ChevronRight, Package } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "wouter";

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
      <div
        className={`h-full rounded-full transition-all ${barColor}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

function StatusIcon({ totals }: { totals: BudgetTotals }) {
  if (totals.totalDrawn > totals.totalAuthorized) {
    return <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />;
  }
  if (totals.percentDrawn >= 80) {
    return <AlertTriangle className="w-4 h-4 text-yellow-500 flex-shrink-0" />;
  }
  return <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />;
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

        {/* Labor / Draw tracking */}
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

        {/* Materials tracking */}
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

        {/* True total if materials are tracked */}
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

// Leaf line item row (inside a parent trade group)
function LeafRow({ li }: { li: BudgetLineItem }) {
  const laborAuthorized = li.totalAuthorized;
  const isOverBudget = li.totalDrawn > laborAuthorized + 0.005;
  const laborPct = laborAuthorized > 0 ? (li.totalDrawn / laborAuthorized) * 100 : 0;
  const displayName = li.description || li.trade;
  const contractorLabel = li.contractorName
    ? li.contractorName + (li.contractorCompany ? ` · ${li.contractorCompany}` : "")
    : li.placeholderName ?? null;
  const hasCOs = li.changeOrders && li.changeOrders.length > 0;

  return (
    <div className={`px-5 py-3 border-b border-slate-100 ml-4 border-l-2 ${isOverBudget ? "border-l-red-400" : "border-l-primary/10"}`}>
      {/* Name + contractor */}
      <div className="flex items-baseline gap-2 flex-wrap min-w-0 mb-2">
        <span className="font-medium text-slate-800 text-sm">{displayName}</span>
        {contractorLabel ? (
          <span className="text-xs text-slate-400">{contractorLabel}</span>
        ) : (
          <span className="text-xs text-red-500 font-medium">TBD</span>
        )}
        {isOverBudget && (
          <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-semibold">
            Over by {fmt(li.totalDrawn - laborAuthorized)}
          </span>
        )}
      </div>
      {/* Payment progress bar */}
      <div className="mb-1">
        <ProgressBar pct={laborPct} />
      </div>
      <div className={`text-[11px] mb-0 ${isOverBudget ? "text-red-600 font-medium" : "text-slate-500"}`}>
        {fmt(li.totalDrawn)} drawn of {fmt(laborAuthorized)} authorized
        {isOverBudget && <span className="text-slate-400 font-normal ml-1">· no approved change order on record</span>}
      </div>
      {/* Change orders — only if any */}
      {hasCOs && (
        <div className="mt-2 space-y-0.5">
          {li.changeOrders.map((co) => (
            <div key={co.id} className="text-[11px] text-slate-500 flex flex-wrap gap-1 items-baseline">
              <span className="font-semibold text-emerald-600">+{fmt(co.amount)} CO</span>
              {co.rootCauseCategory && (
                <span className="text-slate-400">· {co.rootCauseCategory}</span>
              )}
              {co.pmExplanation && (
                <span className="text-slate-400 italic">· "{co.pmExplanation}"</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Parent category row with collapsible children
function ParentRow({ li, isLast }: { li: BudgetLineItem; isLast: boolean }) {
  const [open, setOpen] = useState(false);
  const authorized = li.totalAuthorized;
  const drawPct = authorized > 0 ? (li.totalDrawn / authorized) * 100 : 0;
  const anyChildOverBudget = li.children.some((c) => c.totalDrawn > c.totalAuthorized);

  return (
    <>
      {/* Trade group header — clickable */}
      <div
        className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50/80 transition-colors ${anyChildOverBudget ? "border-l-4 border-l-red-400" : ""}`}
        onClick={() => setOpen((v) => !v)}
      >
        <div className="px-4 py-2.5">
          {/* Trade name · item count · budget · CO · authorized */}
          <div className="grid grid-cols-[1fr_auto] gap-3 mb-1.5 items-center">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="font-bold text-slate-900 text-sm">{li.trade}</span>
              <span className="text-xs text-slate-400">· {li.children.length} {li.children.length === 1 ? "item" : "items"}</span>
              <span className="text-xs text-slate-600 font-medium">{fmt(li.laborTotal)} budgeted</span>
              {li.approvedChangeOrderTotal > 0 && (
                <span className="text-xs text-emerald-600 font-semibold">+{fmt(li.approvedChangeOrderTotal)} CO</span>
              )}
              <span className="text-xs text-slate-800 font-semibold">{fmt(authorized)} authorized</span>
              {anyChildOverBudget && (
                <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-semibold">Over budget</span>
              )}
            </div>
            <div className="flex-shrink-0">
              {open ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </div>
          {/* Overall draw progress */}
          <ProgressBar pct={drawPct} />
        </div>
      </div>

      {/* Children — no group total panel */}
      {open && li.children.map((child) => (
        <LeafRow key={child.id} li={child} />
      ))}
    </>
  );
}

// Dispatch to parent or leaf row
function LineItemRow({ li, isLast }: { li: BudgetLineItem; isLast: boolean }) {
  if (li.isParent) {
    return <ParentRow li={li} isLast={isLast} />;
  }
  return <LeafRow li={li} />;
}

// Count total items including children for display
function countAll(items: BudgetLineItem[]): number {
  return items.reduce((sum, li) => sum + 1 + (li.children?.length ?? 0), 0);
}

function InlineActualInput({
  value,
  onSave,
}: {
  value: number;
  onSave: (v: number) => void;
}) {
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
      className="text-sm font-semibold text-violet-700 hover:underline hover:text-violet-900 transition-colors cursor-pointer"
      title="Click to edit actual"
    >
      {fmt(value)}
    </button>
  );
}

function JobCard({ job }: { job: BudgetJob }) {
  const [expanded, setExpanded] = useState(false);
  const { jobTotals } = job;
  const borderColor = getJobHeaderColor(jobTotals);
  const updateMaterialsActuals = useUpdateMaterialsActuals(job.id);
  const constMatBudget = jobTotals.materialsTotal;
  const desMatBudget = jobTotals.designMaterialsTotal;
  const constMatActuals = job.constructionMaterialsActuals;
  const desMatActuals = job.designMaterialsActuals;
  const constMatRemaining = constMatBudget - constMatActuals;
  const desMatRemaining = desMatBudget - desMatActuals;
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
            <div className="flex-shrink-0 flex flex-col items-end gap-2">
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
            <div className="border-t border-slate-100">
              {job.lineItems.length === 0 ? (
                <div className="px-5 py-6 text-sm text-slate-400 text-center">No line items on this job yet.</div>
              ) : (
                job.lineItems.map((li, i) => (
                  <LineItemRow key={li.id} li={li} isLast={i === job.lineItems.length - 1} />
                ))
              )}
            </div>

            {/* Materials — two lines only */}
            {(constMatBudget > 0 || desMatBudget > 0) && (
              <div className="border-t border-slate-200 px-4 py-3 space-y-1.5">
                {constMatBudget > 0 && (
                  <div className="flex items-center gap-2 flex-wrap text-sm">
                    <span className="font-medium text-slate-700">Construction Materials:</span>
                    <InlineActualInput
                      value={constMatActuals}
                      onSave={v => updateMaterialsActuals.mutate({ constructionMaterialsActuals: v })}
                    />
                    <span className="text-slate-500">of {fmt(constMatBudget)} budgeted</span>
                    {constMatRemaining < 0 ? (
                      <span className="font-semibold text-red-600">· Over by {fmt(Math.abs(constMatRemaining))}</span>
                    ) : (
                      <span className="text-slate-500">· {fmt(constMatRemaining)} remaining</span>
                    )}
                  </div>
                )}
                {desMatBudget > 0 && (
                  <div className="flex items-center gap-2 flex-wrap text-sm">
                    <span className="font-medium text-slate-700">Design Materials:</span>
                    <InlineActualInput
                      value={desMatActuals}
                      onSave={v => updateMaterialsActuals.mutate({ designMaterialsActuals: v })}
                    />
                    <span className="text-slate-500">of {fmt(desMatBudget)} budgeted</span>
                    {desMatRemaining < 0 ? (
                      <span className="font-semibold text-red-600">· Over by {fmt(Math.abs(desMatRemaining))}</span>
                    ) : (
                      <span className="text-slate-500">· {fmt(desMatRemaining)} remaining</span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const ALL_STATUSES = ["active", "under_contract", "under_renovation", "listed", "complete", "closed", "archived"] as const;
type JobStatus = typeof ALL_STATUSES[number];

const STATUS_LABELS: Record<JobStatus, string> = {
  active: "Active",
  under_contract: "Under Contract",
  under_renovation: "Under Renovation",
  listed: "Listed",
  complete: "Complete",
  closed: "Closed",
  archived: "Archived",
};

export default function BudgetTracker() {
  const { data, isLoading, error } = useBudgetTracker();
  const [selectedStatuses, setSelectedStatuses] = useState<Set<JobStatus>>(
    new Set(["active", "under_contract", "under_renovation", "listed", "complete"])
  );

  const toggleStatus = (status: JobStatus) => {
    setSelectedStatuses(prev => {
      const next = new Set(prev);
      if (next.has(status)) {
        if (next.size === 1) return prev;
        next.delete(status);
      } else {
        next.add(status);
      }
      return next;
    });
  };

  const selectAll = () => setSelectedStatuses(new Set(ALL_STATUSES));
  const isAll = selectedStatuses.size === ALL_STATUSES.length;

  const availableStatuses = data
    ? (ALL_STATUSES.filter(s => data.jobs.some(j => j.status === s)))
    : [];

  const filteredJobs = data ? data.jobs.filter(j => selectedStatuses.has(j.status as JobStatus)) : [];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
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
            {/* Status filter */}
            <div className="flex flex-wrap gap-2 items-center">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mr-1">Show:</span>
              <button
                onClick={selectAll}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                  isAll
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                }`}
              >
                All
              </button>
              {availableStatuses.map(status => (
                <button
                  key={status}
                  onClick={() => {
                    if (isAll) {
                      setSelectedStatuses(new Set([status]));
                    } else {
                      toggleStatus(status);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    !isAll && selectedStatuses.has(status)
                      ? "bg-primary text-white border-primary"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  {STATUS_LABELS[status]}
                  <span className="ml-1.5 opacity-60">
                    {data.jobs.filter(j => j.status === status).length}
                  </span>
                </button>
              ))}
            </div>

            {filteredJobs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <TrendingUp className="w-10 h-10 text-slate-300 mb-3" />
                <p className="text-slate-500">No jobs match the selected filters.</p>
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
