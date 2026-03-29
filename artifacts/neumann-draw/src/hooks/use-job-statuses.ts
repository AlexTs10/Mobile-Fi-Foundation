import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface JobStatusConfig {
  id: number;
  name: string;
  label: string;
  active: boolean;
  sortOrder: number;
}

export function useJobStatuses(showAll = false) {
  return useQuery({
    queryKey: ["/api/job-statuses", showAll],
    queryFn: async () => {
      const url = showAll ? `${BASE}/api/job-statuses?all=true` : `${BASE}/api/job-statuses`;
      const res = await fetch(url, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch job statuses");
      return res.json() as Promise<JobStatusConfig[]>;
    },
  });
}

export function useToggleJobStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: { id: number; active: boolean }) => {
      const res = await fetch(`${BASE}/api/job-statuses/${id}`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status");
      return data as JobStatusConfig;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/job-statuses"] });
    },
  });
}
