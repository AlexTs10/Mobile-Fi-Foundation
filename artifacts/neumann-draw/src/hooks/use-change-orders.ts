import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface ChangeOrder {
  id: number;
  jobId: number;
  jobAddress: string;
  lineItemId: number | null;
  lineItemTrade: string | null;
  lineItemTotalBudgeted: string | null;
  trade: string;
  requestedByUserId: number;
  contractorName: string;
  contractorCompany: string | null;
  amountRequested: string;
  description: string;
  costType: string;
  status: "pending" | "approved" | "rejected";
  pmExplanation: string | null;
  adminInitiated: boolean;
  adminReason: string | null;
  adminInitiatedBy: number | null;
  createdAt: string;
}

export function useChangeOrders() {
  return useQuery({
    queryKey: ["/api/change-orders"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/change-orders`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch change orders");
      return res.json() as Promise<ChangeOrder[]>;
    },
  });
}

export function useCreateChangeOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      jobId: number;
      lineItemId: number;
      trade: string;
      amountRequested: number;
      description: string;
      costType?: string;
      submittedOnBehalfOfUserId?: number;
      adminReason?: string;
    }) => {
      const res = await fetch(`${BASE}/api/change-orders`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit change order");
      return data as ChangeOrder;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/change-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useApproveChangeOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, pmExplanation, rootCauseCategory, costType }: { id: number; pmExplanation: string; rootCauseCategory: string; costType?: string }) => {
      const res = await fetch(`${BASE}/api/change-orders/${id}/approve`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ pmExplanation, rootCauseCategory, costType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to approve");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/change-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useRejectChangeOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, pmExplanation }: { id: number; pmExplanation?: string }) => {
      const res = await fetch(`${BASE}/api/change-orders/${id}/reject`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ pmExplanation }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reject");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/change-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useOverrideChangeOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      status,
      pmExplanation,
    }: {
      id: number;
      status: "approved" | "rejected" | "pending";
      pmExplanation?: string;
    }) => {
      const res = await fetch(`${BASE}/api/change-orders/${id}/override`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ status, pmExplanation }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to override");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/change-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useSplitChangeOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      items,
      rootCauseCategory,
      pmExplanation,
    }: {
      id: number;
      items: { description: string; amountRequested: number; lineItemId: number; trade: string }[];
      rootCauseCategory: string;
      pmExplanation: string;
    }) => {
      const res = await fetch(`${BASE}/api/change-orders/${id}/split`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ items, rootCauseCategory, pmExplanation }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to split change order");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/change-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export interface COSplitItem {
  description: string;
  amount: number;
  line_item_id?: number;
  new_line_item?: {
    parent_line_item_id?: number;
    new_parent_trade?: string;
    trade: string;
    name: string;
    description: string;
    quantity: number;
    unit: string;
    price_per_unit: number;
  };
}

export function useSplitApproveChangeOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      pmExplanation,
      rootCauseCategory,
      costType,
      items,
    }: {
      id: number;
      pmExplanation: string;
      rootCauseCategory?: string;
      costType?: string;
      items: COSplitItem[];
    }) => {
      const res = await fetch(`${BASE}/api/change-orders/${id}/split-approve`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ pmExplanation, rootCauseCategory, costType, items }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to split-approve change order");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/change-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useDeleteChangeOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE}/api/change-orders/${id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete change order");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/change-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}
