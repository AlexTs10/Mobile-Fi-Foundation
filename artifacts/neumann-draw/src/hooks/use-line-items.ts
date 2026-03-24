import { useQueryClient } from "@tanstack/react-query";
import { 
  useCreateLineItem as useGeneratedCreateLineItem, 
  useUpdateLineItem as useGeneratedUpdateLineItem,
  useImportLineItems as useGeneratedImportLineItems
} from "@workspace/api-client-react";

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export function useCreateLineItem() {
  const queryClient = useQueryClient();
  return useGeneratedCreateLineItem({
    request: { headers: getHeaders() },
    mutation: {
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries({ queryKey: [`/api/jobs/${variables.id}`] });
      }
    }
  });
}

export function useUpdateLineItem() {
  const queryClient = useQueryClient();
  return useGeneratedUpdateLineItem({
    request: { headers: getHeaders() },
    mutation: {
      onSuccess: () => {
        // Invalidate all job details since we don't know which job the line item belongs to from the variables alone
        queryClient.invalidateQueries({ queryKey: [`/api/jobs`] });
      }
    }
  });
}

export function useBulkAssignLineItems(jobId: number) {
  const queryClient = useQueryClient();
  const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
  return {
    mutateAsync: async (payload: { lineItemIds: number[]; assignedToUserId: number | null; placeholderName: string | null }) => {
      const res = await fetch(`${BASE}/api/jobs/${jobId}/line-items/bulk-assign`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bulk assign failed");
      queryClient.invalidateQueries({ queryKey: [`/api/jobs/${jobId}`] });
      return data;
    },
  };
}

export function useImportLineItems() {
  const queryClient = useQueryClient();
  return useGeneratedImportLineItems({
    request: { headers: getHeaders() },
    mutation: {
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries({ queryKey: [`/api/jobs/${variables.id}`] });
      }
    }
  });
}
