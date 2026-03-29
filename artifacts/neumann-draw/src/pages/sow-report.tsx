import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { Navbar } from "@/components/layout/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useVariance, type JobVariance } from "@/hooks/use-variance";
import {
  Loader2,
  ChevronDown,
  ChevronRight,
  Download,
  AlertTriangle,
  TrendingUp,
  ShieldAlert,
  CheckCircle2,
  UserCog,
  Search,
} from "lucide-react";

const ALL_JOB_STATUSES = ["active", "under_contract", "under_renovation", "listed", "complete", "closed", "archived"] as const;
type JobStatus = typeof ALL_JOB_STATUSES[number];

const STATUS_LABELS: Record<JobStatus, string> = {
  active: "Active",
  under_contract: "Under Contract",
  under_renovation: "Under Renovation",
  listed: "Listed",
  complete: "Complete",
  closed: "Closed",
  archived: "Archived",
};

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

const fmtFull = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

const ADDED_HOW_LABELS: Record<string, { label: string; color: string }> = {
  contractor_request: { label: "Contractor Request", color: "bg-amber-100 text-amber-800 border-amber-200" },
  admin_added: { label: "Admin Added", color: "bg-purple-100 text-purple-800 border-purple-200" },
  post_sow_addition: { label: "Post-SOW Direct Add", color: "bg-blue-100 text-blue-800 border-blue-200" },
};

