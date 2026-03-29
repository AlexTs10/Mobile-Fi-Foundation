import { useQuery } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function apiFetch<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json() as Promise<T>;
}

// ─── Types ──────────────────────────────────────────────────────────────────

export type OverallRating = "green" | "yellow" | "red";

export type ContractorChangeOrder = {
  id: number;
  jobId: number;
  jobAddress: string;
  trade: string;
  description: string;
  amount: number;
  status: "pending" | "approved" | "rejected";
  pmExplanation: string | null;
  adminInitiated: boolean;
  createdAt: string;
};

export type ContractorMissingRequest = {
  id: number;
  jobId: number;
  jobAddress: string;
  trade: string;
  description: string;
  quotedAmount: number;
  pmAdjustedAmount: number | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
};

export type ContractorDrawRequest = {
  id: number;
  jobId: number;
  status: "pending" | "approved" | "rejected" | "paid";
  totalAmount: number;
  createdAt: string;
};

export type JobBreakdownItem = {
  jobId: number;
  jobAddress: string;
  budgeted: number;
  paid: number;
  createdAt: string;
};

export type ContractorScorecard = {
  contractorId: number;
  name: string;
  companyName: string | null;
  username: string;
  jobCount: number;
  totalBudgeted: number;
  totalPaid: number;
  budgetVariancePct: number;
  coRate: number;
  mrRate: number;
  overallRating: OverallRating;
  changeOrders: ContractorChangeOrder[];
  missingRequests: ContractorMissingRequest[];
  drawRequests: ContractorDrawRequest[];
  drawStats: {
    total: number;
    approved: number;
    rejected: number;
    pending: number;
    rejectionRatePct: number;
    avgPercentPerDraw: number;
    avgDrawsPerJob: number;
  };
  coStats: {
    total: number;
    approved: number;
    rejected: number;
    approvalRatePct: number;
    totalApprovedValue: number;
    avgAmount: number;
    avgPerJob: number;
  };
  mrStats: {
    total: number;
    approved: number;
    rejected: number;
    avgPerJob: number;
    topTrades: { trade: string; count: number }[];
  };
  budgetPercentBreakdown: {
    underBudget: number;
    atBudget: number;
    overBudget: number;
  };
  jobBreakdown: JobBreakdownItem[];
};

export type JobVarianceSeries = {
  jobId: number;
  jobAddress: string;
  budgeted: number;
  authorized: number;
  variancePct: number;
  month: string;
  createdAt: string;
};

export type PortfolioTrends = {
  period: string;
  jobCount: number;
  totalBudgeted: number;
  totalAuthorized: number;
  totalVariancePct: number;
  avgVariancePerJob: number;
  jobVarianceSeries: JobVarianceSeries[];
  coByMonth: { month: string; count: number; value: number }[];
  mrByMonth: { month: string; count: number }[];
  contractorSpend: { name: string; total: number }[];
  vendorByMonth: { month: string; count: number; value: number }[];
};

export type TradeRow = {
  trade: string;
  jobCount: number;
  totalBudgeted: number;
  totalAuthorized: number;
  avgVariancePct: number;
  totalChangeOrders: number;
  totalMissingRequests: number;
  problemScore: number;
  coRatePerJob: number;
  mrRatePerJob: number;
  changeOrders: {
    id: number;
    jobId: number;
    jobAddress: string;
    contractorName: string;
    trade: string;
    description: string;
    amount: number;
    status: string;
    pmExplanation: string | null;
    createdAt: string;
  }[];
  missingRequests: {
    id: number;
    jobId: number;
    jobAddress: string;
    contractorName: string;
    trade: string;
    description: string;
    quotedAmount: number;
    status: string;
    createdAt: string;
  }[];
  jobBreakdown: {
    jobId: number;
    jobAddress: string;
    budgeted: number;
    authorized: number;
    variancePct: number;
    createdAt: string;
  }[];
};

export type TradeAnalysis = {
  trades: TradeRow[];
  weakness: {
    top3ByCO: { trade: string; value: number }[];
    top3ByMR: { trade: string; value: number }[];
    top3ByVariance: { trade: string; value: number }[];
  };
};

// ─── Hooks ──────────────────────────────────────────────────────────────────

export function useScorecards() {
  return useQuery<ContractorScorecard[]>({
    queryKey: ["analytics", "scorecards"],
    queryFn: () => apiFetch(`${BASE}/api/analytics/scorecards`),
  });
}

export function useSingleScorecard(contractorId: number | null) {
  return useQuery<ContractorScorecard[]>({
    queryKey: ["analytics", "scorecards", contractorId],
    queryFn: () =>
      apiFetch(`${BASE}/api/analytics/scorecards?contractorId=${contractorId}`),
    enabled: contractorId !== null,
  });
}

export function usePortfolioTrends(period: string, status?: string) {
  return useQuery<PortfolioTrends>({
    queryKey: ["analytics", "portfolio-trends", period, status],
    queryFn: () => {
      const params = new URLSearchParams({ period });
      if (status) params.append("status", status);
      return apiFetch(`${BASE}/api/analytics/portfolio-trends?${params.toString()}`);
    },
  });
}

export function useTradeAnalysis() {
  return useQuery<TradeAnalysis>({
    queryKey: ["analytics", "trades"],
    queryFn: () => apiFetch(`${BASE}/api/analytics/trades`),
  });
}

// ─── Phase 14 hooks ──────────────────────────────────────────────────────────

export type RootCauseRow = {
  category: string;
  count: number;
  totalAmount: number;
};

export type TimelineRow = {
  jobId: number;
  jobAddress: string;
  status: string;
  stageDate: string;
};

export type ProjectTimelineItem = {
  lineItemId: number;
  jobId: number;
  jobAddress: string;
  itemName: string;
  description: string | null;
  tradeGroup: string;
  contractorName: string;
  effectiveStart: string;
  effectiveEnd: string;
  hasVerifiedDates: boolean;
  totalAmount: number;
};

export type CostPerSqftRow = {
  jobId: number;
  jobAddress: string;
  sqft: number;
  renovationType: string | null;
  totalBudgeted: number;
  totalPaid: number;
  costPerSqft: number;
  paidPerSqft: number;
};

export function useRootCauseAnalytics() {
  return useQuery<RootCauseRow[]>({
    queryKey: ["analytics", "root-cause"],
    queryFn: () => apiFetch(`${BASE}/api/analytics/root-cause`),
  });
}

export function useTimelineAnalytics() {
  return useQuery<TimelineRow[]>({
    queryKey: ["analytics", "timeline"],
    queryFn: () => apiFetch(`${BASE}/api/analytics/timeline`),
  });
}

export function useProjectTimeline() {
  return useQuery<ProjectTimelineItem[]>({
    queryKey: ["analytics", "project-timeline"],
    queryFn: () => apiFetch(`${BASE}/api/analytics/project-timeline`),
  });
}

export function useCostPerSqftAnalytics() {
  return useQuery<CostPerSqftRow[]>({
    queryKey: ["analytics", "cost-per-sqft"],
    queryFn: () => apiFetch(`${BASE}/api/analytics/cost-per-sqft`),
  });
}

export function useJobMilestones(jobId: number) {
  return useQuery<TimelineRow[]>({
    queryKey: ["analytics", "milestones", jobId],
    queryFn: () => apiFetch(`${BASE}/api/jobs/${jobId}/milestones`),
    enabled: !!jobId,
  });
}
