import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface LineItemBudget {
  lineItemId: number;
  parentLineItemId?: number | null;
  parentTrade?: string | null;
  trade: string;
  description: string;
  totalBudgeted: number;
  approvedChangeOrderTotal: number;
  laborCOTotal: number;
  constructionMaterialsCOTotal: number;
  designMaterialsCOTotal: number;
  generalCOTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  pendingAmount: number;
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
  approvedAmount: string | null;
  approvalStatus: "pending" | "approved" | "partial" | "denied";
  approvalReason: string | null;
  contractorStartDate: string | null;
  contractorEndDate: string | null;
  pmStartDate: string | null;
  pmEndDate: string | null;
}

export interface DrawRequest {
  id: number;
  jobId: number;
  jobAddress: string;
  submittedByUserId: number;
  contractorName: string;
  contractorCompany: string | null;
  contractorW9OnFile: boolean;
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
    staleTime: 0,
    refetchOnMount: "always",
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
    mutationFn: async (body: any) => {
      const res = await fetch(`${BASE}/api/draw-requests`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit draw request");
      return data as DrawRequest;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/draw-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      if (variables?.jobId) {
        queryClient.invalidateQueries({ queryKey: ["/api/jobs", variables.jobId, "line-items/budget"] });
      }
    },
  });
}

export function useApproveDrawRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE}/api/draw-requests/${id}/approve`, {
        method: "PATCH",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to approve");
      return data as DrawRequest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/draw-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useRejectDrawRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: number; reason?: string }) => {
      const res = await fetch(`${BASE}/api/draw-requests/${id}/reject`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reject");
      return data as DrawRequest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/draw-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useMarkDrawRequestAsPaid() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE}/api/draw-requests/${id}/mark-paid`, {
        method: "PATCH",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to mark as paid");
      return data as DrawRequest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/draw-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useOverrideDrawRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: number; status: "pending" | "approved" | "rejected" | "paid" }) => {
      const res = await fetch(`${BASE}/api/draw-requests/${id}/override`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save approval");
      return data as DrawRequest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/draw-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useDeleteDrawRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE}/api/draw-requests/${id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete draw request");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/draw-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

// Aliases for backwards compatibility
export const usePaidDrawRequest = useMarkDrawRequestAsPaid;

export function useEditApprovalDrawRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      lineItems,
    }: {
      id: number;
      lineItems: {
        lineItemId: number;
        approvalStatus: "approved" | "partial" | "denied";
        approvedAmount: number;
        approvalReason?: string;
        pmStartDate?: string;
        pmEndDate?: string;
        verifiedStartDate?: string;
        verifiedEndDate?: string;
      }[];
    }) => {
      const res = await fetch(`${BASE}/api/draw-requests/${id}/edit-approval`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ lineItems }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save approval");
      return data as DrawRequest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/draw-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}
