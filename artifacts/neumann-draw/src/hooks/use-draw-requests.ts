import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface LineItemBudget {
  lineItemId: number;
  trade: string;
  description: string;
  totalBudgeted: number;
  approvedChangeOrderTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  remaining: number;
  percentDrawn: number;
  maxRequestablePercent: number;
}

export interface DrawRequestLineItem {
  lineItemId: number;
  trade: string;
  description: string;
  percentRequested: string;
  dollarAmount: string;
}

export interface DrawRequest {
  id: number;
  jobId: number;
  jobAddress: string;
  submittedByUserId: number;
  contractorName: string;
  contractorCompany: string | null;
  status: "pending" | "approved" | "rejected" | "paid";
  totalAmount: string;
  workCompletedDescription: string;
  firstPaymentAchAttached: boolean;
  createdAt: string;
  lineItems: DrawRequestLineItem[];
}

export function useLineItemBudgets(jobId: number) {
  return useQuery({
    queryKey: ["/api/jobs", jobId, "line-items/budget"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/jobs/${jobId}/line-items/budget`, {
        headers: getHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fetch budget");
      return res.json() as Promise<LineItemBudget[]>;
    },
    enabled: !!jobId,
  });
}

export function useDrawRequests() {
  return useQuery({
    queryKey: ["/api/draw-requests"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/draw-requests`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch draw requests");
      return res.json() as Promise<DrawRequest[]>;
    },
  });
}

export function useDrawRequest(id: number) {
  return useQuery({
    queryKey: ["/api/draw-requests", id],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/draw-requests/${id}`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch draw request");
      return res.json() as Promise<DrawRequest>;
    },
    enabled: !!id,
  });
}

export function useCreateDrawRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      jobId: number;
      workCompletedDescription: string;
      lineItems: { lineItemId: number; percentRequested: number }[];
    }) => {
      const res = await fetch(`${BASE}/api/draw-requests`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit draw request");
      return data as DrawRequest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/draw-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}
