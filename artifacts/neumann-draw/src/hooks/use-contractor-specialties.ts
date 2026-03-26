import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface ContractorSpecialty {
  id: number;
  name: string;
  active: boolean;
  createdAt: string;
}

export function useContractorSpecialties() {
  return useQuery({
    queryKey: ["/api/contractor-specialties"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/contractor-specialties`);
      if (!res.ok) throw new Error("Failed to fetch specialties");
      return res.json() as Promise<ContractorSpecialty[]>;
    },
  });
}

export function useAllContractorSpecialties() {
  return useQuery({
    queryKey: ["/api/contractor-specialties/all"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/contractor-specialties?all=true`, {
        headers: getHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fetch specialties");
      return res.json() as Promise<ContractorSpecialty[]>;
    },
  });
}

export function useCreateContractorSpecialty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(`${BASE}/api/contractor-specialties`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create specialty");
      return data as ContractorSpecialty;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contractor-specialties"] });
      queryClient.invalidateQueries({ queryKey: ["/api/contractor-specialties/all"] });
    },
  });
}

export function useToggleContractorSpecialty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: { id: number; active: boolean }) => {
      const res = await fetch(`${BASE}/api/contractor-specialties/${id}`, {
        method: "PATCH",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update specialty");
      return data as ContractorSpecialty;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contractor-specialties"] });
      queryClient.invalidateQueries({ queryKey: ["/api/contractor-specialties/all"] });
    },
  });
}
