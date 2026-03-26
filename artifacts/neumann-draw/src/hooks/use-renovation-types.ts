import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface RenovationType {
  id: number;
  name: string;
  active: boolean;
  createdByUserId: number | null;
  createdAt: string;
}

export function useRenovationTypes() {
  return useQuery({
    queryKey: ["/api/renovation-types"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/renovation-types`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch renovation types");
      return res.json() as Promise<RenovationType[]>;
    },
    staleTime: 0,
    gcTime: 1000 * 60 * 5,
    refetchOnMount: true,
  });
}

export function useAllRenovationTypes() {
  return useQuery({
    queryKey: ["/api/renovation-types/all"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/renovation-types?all=true`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch renovation types");
      return res.json() as Promise<RenovationType[]>;
    },
    staleTime: 0,
    gcTime: 1000 * 60 * 5,
    refetchOnMount: true,
  });
}

export function useCreateRenovationType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(`${BASE}/api/renovation-types`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create renovation type");
      return data as RenovationType;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/renovation-types/all"] });
    },
  });
}

export function useToggleRenovationType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: { id: number; active: boolean }) => {
      const res = await fetch(`${BASE}/api/renovation-types/${id}`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update renovation type");
      return data as RenovationType;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/renovation-types/all"] });
    },
  });
}
