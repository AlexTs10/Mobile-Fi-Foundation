import { useState, useRef } from "react";
import { useBudgetTracker, useUpdateMaterialsActuals, type BudgetJob, type BudgetLineItem, type BudgetTotals } from "@/hooks/use-budget-tracker";
import { Navbar } from "@/components/layout/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, ChevronDown, ChevronUp, TrendingUp, AlertTriangle, CheckCircle2, ChevronRight, GitBranch, Package } from "lucide-react";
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

// Leaf line item row (standalone or inside a parent)
function LeafRow({ li, isLast, isChild = false }: { li: BudgetLineItem; isLast: boolean; isChild?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const isMissing = li.wasMissingFromSow;
  const isPostSow = li.postSowAddition;
  const laborAuthorized = li.laborTotal + li.approvedChangeOrderTotal;
  const laborRemaining = laborAuthorized - li.totalDrawn;
  const laborPct = laborAuthorized > 0 ? (li.totalDrawn / laborAuthorized) * 100 : 0;
  const isOverBudget = laborRemaining < 0;
  const overAmount = Math.abs(laborRemaining);
  const displayName = li.description || li.trade;
  const contractorLabel = li.contractorName
    ? li.contractorName + (li.contractorCompany ? ` · ${li.contractorCompany}` : "")
    : li.placeholderName ?? null;

  return (
    <div className={`border-b border-slate-100 ${isChild ? "ml-4 border-l-2 border-l-primary/20" : ""}`}>
      {/* Collapsed row — clickable */}
      <div
        className="px-4 py-2.5 cursor-pointer hover:bg-slate-50/80 transition-colors"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="grid grid-cols-[1fr_auto] gap-3 items-start">
          <div className="min-w-0">
            {/* Name + badges */}
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              {isChild && <span className="w-2 h-2 rounded-full bg-primary/30 flex-shrink-0" />}
              <span className="font-medium text-slate-800 text-sm">{displayName}</span>
              {isOverBudget && (
                <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0">Over budget</span>
              )}
              {isMissing && (
                <span className="text-xs bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0">
                  Missing from SOW
                </span>
              )}
              {isPostSow && !isMissing && (
                <span className="text-xs bg-orange-100 text-orange-800 border border-orange-200 px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0">
                  Post-SOW Addition
                </span>
              )}
            </div>
            {/* Contractor name below */}
            {contractorLabel ? (
              <div className="text-xs text-slate-400 mt-0.5">{contractorLabel}</div>
            ) : (
              <div className="text-xs text-red-500 font-medium mt-0.5">TBD</div>
            )}
          </div>
          {/* Right: remaining or over by */}
          <div className="text-right flex-shrink-0 flex flex-col items-end justify-center gap-0.5">
            {isOverBudget ? (
              <div className="text-xs font-semibold text-red-600">Over by {fmt(overAmount)}</div>
            ) : (
              <div className="text-xs font-semibold text-slate-800">{fmt(laborRemaining)}</div>
            )}
            <div className="text-[10px] text-slate-400">remaining</div>
            {expanded ? (
              <ChevronUp className="w-3 h-3 text-slate-400 mt-0.5" />
            ) : (
              <ChevronRight className="w-3 h-3 text-slate-400 mt-0.5" />
            )}
          </div>
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="px-4 pb-3 pt-1 bg-slate-50/60 border-t border-slate-100">
          <div className="text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-400">Labor budgeted</span>
              <span className="font-semibold text-slate-700">{fmt(li.laborTotal)}</span>
            </div>
            {li.approvedChangeOrderTotal > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-400">Change orders</span>
                <span className="font-semibold text-emerald-600">+{fmt(li.approvedChangeOrderTotal)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-400">Authorized total</span>
              <span className="font-semibold text-slate-700">{fmt(laborAuthorized)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Drawn</span>
              <span className="font-semibold text-blue-700">{fmt(li.totalDrawn)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5">
              <span className={isOverBudget ? "text-red-600 font-semibold" : "text-slate-500"}>
                {isOverBudget ? "Over by" : "Remaining"}
              </span>
              <span className={`font-semibold ${isOverBudget ? "text-red-600" : "text-slate-700"}`}>
                {isOverBudget ? fmt(overAmount) : fmt(laborRemaining)}
              </span>
            </div>
            <div className="mt-2">
              <ProgressBar pct={laborPct} />
              <div className="text-right text-[10px] text-slate-400 mt-0.5">{fmtPct(laborPct)} drawn</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Parent category row with collapsible children + detail
function ParentRow({ li, isLast }: { li: BudgetLineItem; isLast: boolean }) {
  const [open, setOpen] = useState(false);
  const laborAuthorized = li.laborTotal + li.approvedChangeOrderTotal;
  const laborRemaining = laborAuthorized - li.totalDrawn;
  const laborPct = laborAuthorized > 0 ? (li.totalDrawn / laborAuthorized) * 100 : 0;
  const isOverBudget = laborRemaining < 0;
  const overAmount = Math.abs(laborRemaining);

  return (
    <>
      {/* Parent header — clickable to expand */}
      <div
        className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50/80 transition-colors ${isOverBudget ? "border-l-4 border-l-red-400" : ""}`}
        onClick={() => setOpen((v) => !v)}
      >
        <div className="px-4 py-2.5">
          {/* Trade name | sub count | over badge + drawn summary */}
          <div className="grid grid-cols-[1fr_auto] gap-3 mb-1.5 items-center">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <GitBranch className="w-3.5 h-3.5 text-primary/50 flex-shrink-0" />
              <span className="font-bold text-slate-900 text-sm">{li.trade}</span>
              <span className="text-xs bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-full">
                {li.children.length} sub items
              </span>
              {isOverBudget && (
                <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-semibold">Over budget</span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <div className="text-right text-xs">
                {isOverBudget ? (
                  <div className="font-semibold text-red-600">Over by {fmt(overAmount)}</div>
                ) : (
                  <div className="font-semibold text-slate-800">
                    {fmt(li.totalDrawn)} of {fmt(laborAuthorized)}
                    <span className="text-slate-500"> · {fmtPct(laborPct)}</span>
                  </div>
                )}
              </div>
              {open ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </div>

          {/* Progress bar only */}
          <ProgressBar pct={laborPct} />
        </div>
      </div>

      {/* Children + aggregate detail */}
      {open && (
        <>
          {li.children.map((child, i) => (
            <LeafRow
              key={child.id}
              li={child}
              isLast={i === li.children.length - 1 && isLast}
              isChild
            />
          ))}
          {/* Group aggregate detail */}
          <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-200 text-xs">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold mb-2">Group Total</div>
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Labor budgeted</span>
                <span className="font-semibold text-slate-700">{fmt(li.laborTotal)}</span>
              </div>
              {li.approvedChangeOrderTotal > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Change orders</span>
                  <span className="font-semibold text-emerald-600">+{fmt(li.approvedChangeOrderTotal)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">Authorized total</span>
                <span className="font-semibold text-slate-700">{fmt(laborAuthorized)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Drawn</span>
                <span className="font-semibold text-blue-700">{fmt(li.totalDrawn)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5">
                <span className={isOverBudget ? "text-red-600 font-semibold" : "text-slate-500"}>
                  {isOverBudget ? "Over by" : "Remaining"}
                </span>
                <span className={`font-semibold ${isOverBudget ? "text-red-600" : "text-slate-700"}`}>
                  {isOverBudget ? fmt(overAmount) : fmt(laborRemaining)}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

// Dispatch to parent or leaf row
function LineItemRow({ li, isLast }: { li: BudgetLineItem; isLast: boolean }) {
  if (li.isParent) {
    return <ParentRow li={li} isLast={isLast} />;
  }
  return <LeafRow li={li} isLast={isLast} />;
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
  const totalCount = countAll(job.lineItems);
  const hasMaterials = jobTotals.totalMaterialsBudget > 0 || jobTotals.totalMaterialsSpent > 0;
  const updateMaterialsActuals = useUpdateMaterialsActuals(job.id);
  const constMatBudget = jobTotals.materialsTotal;
  const desMatBudget = jobTotals.designMaterialsTotal;
  const constMatActuals = job.constructionMaterialsActuals;
  const desMatActuals = job.designMaterialsActuals;
  const constMatRemaining = constMatBudget - constMatActuals;
  const desMatRemaining = desMatBudget - desMatActuals;
  const laborBudget = jobTotals.laborTotal;
  const laborDrawn = jobTotals.totalDrawn;
  const laborRemaining = jobTotals.laborTotal + jobTotals.approvedChangeOrderTotal - jobTotals.totalDrawn;
  const trueBudget = laborBudget + constMatBudget + desMatBudget;
  const trueCost = laborDrawn + constMatActuals + desMatActuals;
  const trueRemaining = trueBudget - trueCost;

  return (
    <Card className={`border-slate-200 shadow-sm overflow-hidden ${borderColor}`}>
      <CardContent className="p-0">
        <button
          className="w-full text-left p-5 flex items-start justify-between gap-4 hover:bg-slate-50/60 transition-colors"
          onClick={() => setExpanded((v) => !v)}
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <StatusIcon totals={jobTotals} />
              <span className="font-display font-bold text-slate-900 text-base truncate">{job.address}</span>
              <span className="text-xs text-slate-400 capitalize flex-shrink-0 px-2 py-0.5 bg-slate-100 rounded-full">
                {job.status.replace("_", " ")}
              </span>
            </div>
            <div className="mt-2">
              <ProgressBar pct={jobTotals.percentDrawn} />
            </div>
            <div className="mt-2 text-xs text-slate-500">
              {fmt(jobTotals.totalDrawn)} drawn of {fmt(jobTotals.totalAuthorized)} authorized
              {jobTotals.approvedChangeOrderTotal > 0 && (
                <span className="ml-2 text-emerald-600">+{fmt(jobTotals.approvedChangeOrderTotal)} in COs</span>
              )}
            </div>
            {hasMaterials && (
              <div className="mt-2">
                <MaterialsBar spent={jobTotals.totalMaterialsSpent} budget={jobTotals.totalMaterialsBudget} />
                <div className="mt-1 text-xs text-slate-400">
                  <Package className="w-3 h-3 inline mr-1 text-violet-500" />
                  {fmt(jobTotals.totalMaterialsSpent)} of {fmt(jobTotals.totalMaterialsBudget)} materials spent
                  <span className={`ml-2 font-medium ${jobTotals.materialsRemaining < 0 ? "text-red-600" : "text-violet-600"}`}>
                    · {fmt(jobTotals.materialsRemaining)} remaining
                  </span>
                </div>
              </div>
            )}
          </div>
          <div className="flex-shrink-0 flex flex-col items-end gap-1 ml-4">
            {hasMaterials ? (
              <>
                <span className={`text-lg font-display font-bold ${jobTotals.trueRemaining < 0 ? "text-red-600" : "text-slate-900"}`}>
                  {jobTotals.trueRemaining < 0 ? `Over by ${fmt(Math.abs(jobTotals.trueRemaining))}` : fmt(jobTotals.trueRemaining)}
                </span>
                <span className="text-xs text-slate-400">{jobTotals.trueRemaining < 0 ? "true total" : "true remaining"}</span>
              </>
            ) : (
              <>
                <span className={`text-lg font-display font-bold ${jobTotals.remaining < 0 ? "text-red-600" : "text-slate-900"}`}>
                  {jobTotals.remaining < 0 ? `Over by ${fmt(Math.abs(jobTotals.remaining))}` : fmt(jobTotals.remaining)}
                </span>
                <span className="text-xs text-slate-400">{jobTotals.remaining < 0 ? "over budget" : "remaining"}</span>
              </>
            )}
            <span className="text-xs text-slate-400 mt-1">
              {totalCount} line item{totalCount !== 1 ? "s" : ""}
            </span>
            <Link
              href={`/jobs/${job.id}`}
              onClick={e => e.stopPropagation()}
              className="text-xs text-primary hover:underline mt-1"
            >
              View job
            </Link>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400 mt-1" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 mt-1" />
            )}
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

            {/* Consolidated materials rows */}
            {(constMatBudget > 0 || desMatBudget > 0) && (
              <div className="border-t-2 border-slate-200 bg-slate-50/50">
                {constMatBudget > 0 && (
                  <div className="px-4 py-2.5 border-b border-slate-100 grid grid-cols-[1fr_auto_auto_auto] gap-4 items-center">
                    <div className="flex items-center gap-2">
                      <Package className="w-3.5 h-3.5 text-violet-400 flex-shrink-0" />
                      <span className="text-sm font-medium text-slate-700">Construction Materials</span>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400 uppercase tracking-wide mb-0.5">Budgeted</div>
                      <div className="text-sm font-semibold text-slate-700">{fmt(constMatBudget)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400 uppercase tracking-wide mb-0.5">Actual</div>
                      <InlineActualInput
                        value={constMatActuals}
                        onSave={v => updateMaterialsActuals.mutate({ constructionMaterialsActuals: v })}
                      />
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400 uppercase tracking-wide mb-0.5">Remaining</div>
                      <div className={`text-sm font-semibold ${constMatRemaining < 0 ? "text-red-600" : "text-slate-700"}`}>
                        {fmt(constMatRemaining)}
                      </div>
                    </div>
                  </div>
                )}
                {desMatBudget > 0 && (
                  <div className="px-4 py-2.5 grid grid-cols-[1fr_auto_auto_auto] gap-4 items-center">
                    <div className="flex items-center gap-2">
                      <Package className="w-3.5 h-3.5 text-teal-400 flex-shrink-0" />
                      <span className="text-sm font-medium text-slate-700">Design Materials</span>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400 uppercase tracking-wide mb-0.5">Budgeted</div>
                      <div className="text-sm font-semibold text-slate-700">{fmt(desMatBudget)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400 uppercase tracking-wide mb-0.5">Actual</div>
                      <InlineActualInput
                        value={desMatActuals}
                        onSave={v => updateMaterialsActuals.mutate({ designMaterialsActuals: v })}
                      />
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400 uppercase tracking-wide mb-0.5">Remaining</div>
                      <div className={`text-sm font-semibold ${desMatRemaining < 0 ? "text-red-600" : "text-slate-700"}`}>
                        {fmt(desMatRemaining)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Job totals row */}
            <div className="border-t-2 border-slate-300 bg-slate-100/60 px-4 py-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {/* Labor */}
                <div>
                  <div className="text-slate-500 uppercase tracking-wide font-medium mb-1">Labor</div>
                  <div className="flex gap-3 flex-wrap">
                    <span><span className="text-slate-400">Budget</span> <span className="font-semibold text-slate-800">{fmt(laborBudget)}</span></span>
                    <span><span className="text-slate-400">Drawn</span> <span className="font-semibold text-blue-700">{fmt(laborDrawn)}</span></span>
                    <span className={laborRemaining < 0 ? "text-red-600" : ""}><span className="text-slate-400">{laborRemaining < 0 ? "Over by" : "Rem."}</span> <span className="font-semibold">{laborRemaining < 0 ? fmt(Math.abs(laborRemaining)) : fmt(laborRemaining)}</span></span>
                  </div>
                </div>
                {/* Materials */}
                {(constMatBudget > 0 || desMatBudget > 0) && (
                  <div>
                    <div className="text-slate-500 uppercase tracking-wide font-medium mb-1">Materials</div>
                    <div className="flex gap-3 flex-wrap">
                      {constMatBudget > 0 && (
                        <span><span className="text-slate-400">CM</span> <span className="font-semibold text-violet-700">{fmt(constMatBudget)}</span> <span className="text-slate-400">/ actual</span> <span className="font-semibold text-violet-700">{fmt(constMatActuals)}</span></span>
                      )}
                      {desMatBudget > 0 && (
                        <span><span className="text-slate-400">DM</span> <span className="font-semibold text-teal-700">{fmt(desMatBudget)}</span> <span className="text-slate-400">/ actual</span> <span className="font-semibold text-teal-700">{fmt(desMatActuals)}</span></span>
                      )}
                    </div>
                  </div>
                )}
                {/* True total */}
                <div>
                  <div className="text-slate-500 uppercase tracking-wide font-medium mb-1">True Total</div>
                  <div className="flex gap-3 flex-wrap">
                    <span><span className="text-slate-400">Budget</span> <span className="font-semibold text-slate-800">{fmt(trueBudget)}</span></span>
                    <span><span className="text-slate-400">Cost</span> <span className="font-semibold text-blue-700">{fmt(trueCost)}</span></span>
                    <span className={trueRemaining < 0 ? "text-red-600" : ""}><span className="text-slate-400">{trueRemaining < 0 ? "Over by" : "Rem."}</span> <span className="font-semibold">{trueRemaining < 0 ? fmt(Math.abs(trueRemaining)) : fmt(trueRemaining)}</span></span>
                  </div>
                </div>
              </div>
            </div>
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

            <PortfolioSummary totals={data.portfolioTotals} />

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
