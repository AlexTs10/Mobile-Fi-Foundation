import { useState, Fragment } from "react";
import { useToast } from "@/hooks/use-toast";
import { Navbar } from "@/components/layout/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SowGapsContent } from "./sow-report";
import {
  useScorecards,
  usePortfolioTrends,
  useTradeAnalysis,
  useRootCauseAnalytics,
  useTimelineAnalytics,
  useProjectTimeline,
  useCostPerSqftAnalytics,
  type ContractorScorecard,
  type TradeRow,
  type OverallRating,
  type RootCauseRow,
  type TimelineRow,
  type ProjectTimelineItem,
  type CostPerSqftRow,
} from "@/hooks/use-analytics";
import {
  useTemplates,
  useCostAccuracyLogs,
  useCostAccuracySummary,
  useMarkReviewed,
} from "@/hooks/use-templates";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  Loader2,
  ChevronDown,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Users,
  BarChart3,
  FileText,
  Wrench,
  ArrowUpDown,
  DollarSign,
  CheckSquare,
  RefreshCw,
  Calendar,
  Download,
  Ruler,
} from "lucide-react";

// ─── Formatters ──────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);

const fmtFull = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

function pct(n: number) {
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

// ─── Rating helpers ───────────────────────────────────────────────────────────

function ratingColor(r: OverallRating | "green" | "yellow" | "red") {
  return r === "green"
    ? "bg-emerald-100 text-emerald-800 border-emerald-200"
    : r === "yellow"
    ? "bg-amber-100 text-amber-800 border-amber-200"
    : "bg-red-100 text-red-800 border-red-200";
}

function varRatingColor(pctVal: number) {
  if (pctVal <= 0) return "text-emerald-600";
  if (pctVal <= 10) return "text-amber-600";
  return "text-red-600";
}

function rateRatingColor(rate: number) {
  if (rate < 1) return "text-emerald-600";
  if (rate <= 2) return "text-amber-600";
  return "text-red-600";
}

function scoreColor(score: number) {
  if (score < 25) return "text-emerald-600 bg-emerald-50";
  if (score < 60) return "text-amber-600 bg-amber-50";
  return "text-red-600 bg-red-50";
}

// ─── Tab definitions ──────────────────────────────────────────────────────────

type AnalyticsTab = "sow-gaps" | "scorecards" | "portfolio" | "trades" | "timeline" | "cost-per-sqft";

const TABS: { value: AnalyticsTab; label: string; icon: typeof BarChart3 }[] = [
  { value: "sow-gaps", label: "SOW Gaps", icon: FileText },
  { value: "scorecards", label: "Scorecards", icon: Users },
  { value: "portfolio", label: "Portfolio", icon: TrendingUp },
  { value: "trades", label: "Trades", icon: Wrench },
  { value: "timeline", label: "Timeline", icon: Calendar },
  { value: "cost-per-sqft", label: "Cost/sqft", icon: Ruler },
];

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <BarChart3 className="w-12 h-12 text-slate-300 mb-4" />
      <p className="text-slate-500 max-w-sm">{message}</p>
    </div>
  );
}

