import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface BudgetCODetail {
  id: number;
  amount: number;
  rootCauseCategory: string | null;
  pmExplanation: string | null;
}

export interface BudgetLineItem {
  id: number;
  jobId: number;
  parentLineItemId: number | null;
  trade: string;
  description: string;
  contractorName: string | null;
  contractorCompany: string | null;
  placeholderName: string | null;
  totalBudgeted: number;
  laborTotal: number;
  materialsTotal: number;
  constructionMaterialsNeumannTotal: number;
  constructionMaterialsContractorTotal: number;
  designMaterialsTotal: number;
  designMaterialsNeumannTotal: number;
  designMaterialsContractorTotal: number;
  approvedChangeOrderTotal: number;
  laborCOTotal: number;
  constructionMaterialsCOTotal: number;
  designMaterialsCOTotal: number;
  generalCOTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  remaining: number;
  percentDrawn: number;
  isParent: boolean;
  wasMissingFromSow: boolean | null;
  postSowAddition: boolean | null;
  changeOrders: BudgetCODetail[];
  children: BudgetLineItem[];
}

export interface BudgetTotals {
  totalBudgeted: number;
  laborTotal: number;
  materialsTotal: number;
  constructionMaterialsNeumannTotal: number;
  constructionMaterialsContractorTotal: number;
  designMaterialsTotal: number;
  designMaterialsNeumannTotal: number;
  designMaterialsContractorTotal: number;
  approvedChangeOrderTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  remaining: number;
  percentDrawn: number;
  totalMaterialsBudget: number;
  totalMaterialsSpent: number;
  materialsRemaining: number;
  materialsVariancePct: number;
  trueTotalBudget: number;
  trueTotalCost: number;
  trueRemaining: number;
}

export interface BudgetJob {
  id: number;
  address: string;
  status: string;
  lineItems: BudgetLineItem[];
  constructionMaterialsActuals: number;
  designMaterialsActuals: number;
  jobTotals: BudgetTotals;
}

export interface BudgetTrackerData {
  jobs: BudgetJob[];
  portfolioTotals: BudgetTotals;
}

export function useBudgetTracker() {
  return useQuery({
    queryKey: ["/api/budget-tracker"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/budget-tracker`, { headers: { ...getHeaders(), "Cache-Control": "no-cache" } });
      if (!res.ok) throw new Error("Failed to fetch budget tracker data");
      return res.json() as Promise<BudgetTrackerData>;
    },
  });
}

export function useBudgetTrackerJob(jobId: number) {
  return useQuery({
    queryKey: ["/api/budget-tracker", jobId],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/budget-tracker/${jobId}`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch job budget data");
      return res.json() as Promise<BudgetTrackerData>;
    },
    enabled: !!jobId,
  });
}

export function useUpdateMaterialsActuals(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { constructionMaterialsActuals?: number; designMaterialsActuals?: number }) => {
      const res = await fetch(`${BASE}/api/budget-tracker/${jobId}/materials-actuals`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getHeaders() },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to update materials actuals");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
    },
  });
}
