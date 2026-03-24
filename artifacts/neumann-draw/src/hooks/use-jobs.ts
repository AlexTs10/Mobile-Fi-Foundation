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
    mutationFn: async (variables: { data: { address: string; status: string } }) => {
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
    mutationFn: async ({ id, status }: { id: number; status: string }) => {
      const res = await fetch(`${BASE}/api/jobs/${id}/status`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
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
