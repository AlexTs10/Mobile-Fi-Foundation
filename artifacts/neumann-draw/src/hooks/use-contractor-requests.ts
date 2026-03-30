import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface ContractorRequest {
  id: number;
  jobId: number;
  jobAddress: string;
  submittedByUserId: number;
  contractorName: string;
  contractorCompany: string | null;
  lineItemId: number | null;
  lineItemTrade: string | null;
  trade: string | null;
  description: string;
  amountRequested: string;
  status: "pending" | "approved" | "rejected";
  classifiedAs: "change_order" | "missing_line_item" | null;
  classifiedByUserId: number | null;
  rejectionReason: string | null;
  createdAt: string;
}

export function useContractorRequests() {
  return useQuery({
    queryKey: ["/api/contractor-requests"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/contractor-requests`, { 
        headers: { ...getHeaders(), "Cache-Control": "no-cache" } 
      });
      if (!res.ok) throw new Error("Failed to fetch contractor requests");
      return res.json() as Promise<ContractorRequest[]>;
    },
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
}

export function useSubmitContractorRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      jobId: number;
      lineItemId?: number | null;
      trade: string;
      description: string;
      contractorReason?: string;
      amountRequested: number;
      costType?: string;
    }) => {
      const res = await fetch(`${BASE}/api/contractor-requests`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit request");
      return data as ContractorRequest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contractor-requests"] });
    },
  });
}

export function useClassifyContractorRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      id: number;
      action: "change_order" | "missing_line_item" | "reject";
      lineItemId?: number | null;
      trade?: string;
      pmExplanation?: string;
      pmAdjustedAmount?: number | null;
    }) => {
      const { id, ...rest } = body;
      const res = await fetch(`${BASE}/api/contractor-requests/${id}/classify`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(rest),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to classify request");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contractor-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/change-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missing-line-item-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budget-tracker"] });
    },
  });
}
