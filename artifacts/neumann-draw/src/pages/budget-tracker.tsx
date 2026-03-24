import { useState } from "react";
import { useBudgetTracker, type BudgetJob, type BudgetLineItem, type BudgetTotals } from "@/hooks/use-budget-tracker";
import { Navbar } from "@/components/layout/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, ChevronDown, ChevronUp, TrendingUp, AlertTriangle, CheckCircle2, ChevronRight, GitBranch } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "wouter";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

const fmtPct = (n: number) => `${n.toFixed(1)}%`;

function getRowColor(li: BudgetLineItem): string {
  if (li.remaining < 0) return "bg-red-50";
  if (li.percentDrawn >= 80) return "bg-yellow-50";
  return "";
}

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
    <div className="flex items-center gap-2 min-w-[120px]">
      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className={`text-xs font-semibold tabular-nums w-12 text-right ${isOver ? "text-red-600" : isHigh ? "text-yellow-700" : "text-slate-600"}`}>
        {fmtPct(pct)}
      </span>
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

function PortfolioSummary({ totals }: { totals: BudgetTotals }) {
  return (
    <Card className="border-slate-200 shadow-sm mb-6 bg-slate-900 text-white">
      <CardContent className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-emerald-400" />
          <h2 className="font-display font-bold text-lg text-white">Portfolio Summary</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Original Budget</div>
            <div className="text-lg font-bold text-white font-display">{fmt(totals.totalBudgeted)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Change Orders</div>
            <div className="text-lg font-bold text-emerald-400 font-display">+{fmt(totals.approvedChangeOrderTotal)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Total Authorized</div>
            <div className="text-lg font-bold text-white font-display">{fmt(totals.totalAuthorized)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Drawn</div>
            <div className="text-lg font-bold text-blue-400 font-display">{fmt(totals.totalDrawn)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Remaining</div>
            <div className={`text-lg font-bold font-display ${totals.remaining < 0 ? "text-red-400" : "text-white"}`}>
              {fmt(totals.remaining)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">% Drawn</div>
            <div className={`text-lg font-bold font-display ${totals.percentDrawn > 100 ? "text-red-400" : totals.percentDrawn >= 80 ? "text-yellow-400" : "text-emerald-400"}`}>
              {fmtPct(totals.percentDrawn)}
            </div>
          </div>
        </div>
        <div className="mt-4">
          <ProgressBar pct={totals.percentDrawn} />
        </div>
      </CardContent>
    </Card>
  );
}

// Leaf line item row (standalone or inside a parent)
function LeafRow({ li, isLast, isChild = false }: { li: BudgetLineItem; isLast: boolean; isChild?: boolean }) {
  const isMissing = li.wasMissingFromSow;
  const isPostSow = li.postSowAddition;
  const baseRowColor = getRowColor(li);
  const rowColor = isMissing || isPostSow ? "bg-amber-50/60" : baseRowColor;
  const contractorLabel = li.contractorName
    ? li.contractorName + (li.contractorCompany ? ` · ${li.contractorCompany}` : "")
    : li.placeholderName ?? "—";

  return (
    <div className={`${rowColor} ${!isLast ? "border-b border-slate-100" : ""} ${isChild ? "pl-4 border-l-2 border-l-primary/20 ml-4" : ""}`}>
      <div className="grid grid-cols-[1fr_auto] gap-2 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {isChild && <span className="w-2 h-2 rounded-full bg-primary/30 flex-shrink-0" />}
            <span className="font-medium text-slate-800 text-sm">{li.trade}</span>
            {li.remaining < 0 && (
              <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-semibold">Over budget</span>
            )}
            {isMissing && (
              <span className="text-xs bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-full font-semibold">
                Missing from SOW
              </span>
            )}
            {isPostSow && !isMissing && (
              <span className="text-xs bg-orange-100 text-orange-800 border border-orange-200 px-1.5 py-0.5 rounded-full font-semibold">
                Post-SOW Addition
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 truncate">{contractorLabel}</div>
        </div>
        <div className="text-right text-xs text-slate-500 flex-shrink-0">
          <div className="font-semibold text-slate-800 text-sm">{fmt(li.totalDrawn)}</div>
          <div>of {fmt(li.totalAuthorized)}</div>
        </div>
      </div>
      <div className="px-4 pb-3">
        <ProgressBar pct={li.percentDrawn} />
      </div>
      <div className="hidden sm:grid sm:grid-cols-4 gap-2 px-4 pb-3 text-xs text-slate-500">
        <div>
          <div className="uppercase tracking-wider text-slate-400 mb-0.5">Original</div>
          <div className="font-semibold text-slate-700">{fmt(li.totalBudgeted)}</div>
        </div>
        <div>
          <div className="uppercase tracking-wider text-slate-400 mb-0.5">COs</div>
          <div className={`font-semibold ${li.approvedChangeOrderTotal > 0 ? "text-emerald-700" : "text-slate-400"}`}>
            {li.approvedChangeOrderTotal > 0 ? `+${fmt(li.approvedChangeOrderTotal)}` : "—"}
          </div>
        </div>
        <div>
          <div className="uppercase tracking-wider text-slate-400 mb-0.5">Authorized</div>
          <div className="font-semibold text-slate-700">{fmt(li.totalAuthorized)}</div>
        </div>
        <div>
          <div className="uppercase tracking-wider text-slate-400 mb-0.5">Remaining</div>
          <div className={`font-semibold ${li.remaining < 0 ? "text-red-600" : "text-slate-700"}`}>{fmt(li.remaining)}</div>
        </div>
      </div>
    </div>
  );
}

// Parent category row with collapsible children
function ParentRow({ li, isLast }: { li: BudgetLineItem; isLast: boolean }) {
  const [open, setOpen] = useState(false);
  const rowColor = getRowColor(li);

  return (
    <>
      {/* Parent header — clickable to expand */}
      <div
        className={`${rowColor} ${!isLast || open ? "border-b border-slate-100" : ""} cursor-pointer hover:bg-slate-50/80 transition-colors`}
        onClick={() => setOpen((v) => !v)}
      >
        <div className="grid grid-cols-[1fr_auto] gap-2 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <GitBranch className="w-3.5 h-3.5 text-primary/50 flex-shrink-0" />
              <span className="font-bold text-slate-900 text-sm">{li.trade}</span>
              <span className="text-xs bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-full">
                {li.children.length} sub-item{li.children.length !== 1 ? "s" : ""}
              </span>
              {li.remaining < 0 && (
                <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-semibold">Over budget</span>
              )}
            </div>
            <div className="text-xs text-slate-400 mt-0.5 italic">Category rollup</div>
          </div>
          <div className="flex items-start gap-3 flex-shrink-0">
            <div className="text-right text-xs text-slate-500">
              <div className="font-semibold text-slate-800 text-sm">{fmt(li.totalDrawn)}</div>
              <div>of {fmt(li.totalAuthorized)}</div>
            </div>
            {open ? (
              <ChevronDown className="w-4 h-4 text-slate-400 mt-0.5" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400 mt-0.5" />
            )}
          </div>
        </div>
        <div className="px-4 pb-3">
          <ProgressBar pct={li.percentDrawn} />
        </div>
        <div className="hidden sm:grid sm:grid-cols-4 gap-2 px-4 pb-3 text-xs text-slate-500">
          <div>
            <div className="uppercase tracking-wider text-slate-400 mb-0.5">Original</div>
            <div className="font-semibold text-slate-700">{fmt(li.totalBudgeted)}</div>
          </div>
          <div>
            <div className="uppercase tracking-wider text-slate-400 mb-0.5">COs</div>
            <div className={`font-semibold ${li.approvedChangeOrderTotal > 0 ? "text-emerald-700" : "text-slate-400"}`}>
              {li.approvedChangeOrderTotal > 0 ? `+${fmt(li.approvedChangeOrderTotal)}` : "—"}
            </div>
          </div>
          <div>
            <div className="uppercase tracking-wider text-slate-400 mb-0.5">Authorized</div>
            <div className="font-semibold text-slate-700">{fmt(li.totalAuthorized)}</div>
          </div>
          <div>
            <div className="uppercase tracking-wider text-slate-400 mb-0.5">Remaining</div>
            <div className={`font-semibold ${li.remaining < 0 ? "text-red-600" : "text-slate-700"}`}>{fmt(li.remaining)}</div>
          </div>
        </div>
      </div>

      {/* Children */}
      {open && li.children.map((child, i) => (
        <LeafRow
          key={child.id}
          li={child}
          isLast={i === li.children.length - 1 && isLast}
          isChild
        />
      ))}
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

function JobCard({ job }: { job: BudgetJob }) {
  const [expanded, setExpanded] = useState(false);
  const { jobTotals } = job;
  const borderColor = getJobHeaderColor(jobTotals);
  const totalCount = countAll(job.lineItems);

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
          </div>
          <div className="flex-shrink-0 flex flex-col items-end gap-1 ml-4">
            <span className={`text-lg font-display font-bold ${jobTotals.remaining < 0 ? "text-red-600" : "text-slate-900"}`}>
              {fmt(jobTotals.remaining)}
            </span>
            <span className="text-xs text-slate-400">remaining</span>
            <span className="text-xs text-slate-400 mt-1">
              {totalCount} line item{totalCount !== 1 ? "s" : ""}
            </span>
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
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function BudgetTracker() {
  const { data, isLoading, error } = useBudgetTracker();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-8">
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
          <>
            <PortfolioSummary totals={data.portfolioTotals} />

            {/* SOW Gaps Alert Section */}
            {(() => {
              const allLeafItems = data.jobs.flatMap((j) =>
                j.lineItems.flatMap((li) => (li.isParent ? li.children : [li]))
              );
              const sowGapItems = allLeafItems.filter((li) => li.wasMissingFromSow || li.postSowAddition);
              if (sowGapItems.length === 0) return null;
              return (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-6"
                >
                  <Card className="border-amber-200 bg-amber-50/40 shadow-sm">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-4 mb-4">
                        <div className="flex items-center gap-3">
                          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
                          <div>
                            <h3 className="font-display font-bold text-amber-900 text-base">SOW Gaps Detected</h3>
                            <p className="text-sm text-amber-700 mt-0.5">
                              {sowGapItems.length} line item{sowGapItems.length !== 1 ? "s" : ""} were not in the original scope of work.
                            </p>
                          </div>
                        </div>
                        <Link href="/sow-report">
                          <button className="text-xs font-semibold text-amber-800 underline hover:text-amber-900 flex-shrink-0">
                            Full SOW Report →
                          </button>
                        </Link>
                      </div>
                      <div className="space-y-2">
                        {sowGapItems.slice(0, 5).map((li) => {
                          const job = data.jobs.find((j) => j.id === li.jobId);
                          return (
                            <div key={li.id} className="flex items-center justify-between text-sm bg-white/60 border border-amber-100 rounded-lg px-3 py-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-medium text-slate-800 truncate">{li.trade}</span>
                                <span className="text-slate-400 hidden sm:inline">·</span>
                                <span className="text-xs text-slate-500 hidden sm:inline truncate">{job?.address}</span>
                              </div>
                              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ml-2 ${
                                li.wasMissingFromSow
                                  ? "bg-amber-100 text-amber-800 border border-amber-200"
                                  : "bg-orange-100 text-orange-800 border border-orange-200"
                              }`}>
                                {li.wasMissingFromSow ? "Missing from SOW" : "Post-SOW Addition"}
                              </span>
                            </div>
                          );
                        })}
                        {sowGapItems.length > 5 && (
                          <p className="text-xs text-amber-700 text-center pt-1">
                            +{sowGapItems.length - 5} more — <Link href="/sow-report"><span className="underline cursor-pointer">view all in SOW Report</span></Link>
                          </p>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })()}

            <div className="space-y-4">
              {data.jobs.map((job, i) => (
                <motion.div
                  key={job.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: i * 0.06 }}
                >
                  <JobCard job={job} />
                </motion.div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
