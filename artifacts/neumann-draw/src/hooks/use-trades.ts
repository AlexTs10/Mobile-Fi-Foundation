import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface Trade {
  id: number;
  name: string;
  active: boolean;
  createdByUserId: number | null;
  createdAt: string;
}

export function useTrades() {
  return useQuery({
    queryKey: ["/api/trades"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/trades`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch trades");
      return res.json() as Promise<Trade[]>;
    },
  });
}

export function useAllTrades() {
  return useQuery({
    queryKey: ["/api/trades/all"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/trades?all=true`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch trades");
      return res.json() as Promise<Trade[]>;
    },
  });
}

export function useCreateTrade() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(`${BASE}/api/trades`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create trade");
      return data as Trade;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trades/all"] });
    },
  });
}

export function useToggleTrade() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: { id: number; active: boolean }) => {
      const res = await fetch(`${BASE}/api/trades/${id}`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update trade");
      return data as Trade;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trades/all"] });
    },
  });
}
