import { useQuery } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface VarianceLineItem {
  id: number;
  trade: string;
  description: string;
  contractorName: string | null;
  originalQuotedAmount: number | null;
  approvedAmount: number;
  postSowReason: string | null;
  addedHow: "contractor_request" | "admin_added" | "post_sow_addition";
}

export interface VarianceChangeOrder {
  id: number;
  trade: string;
  description: string;
  amount: number;
  pmExplanation: string | null;
  adminInitiated: boolean;
}

export interface JobVariance {
  jobId: number;
  jobAddress: string;
  jobStatus: string;
  originalSowTotal: number;
  approvedChangeOrdersTotal: number;
  missingLineItemsTotal: number;
  totalAuthorized: number;
  variance: number;
  variancePercent: number;
  missingLineItems: VarianceLineItem[];
  changeOrders: VarianceChangeOrder[];
}

export function useVariance() {
  return useQuery({
    queryKey: ["/api/variance"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/variance`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch variance data");
      return res.json() as Promise<JobVariance[]>;
    },
  });
}

export function useJobVariance(jobId: number) {
  return useQuery({
    queryKey: ["/api/variance", jobId],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/variance/${jobId}`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch job variance");
      return res.json() as Promise<JobVariance>;
    },
    enabled: jobId > 0,
  });
}
