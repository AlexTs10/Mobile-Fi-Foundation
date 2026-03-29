import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface MissingLineItemRequest {
  id: number;
  jobId: number;
  jobAddress: string;
  requestedByUserId: number;
  contractorName: string;
  trade: string;
  description: string;
  quotedAmount: string;
  pmAdjustedAmount: string | null;
  status: "pending" | "approved" | "rejected" | "paid";
  reason: string | null;
  createdAt: string;
}

export function useMissingLineItemRequests() {
  return useQuery({
    queryKey: ["/api/missing-line-item-requests"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/missing-line-item-requests`, {
        headers: { ...getHeaders(), "Cache-Control": "no-cache" },
      });
      if (!res.ok) throw new Error("Failed to fetch missing line item requests");
      return res.json() as Promise<MissingLineItemRequest[]>;
    },
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
}

export function useCreateMissingLineItemRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      jobId: number;
      trade: string;
      description: string;
      quotedAmount: number;
    }) => {
      const res = await fetch(`${BASE}/api/missing-line-item-requests`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit request");
      return data as MissingLineItemRequest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/missing-line-item-requests"] });
    },
  });
}

export interface SowChild {
  id: number;
  description: string;
  trade: string;
  totalBudgeted: number;
  totalDrawn: number;
  remaining: number;
}

export interface SowParent {
  id: number;
  trade: string;
  children: SowChild[];
}

export function useJobSow(jobId: number | null) {
  return useQuery<SowParent[]>({
    queryKey: ["/api/jobs", jobId, "sow"],
    enabled: jobId !== null,
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/jobs/${jobId}/sow`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to load SOW");
      return res.json();
    },
  });
}

export function useApproveMissingLineItemRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      id: number;
      pmAdjustedAmount?: number;
      matchedJobId?: number;
      existingLineItemId?: number;
      unit?: string;
      quantity?: number;
      pricePerUnit?: number;
      parentLineItemId?: number;
      newParentTrade?: string;
    }) => {
      const { id, ...rest } = body;
      const res = await fetch(`${BASE}/api/missing-line-item-requests/${id}/approve`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(rest),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to approve");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/missing-line-item-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
    },
  });
}

export function useMarkMissingLineItemRequestPaid() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE}/api/missing-line-item-requests/${id}/paid`, {
        method: "PATCH",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to mark as paid");
      return data as MissingLineItemRequest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/missing-line-item-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
    },
  });
}

export function useRejectMissingLineItemRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { id: number; reason?: string }) => {
      const { id, ...rest } = body;
      const res = await fetch(`${BASE}/api/missing-line-item-requests/${id}/reject`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(rest),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reject");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/missing-line-item-requests"] });
    },
  });
}