function exportCsv(data: JobVariance[]) {
  const rows: string[] = [
    "Job Address,Original SOW Total,Missing Line Items Total,Approved COs Total,Total Authorized,Variance,Variance %,Missing Item Trade,Missing Item Description,Contractor,Quoted Amount,Approved Amount,Added How,CO Trade,CO Description,CO Amount,CO Admin Initiated"
  ];

  for (const job of data) {
    const baseRow = [
      `"${job.jobAddress}"`,
      job.originalSowTotal.toFixed(2),
      job.missingLineItemsTotal.toFixed(2),
      job.approvedChangeOrdersTotal.toFixed(2),
      job.totalAuthorized.toFixed(2),
      job.variance.toFixed(2),
      `${job.variancePercent.toFixed(1)}%`,
    ];

    if (job.missingLineItems.length === 0 && job.changeOrders.length === 0) {
      rows.push([...baseRow, "", "", "", "", "", "", "", "", "", ""].join(","));
    }

    for (const li of job.missingLineItems) {
      rows.push([
        ...baseRow,
        `"${li.trade}"`,
        `"${li.description}"`,
        `"${li.contractorName ?? ""}"`,
        (li.originalQuotedAmount ?? "").toString(),
        li.approvedAmount.toFixed(2),
        li.addedHow,
        "", "", "", "",
      ].join(","));
    }

    for (const co of job.changeOrders) {
      rows.push([
        ...baseRow,
        "", "", "", "", "", "",
        `"${co.trade}"`,
        `"${co.description}"`,
        co.amount.toFixed(2),
        co.adminInitiated ? "Yes" : "No",
      ].join(","));
    }
  }

  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sow-variance-report-${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function VarianceBadge({ pct }: { pct: number }) {
  if (pct === 0) {
    return (
      <span className="flex items-center gap-1 text-emerald-700 font-semibold text-sm">
        <CheckCircle2 className="w-4 h-4" /> On budget
      </span>
    );
  }
  const color = pct > 15 ? "text-red-700" : pct > 5 ? "text-amber-700" : "text-emerald-700";
  const Icon = pct > 5 ? AlertTriangle : TrendingUp;
  return (
    <span className={`flex items-center gap-1 font-semibold text-sm ${color}`}>
      <Icon className="w-4 h-4" />
      +{pct.toFixed(1)}% over SOW
    </span>
  );
}

function JobVarianceCard({ job, index }: { job: JobVariance; index: number }) {
  const [expanded, setExpanded] = useState(job.variancePercent > 0);

  const hasMissingItems = job.missingLineItems.length > 0;
  const hasCOs = job.changeOrders.length > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.05 }}
    >
      <Card
        className={`border-slate-200 shadow-sm overflow-hidden ${
          job.variancePercent > 15
            ? "border-l-4 border-l-red-500"
            : job.variancePercent > 5
            ? "border-l-4 border-l-amber-400"
            : job.variancePercent > 0
            ? "border-l-4 border-l-blue-400"
            : "border-l-4 border-l-emerald-400"
        }`}
      >
        <CardContent className="p-0">
          <button
            className="w-full text-left p-5 flex items-start justify-between gap-4 hover:bg-slate-50/60 transition-colors"
            onClick={() => setExpanded((v) => !v)}
          >
            <div className="flex-1 min-w-0">
              <p className="font-display font-bold text-slate-900 text-base truncate mb-1">
                {job.jobAddress}
              </p>
              <VarianceBadge pct={job.variancePercent} />
              <div className="mt-2 text-xs text-slate-500 flex flex-wrap gap-3">
                <span>Original SOW: <strong>{fmt(job.originalSowTotal)}</strong></span>
                {job.missingLineItemsTotal > 0 && (
                  <span className="text-amber-600">
                    Missing items: +<strong>{fmt(job.missingLineItemsTotal)}</strong>
                  </span>
                )}
                {job.approvedChangeOrdersTotal > 0 && (
                  <span className="text-blue-600">
                    COs: +<strong>{fmt(job.approvedChangeOrdersTotal)}</strong>
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-start gap-3 flex-shrink-0">
              <div className="text-right">
                <div className="text-xl font-display font-bold text-slate-900">{fmt(job.variance)}</div>
                <div className="text-xs text-slate-400">total variance</div>
              </div>
              {expanded ? (
                <ChevronDown className="w-5 h-5 text-slate-400 mt-1" />
              ) : (
                <ChevronRight className="w-5 h-5 text-slate-400 mt-1" />
              )}
            </div>
          </button>

          {expanded && (hasMissingItems || hasCOs) && (
            <div className="border-t border-slate-100">
              {hasMissingItems && (
                <div className="p-5">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                    Missing from SOW ({job.missingLineItems.length})
                  </h4>
                  <div className="space-y-2">
                    {job.missingLineItems.map((li) => (
                      <div
                        key={li.id}
                        className="flex items-start justify-between gap-3 p-3 bg-amber-50 border border-amber-100 rounded-lg text-sm"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-0.5">
                            <span className="font-semibold text-slate-900">{li.trade}</span>
                            <Badge
                              variant="outline"
                              className={`text-xs ${ADDED_HOW_LABELS[li.addedHow]?.color}`}
                            >
                              {ADDED_HOW_LABELS[li.addedHow]?.label ?? li.addedHow}
                            </Badge>
                            {li.addedHow === "admin_added" && (
                              <UserCog className="w-3.5 h-3.5 text-purple-500" />
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">{li.description}</p>
                          {li.contractorName && (
                            <p className="text-xs text-slate-400 mt-0.5">{li.contractorName}</p>
                          )}
                          {li.postSowReason && (
                            <p className="text-xs text-slate-500 italic mt-1">
                              Reason: {li.postSowReason}
                            </p>
                          )}
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className="font-bold text-amber-800">{fmtFull(li.approvedAmount)}</div>
                          {li.originalQuotedAmount != null &&
                            li.originalQuotedAmount !== li.approvedAmount && (
                              <div className="text-xs text-slate-400 line-through">
                                {fmtFull(li.originalQuotedAmount)}
                              </div>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {hasCOs && (
                <div className={`p-5 ${hasMissingItems ? "border-t border-slate-100" : ""}`}>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-blue-500" />
                    Approved Change Orders ({job.changeOrders.length})
                  </h4>
                  <div className="space-y-2">
                    {job.changeOrders.map((co) => (
                      <div
                        key={co.id}
                        className="flex items-start justify-between gap-3 p-3 bg-blue-50 border border-blue-100 rounded-lg text-sm"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-0.5">
                            <span className="font-semibold text-slate-900">{co.trade}</span>
                            {co.adminInitiated && (
                              <Badge variant="outline" className="text-xs bg-purple-100 text-purple-800 border-purple-200">
                                Admin-initiated
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">{co.description}</p>
                          {co.pmExplanation && (
                            <p className="text-xs text-slate-400 italic mt-0.5">
                              PM: "{co.pmExplanation}"
                            </p>
                          )}
                        </div>
                        <div className="font-bold text-blue-800 flex-shrink-0">
                          +{fmtFull(co.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {expanded && !hasMissingItems && !hasCOs && (
            <div className="border-t border-slate-100 px-5 py-4 text-sm text-slate-400 text-center">
              No missing items or change orders on this job.
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

function PortfolioVarianceSummary({ data }: { data: JobVariance[] }) {
  const totalOriginal = data.reduce((s, j) => s + j.originalSowTotal, 0);
  const totalMissing = data.reduce((s, j) => s + j.missingLineItemsTotal, 0);
  const totalCOs = data.reduce((s, j) => s + j.approvedChangeOrdersTotal, 0);
  const totalVariance = totalMissing + totalCOs;
  const totalVariancePct = totalOriginal > 0 ? (totalVariance / totalOriginal) * 100 : 0;
  const jobsWithGaps = data.filter((j) => j.variance > 0).length;

  return (
    <Card className="border-slate-200 shadow-sm mb-6 bg-slate-900 text-white">
      <CardContent className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-amber-400" />
          <h2 className="font-display font-bold text-lg text-white">Portfolio SOW Variance</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Original SOW</div>
            <div className="text-lg font-bold text-white font-display">{fmt(totalOriginal)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Missing Items</div>
            <div className="text-lg font-bold text-amber-400 font-display">+{fmt(totalMissing)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Approved COs</div>
            <div className="text-lg font-bold text-blue-400 font-display">+{fmt(totalCOs)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Total Variance</div>
            <div className={`text-lg font-bold font-display ${totalVariance > 0 ? "text-red-400" : "text-emerald-400"}`}>
              +{fmt(totalVariance)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">Jobs w/ Gaps</div>
            <div className="text-lg font-bold text-white font-display">
              {jobsWithGaps}/{data.length}
            </div>
          </div>
        </div>
        {totalOriginal > 0 && (
          <div className="mt-4 text-sm text-slate-300">
            Portfolio is <span className={`font-bold ${totalVariancePct > 10 ? "text-red-400" : "text-amber-400"}`}>
              {totalVariancePct.toFixed(1)}%
            </span> over original SOW total
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function SowGapsContent() {
  const { data, isLoading, error } = useVariance();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStatuses, setSelectedStatuses] = useState<Set<JobStatus>>(
    new Set(ALL_JOB_STATUSES.filter((s) => s !== "archived"))
  );

  const toggleStatus = (status: JobStatus) => {
    setSelectedStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(status)) {
        next.delete(status);
      } else {
        next.add(status);
      }
      return next;
    });
  };

  const filtered = (data || []).filter((j) => {
    const matchesSearch = searchTerm === "" || j.jobAddress.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = selectedStatuses.has(j.jobStatus as JobStatus);
    return matchesSearch && matchesStatus;
  });

  const jobsWithVariance = filtered.filter((j) => j.variance > 0);
  const jobsOnBudget = filtered.filter((j) => j.variance === 0);

  return (
    <>
      <div className="flex items-start justify-between mb-5 gap-4">
        <p className="text-slate-600">
          Track variance between original scope of work and total authorized amounts across all jobs.
        </p>
        {data && data.length > 0 && (
          <Button
            variant="outline"
            onClick={() => exportCsv(filtered)}
            className="flex-shrink-0 shadow-sm"
          >
            <Download className="w-4 h-4 mr-2" />
            Export CSV
          </Button>
        )}
      </div>

      {data && data.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Search by project address…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 h-9 text-sm bg-white shadow-sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_JOB_STATUSES.map((status) => (
              <button
                key={status}
                onClick={() => toggleStatus(status)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  selectedStatuses.has(status)
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-white text-slate-500 border-slate-200 hover:border-slate-400"
                }`}
              >
                {STATUS_LABELS[status]}
              </button>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
          <p>Loading variance data…</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
          Failed to load variance data.
        </div>
      ) : !data || data.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <TrendingUp className="w-12 h-12 text-slate-300 mb-4" />
          <h3 className="text-xl font-bold text-slate-900 mb-2">No jobs yet</h3>
          <p className="text-slate-500 max-w-sm">Create jobs and add line items to start tracking SOW variance.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Search className="w-10 h-10 text-slate-300 mb-3" />
          <h3 className="text-lg font-bold text-slate-900 mb-1">No matching projects</h3>
          <p className="text-slate-500 text-sm">Try adjusting your search or status filters.</p>
        </div>
      ) : (
        <>
          <PortfolioVarianceSummary data={filtered} />

          {jobsWithVariance.length > 0 && (
            <div className="mb-8">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Jobs with Variance ({jobsWithVariance.length})
              </h2>
              <div className="space-y-4">
                {jobsWithVariance.map((job, i) => (
                  <JobVarianceCard key={job.jobId} job={job} index={i} />
                ))}
              </div>
            </div>
          )}

          {jobsOnBudget.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                On Budget ({jobsOnBudget.length})
              </h2>
              <div className="space-y-3">
                {jobsOnBudget.map((job, i) => (
                  <JobVarianceCard key={job.jobId} job={job} index={i} />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

export default function SowReport() {
  return <RedirectTo href="/analytics" />;
}

function RedirectTo({ href }: { href: string }) {
  const [, navigate] = useLocation();
  useEffect(() => { navigate(href); }, [href]);
  return null;
}
