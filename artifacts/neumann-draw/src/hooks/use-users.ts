import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export function useUsers() {
  return useQuery({
    queryKey: ["/api/users"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/users`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch users");
      return res.json() as Promise<{
        id: number;
        name: string;
        companyName: string | null;
        email: string | null;
        phone: string | null;
        role: string;
        tradeSpecialty: string | null;
        createdAt: string;
      }[]>;
    },
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      name: string;
      companyName?: string;
      email: string;
      phone?: string;
      password: string;
      role: "pm" | "ops" | "owner";
    }) => {
      const res = await fetch(`${BASE}/api/users`, {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create user");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
    },
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE}/api/users/${id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete user");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
    },
  });
}
