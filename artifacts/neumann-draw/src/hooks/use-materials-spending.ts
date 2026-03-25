import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface MaterialsSpendingEntry {
  id: number;
  jobId: number;
  amount: string;
  note: string | null;
  enteredByUserId: number;
  enteredByName: string | null;
  createdAt: string;
}

export function useMaterialsSpending(jobId: number) {
  return useQuery({
    queryKey: [`/api/jobs/${jobId}/materials-spending`],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/jobs/${jobId}/materials-spending`, {
        headers: getHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fetch materials spending");
      return res.json() as Promise<MaterialsSpendingEntry[]>;
    },
    enabled: !!jobId,
  });
}

export function useAddMaterialsSpending(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { amount: string; note?: string }) => {
      const res = await fetch(`${BASE}/api/jobs/${jobId}/materials-spending`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error || "Failed to add spending");
      }
      return res.json() as Promise<MaterialsSpendingEntry>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/jobs/${jobId}/materials-spending`] });
    },
  });
}

export function useDeleteMaterialsSpending(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (spendingId: number) => {
      const res = await fetch(`${BASE}/api/jobs/${jobId}/materials-spending/${spendingId}`, {
        method: "DELETE",
        headers: getHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error || "Failed to delete spending entry");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/jobs/${jobId}/materials-spending`] });
    },
  });
}
