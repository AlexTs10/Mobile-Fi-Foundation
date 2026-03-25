import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useGetJobs as useGeneratedGetJobs, useGetJobById as useGeneratedGetJobById } from "@workspace/api-client-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export function useJobs() {
  return useGeneratedGetJobs({
    request: { headers: getHeaders() }
  });
}

export function useJob(id: number) {
  return useGeneratedGetJobById(id, {
    request: { headers: getHeaders() }
  });
}

export function useCreateJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (variables: { data: { address: string; status: string; sqft?: number | null; renovationType?: string | null } }) => {
      const res = await fetch(`${BASE}/api/jobs`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(variables.data),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create job");
      return data as { id: number; address: string; status: string };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useUpdateJobStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, stageDate }: { id: number; status: string; stageDate?: string }) => {
      const res = await fetch(`${BASE}/api/jobs/${id}/status`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ status, stageDate }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useUpdateJobDetails() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, sqft, renovationType }: { id: number; sqft?: number | null; renovationType?: string | null }) => {
      const res = await fetch(`${BASE}/api/jobs/${id}/details`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ sqft, renovationType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update job details");
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      queryClient.invalidateQueries({ queryKey: [`/api/jobs/${variables.id}`] });
    },
  });
}

export function useDeleteJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE}/api/jobs/${id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete job");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

export function useDeleteLineItem(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (lineItemId: number) => {
      const res = await fetch(`${BASE}/api/line-items/${lineItemId}`, {
        method: "DELETE",
        headers: getHeaders(),
      });
      if (res.status === 204) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to delete line item");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/jobs/${jobId}`] });
    },
  });
}

export function useReorderLineItems(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (items: { id: number; displayOrder: number }[]) => {
      const res = await fetch(`${BASE}/api/jobs/${jobId}/line-items/reorder`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reorder line items");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/jobs/${jobId}`] });
    },
  });
}