// ─── Stat card ────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  valueClass = "text-slate-900",
}: {
  label: string;
  value: string;
  sub?: string;
  valueClass?: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
      <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">{label}</div>
      <div className={`text-xl font-bold font-display ${valueClass}`}>{value}</div>
      {sub && <div className="text-xs text-slate-400 mt-0.5">{sub}</div>}
    </div>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
      {children}
    </h3>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  TAB 2 — CONTRACTOR SCORECARDS
// ═══════════════════════════════════════════════════════════════════════════════

type SortKey = "name" | "jobCount" | "variance" | "coRate" | "mrRate";

function ContractorSummaryCard({
  sc,
  onExpand,
}: {
  sc: ContractorScorecard;
  onExpand: () => void;
}) {
  return (
    <Card
      className={`border-slate-200 shadow-sm cursor-pointer hover:shadow-md transition-shadow`}
      onClick={onExpand}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="font-display font-bold text-slate-900 text-base">{sc.name}</div>
            {sc.companyName && (
              <div className="text-sm text-slate-500">{sc.companyName}</div>
            )}
          </div>
          <Badge
            variant="outline"
            className={`text-xs font-medium ${ratingColor(sc.overallRating)}`}
          >
            {sc.overallRating === "green"
              ? "Good"
              : sc.overallRating === "yellow"
              ? "Watch"
              : "At Risk"}
          </Badge>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div>
            <div className="text-xs text-slate-400 mb-0.5">Jobs</div>
            <div className="font-semibold text-slate-900">{sc.jobCount}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-0.5">Total Paid</div>
            <div className="font-semibold text-slate-900">{fmt(sc.totalPaid)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-0.5">Avg Variance</div>
            <div className={`font-semibold ${varRatingColor(sc.budgetVariancePct)}`}>
              {pct(sc.budgetVariancePct)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-0.5">CO Rate</div>
            <div className={`font-semibold ${rateRatingColor(sc.coRate)}`}>
              {sc.coRate.toFixed(1)}/job
            </div>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
          <span>
            MR rate:{" "}
            <span className={`font-semibold ${rateRatingColor(sc.mrRate)}`}>
              {sc.mrRate.toFixed(1)}/job
            </span>
          </span>
          <span className="flex items-center gap-1">
            View scorecard <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

function DetailScorecard({ sc, onBack }: { sc: ContractorScorecard; onBack: () => void }) {
  const [coSort, setCoSort] = useState<"date" | "amount">("date");
  const [showAllCOs, setShowAllCOs] = useState(false);
  const [showAllMRs, setShowAllMRs] = useState(false);

  const sortedCOs = [...sc.changeOrders].sort((a, b) =>
    coSort === "date"
      ? b.createdAt.localeCompare(a.createdAt)
      : b.amount - a.amount
  );

  const chartData = sc.jobBreakdown.map((j) => ({
    name: j.jobAddress.split(" ").slice(0, 2).join(" "),
    fullAddress: j.jobAddress,
    Budgeted: j.budgeted,
    Paid: j.paid,
  }));

  const visibleCOs = showAllCOs ? sortedCOs : sortedCOs.slice(0, 5);
  const visibleMRs = showAllMRs ? sc.missingRequests : sc.missingRequests.slice(0, 5);

  return (
    <div>
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 mb-6 transition-colors"
      >
        <ChevronRight className="w-4 h-4 rotate-180" /> Back to all contractors
      </button>

      {/* Header */}
      <div className="flex items-start gap-4 mb-6">
        <div className="flex-1">
          <h2 className="text-2xl font-display font-bold text-slate-900">{sc.name}</h2>
          {sc.companyName && (
            <p className="text-slate-500">{sc.companyName}</p>
          )}
        </div>
        <Badge
          variant="outline"
          className={`text-sm font-medium ${ratingColor(sc.overallRating)}`}
        >
          {sc.overallRating === "green"
            ? "Good Standing"
            : sc.overallRating === "yellow"
            ? "Watch"
            : "At Risk"}
        </Badge>
      </div>

      {/* Budget Performance */}
      <Card className="border-slate-200 shadow-sm mb-6">
        <CardContent className="p-5">
          <SectionHeader>
            <TrendingUp className="w-3.5 h-3.5 text-blue-500" />
            Budget Performance
          </SectionHeader>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
            <StatCard label="Jobs Worked" value={String(sc.jobCount)} />
            <StatCard label="Total Budgeted" value={fmt(sc.totalBudgeted)} />
            <StatCard label="Total Paid" value={fmt(sc.totalPaid)} />
            <StatCard
              label="Variance"
              value={pct(sc.budgetVariancePct)}
              sub={`${fmtFull(sc.totalPaid - sc.totalBudgeted)} overall`}
              valueClass={varRatingColor(sc.budgetVariancePct)}
            />
          </div>

          <div className="flex gap-4 text-sm text-slate-500 mb-5">
            <span>
              <span className="font-semibold text-emerald-600">{sc.budgetPercentBreakdown.underBudget}</span> under budget
            </span>
            <span>
              <span className="font-semibold text-slate-900">{sc.budgetPercentBreakdown.atBudget}</span> at budget
            </span>
            <span>
              <span className="font-semibold text-red-600">{sc.budgetPercentBreakdown.overBudget}</span> over budget
            </span>
          </div>

          {chartData.length > 0 ? (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(v: number) => fmtFull(v)}
                    labelFormatter={(_, payload) =>
                      (payload?.[0]?.payload as { fullAddress?: string } | undefined)?.fullAddress ?? ""
                    }
                  />
                  <Legend />
                  <Bar dataKey="Budgeted" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Paid" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-slate-400 text-sm text-center py-6">Not enough data yet</p>
          )}
        </CardContent>
      </Card>

      {/* Change Orders */}
      <Card className="border-slate-200 shadow-sm mb-6">
        <CardContent className="p-5">
          <SectionHeader>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            Change Orders
          </SectionHeader>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
            <StatCard label="Total Requested" value={String(sc.coStats.total)} />
            <StatCard label="Approved" value={String(sc.coStats.approved)} valueClass="text-emerald-600" />
            <StatCard label="Rejected" value={String(sc.coStats.rejected)} valueClass="text-red-600" />
            <StatCard
              label="Approval Rate"
              value={`${sc.coStats.approvalRatePct.toFixed(0)}%`}
              valueClass={sc.coStats.approvalRatePct >= 70 ? "text-emerald-600" : "text-amber-600"}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-4">
            <StatCard label="Total Approved Value" value={fmt(sc.coStats.totalApprovedValue)} />
            <StatCard label="Avg Amount" value={fmt(sc.coStats.avgAmount)} />
            <StatCard label="Avg per Job" value={`${sc.coStats.avgPerJob.toFixed(1)}`} />
          </div>

          {sc.changeOrders.length > 0 ? (
            <>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-slate-500">
                  {sc.changeOrders.length} change order{sc.changeOrders.length !== 1 ? "s" : ""}
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCoSort("date")}
                    className={`text-xs px-2 py-1 rounded transition-colors ${
                      coSort === "date"
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Date
                  </button>
                  <button
                    onClick={() => setCoSort("amount")}
                    className={`text-xs px-2 py-1 rounded transition-colors ${
                      coSort === "amount"
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Amount
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {visibleCOs.map((co) => (
                  <div
                    key={co.id}
                    className="flex items-start justify-between gap-3 p-3 bg-slate-50 border border-slate-100 rounded-lg text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-0.5">
                        <span className="font-semibold text-slate-900">{co.trade}</span>
                        <Badge
                          variant="outline"
                          className={`text-xs ${
                            co.status === "approved"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : co.status === "rejected"
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {co.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 truncate">{co.description}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{co.jobAddress}</p>
                      {co.pmExplanation && (
                        <p className="text-xs text-slate-400 italic mt-0.5">PM: "{co.pmExplanation}"</p>
                      )}
                    </div>
                    <div className="font-bold text-slate-900 flex-shrink-0">{fmtFull(co.amount)}</div>
                  </div>
                ))}
              </div>
              {sortedCOs.length > 5 && (
                <button
                  onClick={() => setShowAllCOs((v) => !v)}
                  className="mt-2 text-xs text-primary hover:underline"
                >
                  {showAllCOs ? "Show less" : `Show all ${sortedCOs.length}`}
                </button>
              )}
            </>
          ) : (
            <p className="text-slate-400 text-sm text-center py-4">No change orders submitted</p>
          )}
        </CardContent>
      </Card>

      {/* Missing Line Items */}
      <Card className="border-slate-200 shadow-sm mb-6">
        <CardContent className="p-5">
          <SectionHeader>
            <FileText className="w-3.5 h-3.5 text-blue-500" />
            Missing Line Item Requests
          </SectionHeader>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
            <StatCard label="Total Submitted" value={String(sc.mrStats.total)} />
            <StatCard label="Approved" value={String(sc.mrStats.approved)} valueClass="text-emerald-600" />
            <StatCard label="Rejected" value={String(sc.mrStats.rejected)} valueClass="text-red-600" />
            <StatCard
              label="Avg per Job"
              value={sc.mrStats.avgPerJob.toFixed(1)}
              valueClass={rateRatingColor(sc.mrStats.avgPerJob)}
            />
          </div>

          {sc.mrStats.topTrades.length > 0 && (
            <div className="mb-4">
              <p className="text-xs text-slate-400 mb-2">Most common trades for missing items:</p>
              <div className="flex flex-wrap gap-2">
                {sc.mrStats.topTrades.slice(0, 5).map(({ trade, count }) => (
                  <span
                    key={trade}
                    className="text-xs px-2 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-full"
                  >
                    {trade} ({count})
                  </span>
                ))}
              </div>
            </div>
          )}

          {sc.missingRequests.length > 0 ? (
            <>
              <div className="space-y-2">
                {visibleMRs.map((mr) => (
                  <div
                    key={mr.id}
                    className="flex items-start justify-between gap-3 p-3 bg-amber-50 border border-amber-100 rounded-lg text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-0.5">
                        <span className="font-semibold text-slate-900">{mr.trade}</span>
                        <Badge
                          variant="outline"
                          className={`text-xs ${
                            mr.status === "approved"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : mr.status === "rejected"
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {mr.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 truncate">{mr.description}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{mr.jobAddress}</p>
                    </div>
                    <div className="font-bold text-amber-800 flex-shrink-0">
                      {fmtFull(mr.pmAdjustedAmount ?? mr.quotedAmount)}
                    </div>
                  </div>
                ))}
              </div>
              {sc.missingRequests.length > 5 && (
                <button
                  onClick={() => setShowAllMRs((v) => !v)}
                  className="mt-2 text-xs text-primary hover:underline"
                >
                  {showAllMRs ? "Show less" : `Show all ${sc.missingRequests.length}`}
                </button>
              )}
            </>
          ) : (
            <p className="text-slate-400 text-sm text-center py-4">No missing line item requests submitted</p>
          )}
        </CardContent>
      </Card>

      {/* Draw Requests */}
      <Card className="border-slate-200 shadow-sm mb-6">
        <CardContent className="p-5">
          <SectionHeader>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            Draw Requests
          </SectionHeader>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatCard label="Total Submitted" value={String(sc.drawStats.total)} />
            <StatCard label="Approved / Paid" value={String(sc.drawStats.approved)} valueClass="text-emerald-600" />
            <StatCard label="Rejected" value={String(sc.drawStats.rejected)} valueClass="text-red-600" />
            <StatCard
              label="Rejection Rate"
              value={`${sc.drawStats.rejectionRatePct.toFixed(0)}%`}
              valueClass={sc.drawStats.rejectionRatePct > 20 ? "text-red-600" : "text-emerald-600"}
            />
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4">
            <StatCard
              label="Avg % Requested per Draw"
              value={`${sc.drawStats.avgPercentPerDraw.toFixed(1)}%`}
            />
            <StatCard
              label="Avg Draws per Job"
              value={sc.drawStats.avgDrawsPerJob.toFixed(1)}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ScorecardTab() {
  const { data, isLoading } = useScorecards();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortAsc, setSortAsc] = useState(true);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
        <p>Loading scorecards…</p>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return <EmptyState message="No contractor data yet. Add contractors and job line items to see scorecards." />;
  }

  const selected = data.find((sc) => sc.contractorId === selectedId);

  if (selected) {
    return (
      <DetailScorecard
        sc={selected}
        onBack={() => setSelectedId(null)}
      />
    );
  }

  const sorted = [...data].sort((a, b) => {
    let av = 0, bv = 0;
    if (sortKey === "name") return sortAsc ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
    if (sortKey === "jobCount") { av = a.jobCount; bv = b.jobCount; }
    if (sortKey === "variance") { av = a.budgetVariancePct; bv = b.budgetVariancePct; }
    if (sortKey === "coRate") { av = a.coRate; bv = b.coRate; }
    if (sortKey === "mrRate") { av = a.mrRate; bv = b.mrRate; }
    return sortAsc ? av - bv : bv - av;
  });

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((v) => !v);
    else { setSortKey(key); setSortAsc(true); }
  }

  function SortBtn({ label, k }: { label: string; k: SortKey }) {
    return (
      <button
        onClick={() => toggleSort(k)}
        className={`flex items-center gap-1 text-xs px-2 py-1 rounded transition-colors ${
          sortKey === k
            ? "bg-slate-900 text-white"
            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
        }`}
      >
        {label}
        <ArrowUpDown className="w-3 h-3" />
      </button>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-5">
        <span className="text-xs text-slate-400 self-center">Sort:</span>
        <SortBtn label="Name" k="name" />
        <SortBtn label="Jobs" k="jobCount" />
        <SortBtn label="Variance" k="variance" />
        <SortBtn label="CO Rate" k="coRate" />
        <SortBtn label="MR Rate" k="mrRate" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {sorted.map((sc) => (
          <ContractorSummaryCard
            key={sc.contractorId}
            sc={sc}
            onExpand={() => setSelectedId(sc.contractorId)}
          />
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  TAB 3 — PORTFOLIO TRENDS
// ═══════════════════════════════════════════════════════════════════════════════

type Period = "3m" | "6m" | "12m" | "all";

const PERIODS: { value: Period; label: string }[] = [
  { value: "3m", label: "Last 3 months" },
  { value: "6m", label: "Last 6 months" },
  { value: "12m", label: "Last 12 months" },
  { value: "all", label: "All time" },
];

const JOB_STATUSES = [
  { value: "all", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "complete", label: "Complete" },
  { value: "under_contract", label: "Under Contract" },
  { value: "under_renovation", label: "Under Renovation" },
  { value: "listed", label: "Listed" },
  { value: "closed", label: "Closed" },
  { value: "archived", label: "Archived" },
];

function PortfolioTab() {
  const [period, setPeriod] = useState<Period>("all");
  const [jobStatus, setJobStatus] = useState("all");
  const { data, isLoading } = usePortfolioTrends(period, jobStatus === "all" ? undefined : jobStatus);

  return (
    <div>
      {/* Period and Status selectors */}
      <div className="mb-6 space-y-4">
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wider mb-2">Time Period</p>
          <div className="flex gap-1 p-1 bg-slate-100 rounded-xl w-fit overflow-x-auto">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  period === p.value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wider mb-2">Job Status</p>
          <select
            value={jobStatus}
            onChange={(e) => setJobStatus(e.target.value)}
            className="px-4 py-2 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 bg-white shadow-sm outline-none focus:ring-2 focus:ring-primary/20"
          >
            {JOB_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
          <p>Loading trends…</p>
        </div>
      ) : !data || data.jobCount === 0 ? (
        <EmptyState message="No job data found for this time period." />
      ) : (
        <div className="space-y-6">
          {/* Budget health summary */}
          <Card className="border-slate-200 shadow-sm bg-slate-900 text-white">
            <CardContent className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-5 h-5 text-amber-400" />
                <h3 className="font-display font-bold text-lg text-white">Overall Budget Health</h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Jobs</div>
                  <div className="text-xl font-bold text-white font-display">{data.jobCount}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Total Budgeted</div>
                  <div className="text-xl font-bold text-white font-display">{fmt(data.totalBudgeted)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Total Authorized</div>
                  <div className="text-xl font-bold text-amber-400 font-display">{fmt(data.totalAuthorized)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Variance</div>
                  <div
                    className={`text-xl font-bold font-display ${
                      data.totalVariancePct > 10 ? "text-red-400" : "text-emerald-400"
                    }`}
                  >
                    {pct(data.totalVariancePct)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Variance % per job line chart */}
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-5">
              <SectionHeader>
                <TrendingUp className="w-3.5 h-3.5 text-blue-500" />
                Variance % Per Job Over Time
              </SectionHeader>
              {data.jobVarianceSeries.length < 2 ? (
                <p className="text-slate-400 text-sm text-center py-8">Not enough data yet</p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={data.jobVarianceSeries.map((j) => ({
                        name: j.jobAddress.split(" ").slice(0, 2).join(" "),
                        fullAddress: j.jobAddress,
                        "Variance %": parseFloat(j.variancePct.toFixed(1)),
                      }))}
                      margin={{ top: 5, right: 10, left: 5, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(v: number) => [`${v.toFixed(1)}%`, "Variance"]}
                        labelFormatter={(_, payload) =>
                          (payload?.[0]?.payload as { fullAddress?: string } | undefined)?.fullAddress ?? ""
                        }
                      />
                      <Line
                        type="monotone"
                        dataKey="Variance %"
                        stroke="#f59e0b"
                        strokeWidth={2}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* CO trends */}
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-5">
              <SectionHeader>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                Change Order Volume by Month
              </SectionHeader>
              {data.coByMonth.length === 0 ? (
                <p className="text-slate-400 text-sm text-center py-8">No change orders in this period</p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.coByMonth} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="count" orientation="left" tick={{ fontSize: 11 }} />
                      <YAxis
                        yAxisId="value"
                        orientation="right"
                        tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip formatter={(v: number, name) => name === "count" ? [v, "# COs"] : [fmtFull(v), "Total Value"]} />
                      <Legend />
                      <Bar yAxisId="count" dataKey="count" name="# COs" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                      <Bar yAxisId="value" dataKey="value" name="Total Value" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Missing item trends */}
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-5">
              <SectionHeader>
                <FileText className="w-3.5 h-3.5 text-purple-500" />
                Missing Line Item Requests by Month
              </SectionHeader>
              {data.mrByMonth.length === 0 ? (
                <p className="text-slate-400 text-sm text-center py-8">No missing requests in this period</p>
              ) : (
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.mrByMonth} margin={{ top: 5, right: 10, left: 5, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v: number) => [v, "Requests"]} />
                      <Line type="monotone" dataKey="count" name="Requests" stroke="#8b5cf6" strokeWidth={2} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Contractor spend distribution */}
          {data.contractorSpend.length > 0 && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-5">
                <SectionHeader>
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  Total Paid Out by Contractor
                </SectionHeader>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.contractorSpend}
                      layout="vertical"
                      margin={{ top: 5, right: 50, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis type="number" tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={80} />
                      <Tooltip formatter={(v: number) => fmtFull(v)} />
                      <Bar dataKey="total" name="Paid Out" fill="#10b981" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Vendor payments */}
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-5">
              <SectionHeader>
                <Wrench className="w-3.5 h-3.5 text-slate-500" />
                Vendor Payment Requests by Month
              </SectionHeader>
              {data.vendorByMonth.length === 0 ? (
                <p className="text-slate-400 text-sm text-center py-8">No vendor payments in this period</p>
              ) : (
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.vendorByMonth} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v: number, name) => name === "count" ? [v, "# Payments"] : [fmtFull(v), "Total Value"]} />
                      <Legend />
                      <Bar dataKey="count" name="# Payments" fill="#64748b" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="value" name="Total Value" fill="#f97316" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  TAB 4 — TRADE GROUP ANALYSIS
// ═══════════════════════════════════════════════════════════════════════════════

type TradeSort = "problemScore" | "trade" | "jobCount" | "totalBudgeted" | "avgVariancePct" | "totalChangeOrders" | "totalMissingRequests";

function TradeDetailPanel({ row, onClose }: { row: TradeRow; onClose: () => void }) {
  const chartData = row.jobBreakdown.map((j) => ({
    name: j.jobAddress.split(" ").slice(0, 2).join(" "),
    fullAddress: j.jobAddress,
    Budgeted: j.budgeted,
    Authorized: j.authorized,
  }));

  const trendData = row.jobBreakdown.map((j) => ({
    name: j.jobAddress.split(" ").slice(0, 2).join(" "),
    fullAddress: j.jobAddress,
    "Variance %": parseFloat(j.variancePct.toFixed(1)),
  }));

  return (
    <div className="border border-slate-200 rounded-xl p-5 bg-slate-50 mt-2">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-display font-bold text-slate-900">{row.trade}</h3>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-xs">
          Close
        </button>
      </div>

      {/* Per-job breakdown chart */}
      {chartData.length > 0 && (
        <div className="mb-5">
          <p className="text-xs text-slate-400 mb-2 uppercase tracking-wider">Budgeted vs Authorized per Job</p>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 10 }} />
                <Tooltip
                  formatter={(v: number) => fmtFull(v)}
                  labelFormatter={(_, pl) => (pl?.[0]?.payload as { fullAddress?: string } | undefined)?.fullAddress ?? ""}
                />
                <Legend />
                <Bar dataKey="Budgeted" fill="#94a3b8" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Authorized" fill="#f59e0b" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Variance trend */}
      {trendData.length >= 2 && (
        <div className="mb-5">
          <p className="text-xs text-slate-400 mb-2 uppercase tracking-wider">Variance % Trend</p>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number) => [`${v.toFixed(1)}%`, "Variance"]} />
                <Line type="monotone" dataKey="Variance %" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Change orders list */}
      {row.changeOrders.length > 0 && (
        <div className="mb-4">
          <p className="text-xs text-slate-400 mb-2 uppercase tracking-wider">Change Orders ({row.changeOrders.length})</p>
          <div className="space-y-1.5">
            {row.changeOrders.slice(0, 5).map((co) => (
              <div key={co.id} className="flex justify-between items-start p-2.5 bg-white border border-slate-100 rounded-lg text-xs">
                <div>
                  <span className="font-semibold text-slate-800">{co.jobAddress}</span>
                  <span className="text-slate-400 mx-1">—</span>
                  <span className="text-slate-600">{co.contractorName}</span>
                  <p className="text-slate-500 mt-0.5">{co.description}</p>
                  {co.pmExplanation && <p className="text-slate-400 italic">PM: "{co.pmExplanation}"</p>}
                </div>
                <span className="font-bold text-slate-900 flex-shrink-0 ml-3">{fmtFull(co.amount)}</span>
              </div>
            ))}
            {row.changeOrders.length > 5 && (
              <p className="text-xs text-slate-400">+ {row.changeOrders.length - 5} more</p>
            )}
          </div>
        </div>
      )}

      {/* Missing requests list */}
      {row.missingRequests.length > 0 && (
        <div>
          <p className="text-xs text-slate-400 mb-2 uppercase tracking-wider">Missing Item Requests ({row.missingRequests.length})</p>
          <div className="space-y-1.5">
            {row.missingRequests.slice(0, 5).map((mr) => (
              <div key={mr.id} className="flex justify-between items-start p-2.5 bg-amber-50 border border-amber-100 rounded-lg text-xs">
                <div>
                  <span className="font-semibold text-slate-800">{mr.jobAddress}</span>
                  <span className="text-slate-400 mx-1">—</span>
                  <span className="text-slate-600">{mr.contractorName}</span>
                  <p className="text-slate-500 mt-0.5">{mr.description}</p>
                </div>
                <span className="font-bold text-amber-800 flex-shrink-0 ml-3">{fmtFull(mr.quotedAmount)}</span>
              </div>
            ))}
            {row.missingRequests.length > 5 && (
              <p className="text-xs text-slate-400">+ {row.missingRequests.length - 5} more</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TradeTab() {
  const { data, isLoading } = useTradeAnalysis();
  const [tradeSort, setTradeSort] = useState<TradeSort>("problemScore");
  const [tradeAsc, setTradeAsc] = useState(false);
  const [expandedTrade, setExpandedTrade] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
        <p>Loading trade analysis…</p>
      </div>
    );
  }

  if (!data || data.trades.length === 0) {
    return <EmptyState message="No trade data yet. Add line items to jobs to start seeing trade analysis." />;
  }

  const sorted = [...data.trades].sort((a, b) => {
    const av = a[tradeSort] as number | string;
    const bv = b[tradeSort] as number | string;
    if (typeof av === "string") {
      return tradeAsc ? (av as string).localeCompare(bv as string) : (bv as string).localeCompare(av as string);
    }
    return tradeAsc ? (av as number) - (bv as number) : (bv as number) - (av as number);
  });

  function toggleSort(k: TradeSort) {
    if (tradeSort === k) setTradeAsc((v) => !v);
    else { setTradeSort(k); setTradeAsc(k === "trade"); }
  }

  function ColHeader({
    label,
    k,
    align = "left",
  }: {
    label: string;
    k: TradeSort;
    align?: "left" | "right";
  }) {
    return (
      <th
        className={`px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400 cursor-pointer hover:text-slate-700 select-none ${align === "right" ? "text-right" : "text-left"}`}
        onClick={() => toggleSort(k)}
      >
        <span className="inline-flex items-center gap-1">
          {label}
          {tradeSort === k && <ArrowUpDown className="w-3 h-3" />}
        </span>
      </th>
    );
  }

  const { weakness } = data;

  return (
    <div>
      {/* SOW Weakness Summary */}
      <Card className="border-slate-200 shadow-sm mb-6 bg-amber-50 border-amber-200">
        <CardContent className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            <h3 className="font-display font-bold text-slate-900">SOW Weakness Summary</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Top CO Rate</p>
              {weakness.top3ByCO.map((t) => (
                <div key={t.trade} className="flex justify-between text-sm mb-1">
                  <span className="text-slate-700">{t.trade}</span>
                  <span className={`font-semibold ${rateRatingColor(t.value)}`}>{t.value.toFixed(1)}/job</span>
                </div>
              ))}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Top Missing Request Rate</p>
              {weakness.top3ByMR.map((t) => (
                <div key={t.trade} className="flex justify-between text-sm mb-1">
                  <span className="text-slate-700">{t.trade}</span>
                  <span className={`font-semibold ${rateRatingColor(t.value)}`}>{t.value.toFixed(1)}/job</span>
                </div>
              ))}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Top Variance %</p>
              {weakness.top3ByVariance.map((t) => (
                <div key={t.trade} className="flex justify-between text-sm mb-1">
                  <span className="text-slate-700">{t.trade}</span>
                  <span className={`font-semibold ${varRatingColor(t.value)}`}>{t.value.toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </div>
          {weakness.top3ByCO.length > 0 && (
            <p className="text-sm text-slate-600 italic">
              {weakness.top3ByCO[0]?.trade} has the highest change order rate at{" "}
              {weakness.top3ByCO[0]?.value.toFixed(1)} per job.
              {weakness.top3ByMR[0]?.trade !== weakness.top3ByCO[0]?.trade &&
                ` ${weakness.top3ByMR[0]?.trade} has the most missing line item requests.`}
              {" "}These trades may need more detailed SOW templates.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Trade Table — mobile cards */}
      <div className="sm:hidden space-y-3">
        {sorted.map((row) => {
          const isExpanded = expandedTrade === row.trade;
          return (
            <div
              key={row.trade}
              className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm cursor-pointer"
              onClick={() => setExpandedTrade(isExpanded ? null : row.trade)}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <span className="font-semibold text-slate-900 text-sm">{row.trade}</span>
                <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold flex-shrink-0 ${scoreColor(row.problemScore)}`}>
                  Score {row.problemScore.toFixed(0)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600">
                <span>Jobs: <strong className="text-slate-800">{row.jobCount}</strong></span>
                <span className={`font-medium ${varRatingColor(row.avgVariancePct)}`}>Avg Var: {pct(row.avgVariancePct)}</span>
                <span>COs: <strong className="text-slate-800">{row.totalChangeOrders}</strong></span>
                <span>MRs: <strong className="text-slate-800">{row.totalMissingRequests}</strong></span>
                <span className="col-span-2 text-slate-500">Budgeted: <strong className="text-slate-800">{fmt(row.totalBudgeted)}</strong></span>
              </div>
              {isExpanded && (
                <div className="border-t border-slate-100 mt-3 pt-3">
                  <TradeDetailPanel row={row} onClose={() => setExpandedTrade(null)} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Trade Table — desktop */}
      <div className="hidden sm:block overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <ColHeader label="Trade" k="trade" />
              <ColHeader label="Jobs" k="jobCount" align="right" />
              <ColHeader label="Budgeted" k="totalBudgeted" align="right" />
              <ColHeader label="Authorized" k="totalBudgeted" align="right" />
              <ColHeader label="Avg Var %" k="avgVariancePct" align="right" />
              <ColHeader label="COs" k="totalChangeOrders" align="right" />
              <ColHeader label="MRs" k="totalMissingRequests" align="right" />
              <ColHeader label="Problem Score" k="problemScore" align="right" />
              <th className="px-3 py-2 w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {sorted.map((row) => {
              const isExpanded = expandedTrade === row.trade;
              return (
                <Fragment key={row.trade}>
                  <tr
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                    onClick={() => setExpandedTrade(isExpanded ? null : row.trade)}
                  >
                    <td className="px-3 py-3 font-medium text-slate-900">{row.trade}</td>
                    <td className="px-3 py-3 text-right text-slate-600">{row.jobCount}</td>
                    <td className="px-3 py-3 text-right text-slate-600">{fmt(row.totalBudgeted)}</td>
                    <td className="px-3 py-3 text-right text-slate-600">{fmt(row.totalAuthorized)}</td>
                    <td className={`px-3 py-3 text-right font-semibold ${varRatingColor(row.avgVariancePct)}`}>
                      {pct(row.avgVariancePct)}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-600">{row.totalChangeOrders}</td>
                    <td className="px-3 py-3 text-right text-slate-600">{row.totalMissingRequests}</td>
                    <td className="px-3 py-3 text-right">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${scoreColor(row.problemScore)}`}
                      >
                        {row.problemScore.toFixed(0)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      )}
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr>
                      <td colSpan={9} className="px-3 pb-3">
                        <TradeDetailPanel
                          row={row}
                          onClose={() => setExpandedTrade(null)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  TAB 5 — COST ACCURACY
// ═══════════════════════════════════════════════════════════════════════════════

function CostAccuracyTab() {
  const [filter, setFilter] = useState<"flagged" | "all" | "unreviewed">("flagged");
  const [templateFilter, setTemplateFilter] = useState<number | undefined>(undefined);
  const [tradeFilter, setTradeFilter] = useState("");
  const { data: templates } = useTemplates();
  const { data: logs, isLoading } = useCostAccuracyLogs(filter, templateFilter, tradeFilter || undefined);
  const { data: summaries } = useCostAccuracySummary();
  const markReviewed = useMarkReviewed();
  const { toast } = useToast();

  const totalFlagged = summaries?.reduce((s, t) => s + t.totalFlagged, 0) ?? 0;
  const totalUnreviewed = summaries?.reduce((s, t) => s + t.totalUnreviewed, 0) ?? 0;
  const templatesWithFlags = summaries?.filter((t) => t.totalFlagged > 0).length ?? 0;
  const avgVariance =
    (summaries?.filter((t) => t.totalFlagged > 0).reduce((s, t) => s + t.avgVariancePercent, 0) ?? 0) /
    Math.max(1, summaries?.filter((t) => t.totalFlagged > 0).length ?? 1);

  const handleMarkReviewed = async (id: number) => {
    try {
      await markReviewed.mutateAsync({ id, updateTemplate: false });
      toast({ title: "Marked as reviewed" });
    } catch {
      toast({ title: "Failed to mark reviewed", variant: "destructive" });
    }
  };

  const handleUpdateTemplate = async (id: number, newPrice: string) => {
    try {
      await markReviewed.mutateAsync({ id, updateTemplate: true });
      toast({ title: `Template price updated to ${fmtFull(parseFloat(newPrice))}` });
    } catch {
      toast({ title: "Failed to update template price", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Flagged Items" value={String(totalFlagged)} sub="variance > 15%" valueClass={totalFlagged > 0 ? "text-red-600" : "text-emerald-600"} />
        <StatCard label="Unreviewed" value={String(totalUnreviewed)} sub="pending review" valueClass={totalUnreviewed > 0 ? "text-amber-600" : "text-emerald-600"} />
        <StatCard label="Templates Affected" value={String(templatesWithFlags)} sub="with flagged items" />
        <StatCard label="Avg Variance" value={`${avgVariance >= 0 ? "+" : ""}${avgVariance.toFixed(1)}%`} sub="across flagged items" valueClass={Math.abs(avgVariance) > 15 ? "text-red-600" : "text-amber-600"} />
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
          {(["flagged", "all", "unreviewed"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize ${filter === f ? "bg-white shadow-sm text-slate-900" : "text-slate-500 hover:text-slate-700"}`}
            >
              {f === "flagged" ? "Flagged Only" : f === "unreviewed" ? "Unreviewed" : "All"}
            </button>
          ))}
        </div>

        <select
          value={templateFilter ?? ""}
          onChange={(e) => setTemplateFilter(e.target.value ? parseInt(e.target.value) : undefined)}
          className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary/20 bg-white"
        >
          <option value="">All Templates</option>
          {templates?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>

        <input
          type="text"
          placeholder="Filter by trade…"
          value={tradeFilter}
          onChange={(e) => setTradeFilter(e.target.value)}
          className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary/20 bg-white"
        />
      </div>

      {/* Flagged items — mobile cards */}
      {!isLoading && logs && logs.length > 0 && (
        <div className="sm:hidden space-y-3">
          {logs.map((log) => {
            const vp = parseFloat(log.variancePercent);
            const vColor = Math.abs(vp) > 15 ? "text-red-600 font-semibold" : Math.abs(vp) > 10 ? "text-amber-600" : "text-emerald-600";
            return (
              <div key={log.id} className={`bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-2 ${log.reviewed ? "opacity-50" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 text-sm truncate">{log.templateItemTrade ?? "—"}</p>
                    <p className="text-xs text-slate-500 truncate">{log.templateItemDescription ?? "—"}</p>
                  </div>
                  <span className={`text-sm font-bold flex-shrink-0 ${vColor}`}>{vp >= 0 ? "+" : ""}{vp.toFixed(1)}%</span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="truncate">Template: <strong className="text-slate-800">{log.templateName ?? "—"}</strong></span>
                  <span className="truncate">Job: <strong className="text-slate-800">{log.jobAddress ?? "—"}</strong></span>
                  <span>Template $/u: <strong className="text-slate-800">{fmtFull(parseFloat(log.templateUnitCost))}</strong></span>
                  <span>Actual $/u: <strong className="text-slate-800">{fmtFull(parseFloat(log.actualUnitCost))}</strong></span>
                </div>
                {log.reviewed ? (
                  <span className="inline-flex items-center gap-1 text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Reviewed
                  </span>
                ) : log.flagged ? (
                  <span className="inline-flex items-center gap-1 text-xs bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full">
                    <AlertTriangle className="w-3 h-3" /> Flagged
                  </span>
                ) : null}
                {!log.reviewed && (
                  <div className="flex gap-2 pt-1 flex-wrap">
                    <Button size="sm" variant="outline" className="h-8 text-xs flex-1" disabled={markReviewed.isPending} onClick={() => handleMarkReviewed(log.id)}>
                      <CheckSquare className="w-3 h-3 mr-1" /> Mark Reviewed
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 text-xs border-primary/30 text-primary hover:bg-primary/5 flex-1" disabled={markReviewed.isPending} onClick={() => handleUpdateTemplate(log.id, log.actualUnitCost)}>
                      <RefreshCw className="w-3 h-3 mr-1" /> Update Price
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Flagged items table — desktop */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="w-8 h-8 text-primary animate-spin" /></div>
      ) : !logs || logs.length === 0 ? (
        <EmptyState message={filter === "flagged" ? "No flagged items. Template unit costs are within 15% of actual costs." : "No cost accuracy data yet. Mark a job complete to generate comparisons."} />
      ) : (
        <div className="hidden sm:block bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60">
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Template</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Trade</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Description</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Template $/unit</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Actual $/unit</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Variance</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Job</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Status</th>
                  <th className="px-4 py-3 w-48"></th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const vp = parseFloat(log.variancePercent);
                  const vColor = Math.abs(vp) > 15 ? "text-red-600 font-semibold" : Math.abs(vp) > 10 ? "text-amber-600" : "text-emerald-600";
                  return (
                    <tr key={log.id} className={`border-b border-slate-100 transition-colors ${log.reviewed ? "opacity-50 bg-slate-50" : "hover:bg-slate-50/60"}`}>
                      <td className="px-4 py-3 text-slate-700 font-medium whitespace-nowrap">{log.templateName ?? "—"}</td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{log.templateItemTrade ?? "—"}</td>
                      <td className="px-4 py-3 text-slate-600">{log.templateItemDescription ?? "—"}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{fmtFull(parseFloat(log.templateUnitCost))}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{fmtFull(parseFloat(log.actualUnitCost))}</td>
                      <td className={`px-4 py-3 text-right ${vColor}`}>
                        {vp >= 0 ? "+" : ""}{vp.toFixed(1)}%
                        <div className="text-xs text-slate-400 font-normal">{parseFloat(log.varianceAmount) >= 0 ? "+" : ""}{fmtFull(parseFloat(log.varianceAmount))}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{log.jobAddress ?? "—"}</td>
                      <td className="px-4 py-3">
                        {log.reviewed ? (
                          <span className="inline-flex items-center gap-1 text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3 h-3" /> Reviewed
                          </span>
                        ) : log.flagged ? (
                          <span className="inline-flex items-center gap-1 text-xs bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full">
                            <AlertTriangle className="w-3 h-3" /> Flagged
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        {!log.reviewed && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              disabled={markReviewed.isPending}
                              onClick={() => handleMarkReviewed(log.id)}
                            >
                              <CheckSquare className="w-3 h-3 mr-1" /> Mark Reviewed
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs border-primary/30 text-primary hover:bg-primary/5"
                              disabled={markReviewed.isPending}
                              onClick={() => handleUpdateTemplate(log.id, log.actualUnitCost)}
                            >
                              <RefreshCw className="w-3 h-3 mr-1" /> Update Template Price
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Summary per template */}
      {summaries && summaries.some((s) => s.totalFlagged > 0) && (
        <div className="space-y-3">
          <SectionHeader><BarChart3 className="w-4 h-4" />Summary per Template</SectionHeader>
          {summaries.filter((s) => s.totalFlagged > 0).map((s) => (
            <div key={s.templateId} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="flex items-start justify-between gap-4 mb-2">
                <div className="font-semibold text-slate-900">{s.templateName}</div>
                <div className="flex gap-3 text-xs shrink-0">
                  <span className="text-red-600">{s.totalFlagged} flagged</span>
                  <span className="text-slate-500">{s.totalUnreviewed} unreviewed</span>
                  <span className={`font-medium ${Math.abs(s.avgVariancePercent) > 15 ? "text-red-600" : "text-amber-600"}`}>
                    avg {s.avgVariancePercent >= 0 ? "+" : ""}{s.avgVariancePercent.toFixed(1)}%
                  </span>
                </div>
              </div>
              {s.tradeNotes.length > 0 && (
                <ul className="space-y-1 mt-2">
                  {s.tradeNotes.map((note, i) => (
                    <li key={i} className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded px-3 py-1.5 flex items-center gap-2">
                      <AlertTriangle className="w-3 h-3 text-amber-500 flex-shrink-0" />{note}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Timeline Tab ─────────────────────────────────────────────────────────────

// Parse "YYYY-MM-DD" in local time to avoid UTC midnight shifting dates
function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function fmtLocalDate(s: string): string {
  return parseLocalDate(s).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function daysBetween(start: string, end: string): number {
  const s = parseLocalDate(start);
  const e = parseLocalDate(end);
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
}

type GapEntry = { type: "gap"; days: number; isLong: boolean };
type TimelineEntry = (ProjectTimelineItem & { clampedEnd: string }) | GapEntry;

function isGap(e: TimelineEntry): e is GapEntry {
  return (e as GapEntry).type === "gap";
}

function buildTimeline(items: ProjectTimelineItem[]): TimelineEntry[] {
  const sorted = [...items].sort(
    (a, b) =>
      parseLocalDate(a.effectiveStart).getTime() -
      parseLocalDate(b.effectiveStart).getTime()
  );

  const result: TimelineEntry[] = [];
  let latestEnd: Date | null = null;

  for (const item of sorted) {
    const start = parseLocalDate(item.effectiveStart);
    const clampedEnd =
      item.effectiveEnd < item.effectiveStart
        ? item.effectiveStart
        : item.effectiveEnd;
    const end = parseLocalDate(clampedEnd);

    if (latestEnd !== null && start > latestEnd) {
      const gapDays = Math.round(
        (start.getTime() - latestEnd.getTime()) / 86400000
      );
      if (gapDays >= 2) {
        result.push({ type: "gap", days: gapDays, isLong: gapDays > 7 });
      }
    }

    result.push({ ...item, clampedEnd });
    if (latestEnd === null || end > latestEnd) latestEnd = end;
  }

  return result;
}

function buildSummary(items: ProjectTimelineItem[]) {
  if (!items.length) return null;

  const starts = items.map((i) => parseLocalDate(i.effectiveStart).getTime());
  const ends = items.map((i) => {
    const clamped =
      i.effectiveEnd < i.effectiveStart ? i.effectiveStart : i.effectiveEnd;
    return parseLocalDate(clamped).getTime();
  });

  const minStart = Math.min(...starts);
  const maxEnd = Math.max(...ends);
  const totalDurationDays =
    Math.round((maxEnd - minStart) / 86400000) + 1;

  // Count distinct calendar days covered by at least one item
  const daySet = new Set<string>();
  for (const item of items) {
    const s = parseLocalDate(item.effectiveStart);
    const clamped =
      item.effectiveEnd < item.effectiveStart
        ? item.effectiveStart
        : item.effectiveEnd;
    const e = parseLocalDate(clamped);
    let d = new Date(s);
    while (d <= e) {
      daySet.add(
        `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
      );
      d = new Date(d.getTime() + 86400000);
    }
  }
  const activeWorkDays = daySet.size;
  const totalGapDays = Math.max(0, totalDurationDays - activeWorkDays);

  const longestTradeDays = Math.max(
    ...items.map((item) => {
      const clamped =
        item.effectiveEnd < item.effectiveStart
          ? item.effectiveStart
          : item.effectiveEnd;
      return daysBetween(item.effectiveStart, clamped);
    })
  );

  return { totalDurationDays, activeWorkDays, totalGapDays, longestTradeDays };
}

// ─── Trade Group Aggregation ──────────────────────────────────────────────────

function aggregateByTradeGroup(items: ProjectTimelineItem[]): ProjectTimelineItem[] {
  const grouped = new Map<string, ProjectTimelineItem[]>();
  for (const item of items) {
    const bucket = grouped.get(item.tradeGroup) ?? [];
    bucket.push(item);
    grouped.set(item.tradeGroup, bucket);
  }

  const result: ProjectTimelineItem[] = [];
  let idCounter = -1;

  for (const [tradeGroup, groupItems] of grouped) {
    const clamped = groupItems.map((i) => ({
      start: i.effectiveStart,
      end: i.effectiveEnd < i.effectiveStart ? i.effectiveStart : i.effectiveEnd,
    }));

    const minStart = clamped.reduce(
      (min, c) => (c.start < min ? c.start : min),
      clamped[0].start
    );
    const maxEnd = clamped.reduce(
      (max, c) => (c.end > max ? c.end : max),
      clamped[0].end
    );

    const uniqueContractors = [...new Set(groupItems.map((i) => i.contractorName))];
    const hasVerifiedDates = groupItems.some((i) => i.hasVerifiedDates);
    const totalAmount = groupItems.reduce((s, i) => s + i.totalAmount, 0);

    result.push({
      lineItemId: idCounter--,
      jobId: groupItems[0].jobId,
      jobAddress: groupItems[0].jobAddress,
      itemName: tradeGroup,
      description: `${groupItems.length} line item${groupItems.length !== 1 ? "s" : ""}`,
      tradeGroup,
      contractorName:
        uniqueContractors.length === 1
          ? uniqueContractors[0]
          : `${uniqueContractors.length} contractors`,
      effectiveStart: minStart,
      effectiveEnd: maxEnd,
      hasVerifiedDates,
      totalAmount,
    });
  }

  return result;
}

// ─── Gantt Chart ──────────────────────────────────────────────────────────────

const GANTT_PALETTE = [
  { bar: "#60a5fa", border: "#3b82f6", text: "#1e3a5f" },
  { bar: "#a78bfa", border: "#7c3aed", text: "#2e1065" },
  { bar: "#34d399", border: "#059669", text: "#064e3b" },
  { bar: "#fbbf24", border: "#d97706", text: "#451a03" },
  { bar: "#f87171", border: "#dc2626", text: "#450a0a" },
  { bar: "#22d3ee", border: "#0891b2", text: "#083344" },
  { bar: "#f472b6", border: "#db2777", text: "#500724" },
  { bar: "#fb923c", border: "#ea580c", text: "#431407" },
  { bar: "#2dd4bf", border: "#0d9488", text: "#042f2e" },
  { bar: "#818cf8", border: "#4f46e5", text: "#1e1b4b" },
];

const HOLDING_COST_PER_DAY = 85;

function todayLocal(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function GanttChart({ items }: { items: ProjectTimelineItem[] }) {
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  if (!items.length) return null;

  const clampedItems = [...items]
    .sort(
      (a, b) =>
        parseLocalDate(a.effectiveStart).getTime() -
        parseLocalDate(b.effectiveStart).getTime()
    )
    .map((item) => ({
      ...item,
      clampedEnd:
        item.effectiveEnd < item.effectiveStart
          ? item.effectiveStart
          : item.effectiveEnd,
    }));

  const minStart = parseLocalDate(clampedItems[0].effectiveStart);
  const maxEnd = clampedItems.reduce((max, item) => {
    const end = parseLocalDate(item.clampedEnd);
    return end > max ? end : max;
  }, parseLocalDate(clampedItems[0].clampedEnd));

  const totalDays =
    Math.round((maxEnd.getTime() - minStart.getTime()) / 86400000) + 1;
  const pixelsPerDay = Math.max(18, Math.min(40, 900 / totalDays));
  const chartWidth = Math.max(600, Math.ceil(totalDays * pixelsPerDay));

  const toLeft = (dateStr: string) => {
    const d = parseLocalDate(dateStr);
    const days = Math.round((d.getTime() - minStart.getTime()) / 86400000);
    return (days / totalDays) * 100;
  };
  const toWidth = (startStr: string, endStr: string) => {
    const days =
      Math.round(
        (parseLocalDate(endStr).getTime() -
          parseLocalDate(startStr).getTime()) /
          86400000
      ) + 1;
    return Math.max((1 / totalDays) * 100, (days / totalDays) * 100);
  };

  // Month header segments
  const months: { label: string; left: number; width: number }[] = [];
  let cursor = new Date(minStart.getFullYear(), minStart.getMonth(), 1);
  while (cursor <= maxEnd) {
    const monthStart = new Date(Math.max(cursor.getTime(), minStart.getTime()));
    const nextMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    const monthEnd = new Date(Math.min(nextMonth.getTime() - 86400000, maxEnd.getTime()));
    const leftDays = Math.round((monthStart.getTime() - minStart.getTime()) / 86400000);
    const widthDays = Math.round((monthEnd.getTime() - monthStart.getTime()) / 86400000) + 1;
    months.push({
      label: cursor.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
      left: (leftDays / totalDays) * 100,
      width: (widthDays / totalDays) * 100,
    });
    cursor = nextMonth;
  }

  // Gap bands
  const gaps: { left: number; width: number; days: number; leftPx: number; widthPx: number }[] = [];
  let latestEnd: Date | null = null;
  for (const item of clampedItems) {
    const start = parseLocalDate(item.effectiveStart);
    const end = parseLocalDate(item.clampedEnd);
    if (latestEnd && start > latestEnd) {
      const gapDays = Math.round((start.getTime() - latestEnd.getTime()) / 86400000);
      if (gapDays >= 2) {
        const gapStart = new Date(latestEnd.getTime() + 86400000);
        const leftDays = Math.round((gapStart.getTime() - minStart.getTime()) / 86400000);
        const bDays = Math.max(1, gapDays - 1);
        gaps.push({
          left: (leftDays / totalDays) * 100,
          width: (bDays / totalDays) * 100,
          days: bDays,
          leftPx: (leftDays / totalDays) * chartWidth,
          widthPx: (bDays / totalDays) * chartWidth,
        });
      }
    }
    if (!latestEnd || end > latestEnd) latestEnd = end;
  }

  // Trade colors
  const tradeGroups = [...new Set(clampedItems.map((i) => i.tradeGroup))];
  const tradeColorMap = new Map<string, (typeof GANTT_PALETTE)[0]>();
  tradeGroups.forEach((tg, i) => {
    tradeColorMap.set(tg, GANTT_PALETTE[i % GANTT_PALETTE.length]);
  });

  // Today line
  const today = todayLocal();
  const todayDaysFromStart = Math.round((today.getTime() - minStart.getTime()) / 86400000);
  const todayPct = (todayDaysFromStart / totalDays) * 100;
  const showTodayLine = todayDaysFromStart >= 0 && todayDaysFromStart <= totalDays;
  const isProjectComplete = today > maxEnd;

  // Projected completion + holding cost
  const futureItems = clampedItems.filter((i) => parseLocalDate(i.clampedEnd) >= today);
  const projectedEndDate = futureItems.length > 0
    ? futureItems.reduce((max, i) => {
        const d = parseLocalDate(i.clampedEnd);
        return d > max ? d : max;
      }, parseLocalDate(futureItems[0].clampedEnd))
    : null;
  const remainingCalDays = projectedEndDate
    ? Math.max(0, Math.round((projectedEndDate.getTime() - today.getTime()) / 86400000))
    : 0;
  const estimatedHoldingCost = remainingCalDays * HOLDING_COST_PER_DAY;
  const totalDurationActual = Math.round((maxEnd.getTime() - minStart.getTime()) / 86400000) + 1;
  const totalHoldingCost = totalDurationActual * HOLDING_COST_PER_DAY;

  // Current status panel data
  const inProgress = clampedItems.filter((i) => {
    const s = parseLocalDate(i.effectiveStart);
    const e = parseLocalDate(i.clampedEnd);
    return s <= today && e >= today;
  });
  const upcoming = clampedItems.filter((i) => parseLocalDate(i.effectiveStart) > today);
  const completed = clampedItems.filter((i) => parseLocalDate(i.clampedEnd) < today);
  const lastCompletedItem = completed.length > 0 ? completed[completed.length - 1] : null;
  const daysSinceLast = lastCompletedItem
    ? Math.round((today.getTime() - parseLocalDate(lastCompletedItem.clampedEnd).getTime()) / 86400000)
    : null;

  // Idle contractor detection (3+ day gaps per contractor)
  const contractorMap = new Map<string, typeof clampedItems>();
  for (const item of clampedItems) {
    const bucket = contractorMap.get(item.contractorName) ?? [];
    bucket.push(item);
    contractorMap.set(item.contractorName, bucket);
  }
  const idlePeriods: { contractor: string; idleDays: number; from: string; to: string }[] = [];
  for (const [contractor, citems] of contractorMap) {
    const sorted = [...citems].sort(
      (a, b) => parseLocalDate(a.effectiveStart).getTime() - parseLocalDate(b.effectiveStart).getTime()
    );
    for (let i = 0; i < sorted.length - 1; i++) {
      const aEnd = parseLocalDate(sorted[i].clampedEnd);
      const bStart = parseLocalDate(sorted[i + 1].effectiveStart);
      const gap = Math.round((bStart.getTime() - aEnd.getTime()) / 86400000) - 1;
      if (gap >= 3) {
        idlePeriods.push({ contractor, idleDays: gap, from: sorted[i].itemName, to: sorted[i + 1].itemName });
      }
    }
  }

  // Critical path: pairs of items where end of A and start of B are 0-2 days apart
  const criticalLinks = new Set<number>(); // indices of items that are "entry" into a link
  for (let i = 0; i < clampedItems.length - 1; i++) {
    const aEnd = parseLocalDate(clampedItems[i].clampedEnd);
    const bStart = parseLocalDate(clampedItems[i + 1].effectiveStart);
    const gap = Math.round((bStart.getTime() - aEnd.getTime()) / 86400000);
    if (gap >= 0 && gap <= 2) {
      criticalLinks.add(i);
      criticalLinks.add(i + 1);
    }
  }

  const ROW_HEIGHT = 46;
  const HEADER_HEIGHT = 36;
  const LEFT_COL = 220;

  return (
    <div className="space-y-3">
      {/* ── Current Status Panel (Goal 5) ── */}
      {!isProjectComplete && (inProgress.length > 0 || upcoming.length > 0) && (
        <div className="border border-slate-200 rounded-xl bg-white shadow-sm overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Current Status</span>
            {daysSinceLast !== null && (
              <span className="text-[10px] text-slate-400 ml-auto">Last completed {daysSinceLast}d ago</span>
            )}
          </div>
          <div className="divide-y divide-slate-50">
            {inProgress.map((item) => (
              <div key={item.lineItemId} className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0 animate-pulse" />
                <div className="flex-1 min-w-0">
                  <span className="text-xs font-semibold text-slate-800">{item.itemName}</span>
                  <span className="text-[10px] text-slate-400 ml-2">{item.tradeGroup}</span>
                </div>
                <span className="text-[10px] text-slate-500 shrink-0">{item.contractorName}</span>
                <span className="text-[10px] font-medium text-emerald-600 shrink-0 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full">In Progress</span>
              </div>
            ))}
            {upcoming.slice(0, 3).map((item) => (
              <div key={item.lineItemId} className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-2 h-2 rounded-full bg-blue-300 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <span className="text-xs font-medium text-slate-700">{item.itemName}</span>
                  <span className="text-[10px] text-slate-400 ml-2">{item.tradeGroup}</span>
                </div>
                <span className="text-[10px] text-slate-500 shrink-0">{item.contractorName}</span>
                <span className="text-[10px] text-slate-500 shrink-0">
                  starts {fmtLocalDate(item.effectiveStart)}
                </span>
              </div>
            ))}
            {upcoming.length > 3 && (
              <div className="px-4 py-2 text-[10px] text-slate-400">
                +{upcoming.length - 3} more upcoming
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Projected Completion / Holding Cost (Goal 3) ── */}
      {!isProjectComplete && projectedEndDate && (
        <div className="flex flex-wrap gap-3">
          <div className="flex-1 min-w-[160px] bg-blue-50 border border-blue-100 rounded-lg px-3 py-2.5 text-xs">
            <div className="text-[10px] text-blue-500 font-semibold uppercase tracking-wide mb-0.5">Projected Completion</div>
            <div className="font-semibold text-blue-900">
              {projectedEndDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </div>
            <div className="text-blue-600">{remainingCalDays} calendar days remaining</div>
          </div>
          <div className="flex-1 min-w-[160px] bg-amber-50 border border-amber-100 rounded-lg px-3 py-2.5 text-xs">
            <div className="text-[10px] text-amber-600 font-semibold uppercase tracking-wide mb-0.5">Est. Holding Cost Remaining</div>
            <div className="font-semibold text-amber-900">
              ${estimatedHoldingCost.toLocaleString()}
            </div>
            <div className="text-amber-600">${HOLDING_COST_PER_DAY}/day × {remainingCalDays} days (est.)</div>
          </div>
        </div>
      )}
      {isProjectComplete && (
        <div className="flex flex-wrap gap-3">
          <div className="flex-1 min-w-[160px] bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2.5 text-xs">
            <div className="text-[10px] text-emerald-600 font-semibold uppercase tracking-wide mb-0.5">Project Complete</div>
            <div className="font-semibold text-emerald-900">{totalDurationActual} total calendar days</div>
          </div>
          <div className="flex-1 min-w-[160px] bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-xs">
            <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wide mb-0.5">Total Holding Cost (est.)</div>
            <div className="font-semibold text-slate-800">${totalHoldingCost.toLocaleString()}</div>
            <div className="text-slate-500">${HOLDING_COST_PER_DAY}/day × {totalDurationActual} days</div>
          </div>
        </div>
      )}

      {/* ── Chart (Goals 1, 3, 6) ── */}
      <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm bg-white">
        <div className="flex">
          {/* Fixed left label column */}
          <div className="flex-shrink-0 border-r border-slate-200" style={{ width: LEFT_COL }}>
            <div
              style={{ height: HEADER_HEIGHT }}
              className="border-b border-slate-200 bg-slate-50 flex items-center px-3"
            >
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                Trade / Item
              </span>
            </div>
            {clampedItems.map((item, idx) => {
              const color = tradeColorMap.get(item.tradeGroup)!;
              const isCritical = criticalLinks.has(idx);
              return (
                <div
                  key={item.lineItemId}
                  style={{ height: ROW_HEIGHT }}
                  className={`flex items-center px-3 border-b border-slate-100 gap-2 cursor-default transition-colors ${
                    hoveredId === item.lineItemId
                      ? "bg-blue-50"
                      : idx % 2 === 0
                      ? "bg-white"
                      : "bg-slate-50/40"
                  }`}
                  onMouseEnter={() => setHoveredId(item.lineItemId)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  <div
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: color.bar }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-800 truncate">
                      {item.itemName}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {item.tradeGroup}
                    </div>
                  </div>
                  {isCritical && (
                    <span className="text-[9px] font-bold text-orange-500 flex-shrink-0" title="On critical path">⬥</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Scrollable chart area */}
          <div className="flex-1 overflow-x-auto">
            <div style={{ width: chartWidth, minWidth: "100%" }}>
              {/* Month / week header */}
              <div
                style={{ height: HEADER_HEIGHT }}
                className="relative border-b border-slate-200 bg-slate-50"
              >
                {months.map((m, i) => (
                  <div
                    key={i}
                    className="absolute top-0 bottom-0 flex items-center justify-center border-r border-slate-200"
                    style={{ left: `${m.left}%`, width: `${m.width}%` }}
                  >
                    <span className="text-[11px] font-semibold text-slate-600 px-1">
                      {m.label}
                    </span>
                  </div>
                ))}
                {/* Today marker in header */}
                {showTodayLine && (
                  <div
                    className="absolute top-0 bottom-0 flex items-end justify-center pointer-events-none"
                    style={{ left: `${todayPct}%`, transform: "translateX(-50%)", zIndex: 5 }}
                  >
                    <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-1 rounded mb-0.5 whitespace-nowrap">Today</span>
                  </div>
                )}
              </div>

              {/* Rows */}
              <div className="relative">
                {/* Gap background bands with inline labels (Goal 1) */}
                {gaps.map((gap, i) => (
                  <div
                    key={`gap-bg-${i}`}
                    className="absolute top-0 bottom-0 pointer-events-none flex items-center justify-center"
                    style={{
                      left: `${gap.left}%`,
                      width: `${gap.width}%`,
                      background: "rgba(254,202,202,0.35)",
                      borderLeft: "1px dashed #fca5a5",
                      borderRight: "1px dashed #fca5a5",
                      zIndex: 0,
                    }}
                  >
                    {gap.widthPx >= 32 && (
                      <span
                        className="text-[9px] font-bold text-red-400 select-none whitespace-nowrap rotate-0"
                        style={{ writingMode: gap.widthPx < 50 ? "vertical-rl" : "horizontal-tb" }}
                      >
                        {gap.days}d idle
                      </span>
                    )}
                  </div>
                ))}

                {/* Today vertical line (Goal 3) */}
                {showTodayLine && (
                  <div
                    className="absolute top-0 bottom-0 pointer-events-none"
                    style={{
                      left: `${todayPct}%`,
                      width: 2,
                      background: "rgba(59,130,246,0.7)",
                      zIndex: 10,
                      transform: "translateX(-1px)",
                    }}
                  />
                )}

                {/* Critical path connectors (Goal 6) — thin lines between linked bars */}
                {clampedItems.map((item, idx) => {
                  if (!criticalLinks.has(idx) || idx === clampedItems.length - 1) return null;
                  const nextItem = clampedItems[idx + 1];
                  const aEndPct = toLeft(item.clampedEnd) + toWidth(item.effectiveStart, item.clampedEnd);
                  const bStartPct = toLeft(nextItem.effectiveStart);
                  if (bStartPct <= aEndPct) return null;
                  const nextIdx = idx + 1;
                  if (!criticalLinks.has(nextIdx)) return null;
                  const aGap = Math.round(
                    (parseLocalDate(nextItem.effectiveStart).getTime() - parseLocalDate(item.clampedEnd).getTime()) / 86400000
                  );
                  if (aGap < 0 || aGap > 2) return null;
                  return (
                    <div
                      key={`cp-${idx}`}
                      className="absolute pointer-events-none"
                      style={{
                        top: idx * ROW_HEIGHT + ROW_HEIGHT / 2,
                        left: `${aEndPct}%`,
                        width: `${bStartPct - aEndPct}%`,
                        height: ROW_HEIGHT / 2 + 2,
                        borderRight: "2px dashed #f97316",
                        borderBottom: "2px dashed #f97316",
                        zIndex: 2,
                      }}
                    />
                  );
                })}

                {clampedItems.map((item, idx) => {
                  const color = tradeColorMap.get(item.tradeGroup)!;
                  const leftPct = toLeft(item.effectiveStart);
                  const widthPct = toWidth(item.effectiveStart, item.clampedEnd);
                  const dur = daysBetween(item.effectiveStart, item.clampedEnd);
                  const hovered = hoveredId === item.lineItemId;
                  const isCritical = criticalLinks.has(idx);

                  return (
                    <div
                      key={item.lineItemId}
                      style={{ height: ROW_HEIGHT, position: "relative" }}
                      className={`border-b border-slate-100 transition-colors ${
                        hovered
                          ? "bg-blue-50"
                          : idx % 2 === 0
                          ? "bg-white"
                          : "bg-slate-50/40"
                      }`}
                      onMouseEnter={() => setHoveredId(item.lineItemId)}
                      onMouseLeave={() => setHoveredId(null)}
                    >
                      {/* Month separator gridlines */}
                      {months.map((m, mi) => (
                        <div
                          key={mi}
                          className="absolute top-0 bottom-0 border-r border-slate-100 pointer-events-none"
                          style={{ left: `${m.left + m.width}%`, zIndex: 0 }}
                        />
                      ))}

                      {/* Bar */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 rounded-md flex items-center px-2 overflow-hidden select-none"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          height: 26,
                          backgroundColor: color.bar,
                          border: isCritical ? `2px solid #f97316` : `1.5px solid ${color.border}`,
                          opacity: hovered ? 1 : 0.85,
                          zIndex: 1,
                          transition: "opacity 0.12s",
                          minWidth: 6,
                        }}
                      >
                        <span
                          className="text-[10px] font-semibold truncate whitespace-nowrap"
                          style={{ color: color.text }}
                        >
                          {dur}d — {item.itemName}
                        </span>
                      </div>

                      {/* Hover tooltip */}
                      {hovered && (
                        <div
                          className="absolute z-20 bg-white border border-slate-200 rounded-xl shadow-xl p-3 pointer-events-none text-xs min-w-[200px] max-w-[260px]"
                          style={{
                            top: "calc(100% + 4px)",
                            left: `${Math.min(Math.max(leftPct, 2), 60)}%`,
                          }}
                        >
                          <p className="font-semibold text-slate-900 mb-0.5">
                            {item.itemName}
                          </p>
                          <p className="text-slate-500">
                            {item.tradeGroup} · {item.contractorName}
                          </p>
                          <p className="text-slate-700 mt-1.5 font-medium">
                            {fmtLocalDate(item.effectiveStart)} –{" "}
                            {fmtLocalDate(item.clampedEnd)}
                          </p>
                          <p className="text-slate-500">
                            {dur} day{dur !== 1 ? "s" : ""}
                          </p>
                          {isCritical && (
                            <p className="text-orange-600 mt-1 font-medium">⬥ On critical path</p>
                          )}
                          {item.hasVerifiedDates && (
                            <p className="text-emerald-600 mt-1">
                              ✓ PM-verified dates
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Gap legend */}
        {gaps.length > 0 && (
          <div className="border-t border-slate-200 px-4 py-2 flex flex-wrap items-center gap-4 bg-slate-50 text-xs text-slate-500">
            <div className="flex items-center gap-1.5">
              <div
                className="w-5 h-3 rounded"
                style={{ background: "rgba(254,202,202,0.5)", border: "1px dashed #fca5a5" }}
              />
              <span>Gap period — {gaps.reduce((s, g) => s + g.days, 0)} total idle days</span>
            </div>
            {gaps.map((g, i) => (
              <span key={i} className="text-red-500 font-medium">{g.days}d gap</span>
            ))}
            {criticalLinks.size > 0 && (
              <div className="flex items-center gap-1.5 ml-auto">
                <span className="text-orange-500 font-bold">⬥</span>
                <span className="text-orange-600">Critical path — sequential dependency</span>
              </div>
            )}
          </div>
        )}

        {/* Trade color legend */}
        <div className="border-t border-slate-200 px-4 py-2.5 flex flex-wrap gap-x-4 gap-y-1 bg-white">
          {tradeGroups.map((tg) => {
            const c = tradeColorMap.get(tg)!;
            return (
              <div key={tg} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: c.bar }} />
                <span className="text-[11px] text-slate-600">{tg}</span>
              </div>
            );
          })}
          {showTodayLine && (
            <div className="flex items-center gap-1.5 ml-auto">
              <div className="w-4 h-3 rounded" style={{ background: "rgba(59,130,246,0.7)" }} />
              <span className="text-[11px] text-blue-600">Today</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Idle Contractor Detection (Goal 4) ── */}
      {idlePeriods.length > 0 && (
        <div className="border border-amber-200 rounded-xl bg-amber-50 overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 border-b border-amber-100 flex items-center gap-2">
            <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wide">Idle Periods</span>
            <span className="text-[10px] text-amber-500 ml-1">Contractors with 3+ day gaps between assignments</span>
          </div>
          <div className="divide-y divide-amber-100">
            {idlePeriods.map((p, i) => (
              <div key={i} className="px-4 py-2.5 flex items-center gap-3 flex-wrap">
                <span className="text-xs font-semibold text-slate-800 shrink-0">{p.contractor}</span>
                <span className="text-[10px] text-amber-700 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full font-medium shrink-0">
                  {p.idleDays} idle days
                </span>
                <span className="text-[10px] text-slate-500">
                  between <span className="font-medium text-slate-700">{p.from}</span> and <span className="font-medium text-slate-700">{p.to}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function TimelineTab() {
  const { data, isLoading } = useProjectTimeline();
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "gantt">("list");
  const [groupBy, setGroupBy] = useState<"items" | "trades">("items");

  if (isLoading)
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );

  if (!data?.length)
    return (
      <EmptyState message="No timeline data yet. Dates will appear here as payment requests with start and end dates are submitted." />
    );

  const jobs = [
    ...new Map(data.map((r) => [r.jobId, r.jobAddress])).entries(),
  ].map(([jobId, jobAddress]) => ({ jobId, jobAddress }));

  const effectiveJobId = selectedJobId ?? jobs[0]?.jobId ?? null;
  const jobItems = data.filter((r) => r.jobId === effectiveJobId);
  const displayItems =
    groupBy === "trades" ? aggregateByTradeGroup(jobItems) : jobItems;
  const timeline = buildTimeline(displayItems);
  const summary = buildSummary(displayItems);

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeader>
          <Calendar className="w-4 h-4" />Project Timeline
        </SectionHeader>
        <div className="flex items-center gap-3 flex-wrap">
          {jobs.length > 1 && (
            <select
              value={effectiveJobId ?? ""}
              onChange={(e) => setSelectedJobId(Number(e.target.value))}
              className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {jobs.map((j) => (
                <option key={j.jobId} value={j.jobId}>
                  {j.jobAddress}
                </option>
              ))}
            </select>
          )}
          {/* Group by toggle */}
          <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs bg-white shadow-sm">
            <button
              onClick={() => setGroupBy("items")}
              className={`px-3 py-1.5 font-medium transition-colors ${
                groupBy === "items"
                  ? "bg-slate-800 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Line Items
            </button>
            <button
              onClick={() => setGroupBy("trades")}
              className={`px-3 py-1.5 font-medium border-l border-slate-200 transition-colors ${
                groupBy === "trades"
                  ? "bg-slate-800 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Trade Groups
            </button>
          </div>
          {/* View mode toggle */}
          <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs bg-white shadow-sm">
            <button
              onClick={() => setViewMode("list")}
              className={`px-3 py-1.5 font-medium transition-colors ${
                viewMode === "list"
                  ? "bg-slate-800 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              List
            </button>
            <button
              onClick={() => setViewMode("gantt")}
              className={`px-3 py-1.5 font-medium border-l border-slate-200 transition-colors ${
                viewMode === "gantt"
                  ? "bg-slate-800 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Calendar
            </button>
          </div>
        </div>
      </div>

      {!displayItems.length ? (
        <Card className="border-slate-200 shadow-sm">
          <CardContent className="p-8 text-center text-slate-400 text-sm">
            No date data for this project yet. Timeline will populate as
            payment requests with start and end dates are approved.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Summary panel */}
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <StatCard
                label="Total Duration"
                value={`${summary.totalDurationDays} days`}
              />
              <StatCard
                label="Active Work Days"
                value={`${summary.activeWorkDays} days`}
              />
              <StatCard
                label="Gap Days"
                value={`${summary.totalGapDays} days`}
              />
              <StatCard
                label="Longest Trade"
                value={`${summary.longestTradeDays} days`}
              />
            </div>
          )}

          {/* Gantt view */}
          {viewMode === "gantt" && <GanttChart items={displayItems} />}

          {/* List view */}
          {viewMode === "list" && (
          <Fragment>
          {/* Legend */}
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-full bg-emerald-100 border-2 border-emerald-400 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              </div>
              <span>PM-verified dates</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-full bg-slate-100 border-2 border-slate-300 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              </div>
              <span>Contractor-reported dates</span>
            </div>
          </div>

          {/* Timeline */}
          <Card className="border-slate-200 shadow-sm overflow-hidden">
            <CardContent className="p-4 sm:p-6">
              <div className="relative">
                <div className="absolute left-3 top-2 bottom-2 w-px bg-slate-100" />
                <div className="space-y-0.5">
                  {timeline.map((entry, i) => {
                    if (isGap(entry)) {
                      return (
                        <div
                          key={`gap-${i}`}
                          className="flex items-center gap-3 pl-8 py-3"
                        >
                          <div
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                              entry.isLong
                                ? "bg-red-50 text-red-700 border-red-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                entry.isLong ? "bg-red-400" : "bg-amber-400"
                              }`}
                            />
                            {entry.days}-day gap
                            {entry.isLong ? " — potential holding cost" : ""}
                          </div>
                        </div>
                      );
                    }

                    const item = entry as ProjectTimelineItem & {
                      clampedEnd: string;
                    };
                    const dur = daysBetween(item.effectiveStart, item.clampedEnd);

                    return (
                      <div key={item.lineItemId} className="flex gap-3 py-2.5">
                        {/* Dot */}
                        <div className="relative flex-shrink-0 pt-1">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center z-10 border-2 ${
                              item.hasVerifiedDates
                                ? "bg-emerald-100 border-emerald-400"
                                : "bg-slate-100 border-slate-300"
                            }`}
                          >
                            <div
                              className={`w-2 h-2 rounded-full ${
                                item.hasVerifiedDates
                                  ? "bg-emerald-500"
                                  : "bg-slate-400"
                              }`}
                            />
                          </div>
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-medium text-slate-900 text-sm">
                              {item.itemName}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-xs px-1.5 py-0 h-5 border-slate-200 text-slate-500 font-normal"
                            >
                              {item.tradeGroup}
                            </Badge>
                            {item.hasVerifiedDates && (
                              <Badge className="text-xs px-1.5 py-0 h-5 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 font-normal">
                                Verified
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                            <span className="text-xs text-slate-500">
                              {fmtLocalDate(item.effectiveStart)} –{" "}
                              {fmtLocalDate(item.clampedEnd)}
                            </span>
                            <span className="text-xs font-semibold text-slate-700">
                              {dur} day{dur !== 1 ? "s" : ""}
                            </span>
                            <span className="text-xs text-slate-400">
                              {item.contractorName}
                            </span>
                          </div>
                          {item.description && (
                            <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
          </Fragment>
          )}
        </>
      )}
    </div>
  );
}

// ─── Root Cause Tab ───────────────────────────────────────────────────────────

const ROOT_CAUSE_LABELS: Record<string, string> = {
  design_change: "Design Change",
  unforeseen_conditions: "Unforeseen Conditions",
  owner_request: "Owner Request",
  contractor_error: "Contractor Error",
  permitting: "Permitting",
  material_escalation: "Material Escalation",
  scope_gap: "Scope Gap",
  other: "Other",
};

function RootCauseTab() {
  const { data, isLoading } = useRootCauseAnalytics();

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!data?.length) return <EmptyState message="No change orders with root cause categories yet." />;

  const maxCount = Math.max(...data.map(r => r.count), 1);

  return (
    <div className="space-y-6">
      <SectionHeader><AlertTriangle className="w-4 h-4" />Change Order Root Causes</SectionHeader>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Total Categories" value={data.length.toString()} />
        <StatCard label="Total COs" value={data.reduce((s, r) => s + r.count, 0).toString()} />
        <StatCard label="Total Amount" value={fmt(data.reduce((s, r) => s + r.totalAmount, 0))} />
        <StatCard label="Top Category" value={ROOT_CAUSE_LABELS[data[0]?.category] ?? data[0]?.category ?? "—"} />
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-5">
          <div className="space-y-4">
            {data
              .slice()
              .sort((a, b) => b.count - a.count)
              .map(row => {
                const pct = Math.round((row.count / maxCount) * 100);
                return (
                  <div key={row.category} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800">{ROOT_CAUSE_LABELS[row.category] ?? row.category}</span>
                      <div className="flex items-center gap-3 text-slate-500">
                        <span>{row.count} COs</span>
                        <span className="font-semibold text-slate-700">{fmtFull(row.totalAmount)}</span>
                      </div>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </CardContent>
      </Card>

      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data.slice().sort((a, b) => b.count - a.count).map(r => ({ ...r, label: ROOT_CAUSE_LABELS[r.category] ?? r.category }))}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip formatter={(val, name) => [val, name === "count" ? "# of COs" : "Total Amount"]} />
          <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="count" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─── Cost Per Sqft Tab ────────────────────────────────────────────────────────

const RENOVATION_TYPE_LABELS: Record<string, string> = {
  full_gut: "Full Gut",
  kitchen_bath: "Kitchen & Bath",
  addition: "Addition",
  interior_refresh: "Interior Refresh",
  exterior_only: "Exterior Only",
  structural: "Structural",
  mixed: "Mixed / Other",
};

function CostPerSqftTab() {
  const { data, isLoading } = useCostPerSqftAnalytics();
  const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!data?.length) return <EmptyState message="No jobs with square footage set yet. Add sqft to jobs to enable this analysis." />;

  const avgCostPerSqft = data.reduce((s, r) => s + r.costPerSqft, 0) / data.length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <SectionHeader><Ruler className="w-4 h-4" />Cost Per Square Foot</SectionHeader>
        <a
          href={`${BASE}/api/analytics/cost-per-sqft-export`}
          download="cost-per-sqft.csv"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />Export CSV
        </a>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <StatCard label="Jobs Analyzed" value={data.length.toString()} />
        <StatCard label="Avg Cost/sqft" value={`$${avgCostPerSqft.toFixed(2)}`} />
        <StatCard label="Highest" value={`$${Math.max(...data.map(r => r.costPerSqft)).toFixed(2)}`} />
      </div>

      <Card className="border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Job</th>
                <th className="text-right px-4 py-3 font-semibold text-slate-600">Type</th>
                <th className="text-right px-4 py-3 font-semibold text-slate-600">Sqft</th>
                <th className="text-right px-4 py-3 font-semibold text-slate-600">Budget/sqft</th>
                <th className="text-right px-4 py-3 font-semibold text-slate-600">Paid/sqft</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data
                .slice()
                .sort((a, b) => b.costPerSqft - a.costPerSqft)
                .map(row => (
                  <tr key={row.jobId} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-4 py-3 text-slate-800 font-medium">{row.jobAddress}</td>
                    <td className="px-4 py-3 text-right text-slate-500">
                      {row.renovationType ? (RENOVATION_TYPE_LABELS[row.renovationType] ?? row.renovationType) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">{row.sqft.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-semibold text-primary">${row.costPerSqft.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-slate-600">${row.paidPerSqft.toFixed(2)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>

      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data.slice().sort((a, b) => b.costPerSqft - a.costPerSqft).map(r => ({ address: r.jobAddress.split(",")[0], costPerSqft: r.costPerSqft }))}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="address" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `$${v}`} />
          <Tooltip formatter={(val) => [`$${Number(val).toFixed(2)}`, "Cost/sqft"]} />
          <Bar dataKey="costPerSqft" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════

export default function AnalyticsPage() {
  const [tab, setTab] = useState<AnalyticsTab>("sow-gaps");

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-6">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Analytics</h1>
          <p className="mt-2 text-slate-600">
            Portfolio performance, contractor scorecards, and SOW quality analysis.
          </p>
        </div>

        {/* Tab bar — desktop */}
        <div className="hidden md:flex gap-1 mb-8 border-b border-slate-200">
          {TABS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              onClick={() => setTab(value)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px whitespace-nowrap ${
                tab === value
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* Tab dropdown — mobile */}
        <div className="md:hidden mb-6">
          <select
            value={tab}
            onChange={(e) => setTab(e.target.value as AnalyticsTab)}
            className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium text-slate-700 bg-white shadow-sm outline-none focus:ring-2 focus:ring-primary/20"
          >
            {TABS.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        {tab === "sow-gaps" && <SowGapsContent />}
        {tab === "scorecards" && <ScorecardTab />}
        {tab === "portfolio" && <PortfolioTab />}
        {tab === "trades" && <TradeTab />}
        {tab === "timeline" && <TimelineTab />}
        {tab === "cost-per-sqft" && <CostPerSqftTab />}
      </main>
    </div>
  );
}
