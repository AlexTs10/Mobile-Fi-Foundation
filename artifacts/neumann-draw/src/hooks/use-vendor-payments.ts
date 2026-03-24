import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ─── Public helpers ───────────────────────────────────────────────────────────

export async function lookupVendor(email: string): Promise<{
  is_returning: boolean;
  name?: string;
  companyName?: string;
}> {
  const res = await fetch(`${BASE}/api/vendor/lookup?email=${encodeURIComponent(email)}`);
  if (!res.ok) throw new Error("Lookup failed");
  return res.json();
}

export function usePublicJobs() {
  return useQuery<{ id: number; address: string }[]>({
    queryKey: ["public-jobs"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/jobs/public`);
      if (!res.ok) throw new Error("Failed to load jobs");
      return res.json();
    },
  });
}

export function usePublicParentLineItems(jobId: number | null) {
  return useQuery<{ id: number; trade: string }[]>({
    queryKey: ["public-parent-line-items", jobId],
    enabled: jobId !== null,
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/jobs/${jobId}/line-items/public`);
      if (!res.ok) throw new Error("Failed to load line items");
      return res.json();
    },
  });
}

export function usePublicChildLineItems(parentId: number | null) {
  return useQuery<{ id: number; description: string; trade: string }[]>({
    queryKey: ["public-child-line-items", parentId],
    enabled: parentId !== null,
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/line-items/${parentId}/children/public`);
      if (!res.ok) throw new Error("Failed to load line items");
      return res.json();
    },
  });
}

export function useSubmitVendorPaymentRequest() {
  return useMutation<{ success: boolean; id: number }, Error, FormData>({
    mutationFn: async (formData: FormData) => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");
      return data;
    },
  });
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface VendorPaymentRequest {
  id: number;
  vendorName: string;
  vendorCompany: string | null;
  vendorEmail: string;
  vendorPhone: string | null;
  vendorAchRouting?: string;
  vendorAchAccount?: string;
  vendorAchAccountType?: string;
  vendorW9Path?: string | null;
  jobId: number;
  jobAddress: string;
  description: string;
  amountRequested: string;
  invoicePath: string | null;
  status: "pending" | "approved" | "rejected";
  rejectionReason: string | null;
  lineItemId: number | null;
  createdNewLineItem: boolean;
  approvedByUserId: number | null;
  createdAt: string;
}

export interface OneTimeVendor {
  id: number;
  name: string;
  companyName: string | null;
  email: string;
  phone: string | null;
  createdAt: string;
  requestCount: number;
  totalApproved: number;
}

// ─── Authenticated hooks ──────────────────────────────────────────────────────

function authHeaders() {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function useVendorPaymentRequests(status: string = "all") {
  return useQuery<VendorPaymentRequest[]>({
    queryKey: ["vendor-payment-requests", status],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests?status=${status}`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load vendor payment requests");
      return res.json();
    },
  });
}

export function useVendorPaymentRequest(id: number | null) {
  return useQuery<VendorPaymentRequest>({
    queryKey: ["vendor-payment-request", id],
    enabled: id !== null,
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests/${id}`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load vendor payment request");
      return res.json();
    },
  });
}

export function useApproveVendorPaymentRequest() {
  const qc = useQueryClient();
  return useMutation<
    { success: boolean },
    Error,
    {
      id: number;
      line_item_id?: number;
      new_line_item?: {
        parent_line_item_id?: number;
        trade: string;
        description: string;
        quantity: number;
        unit: string;
        price_per_unit: number;
      };
    }
  >({
    mutationFn: async ({ id, ...body }) => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests/${id}/approve`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Approval failed");
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendor-payment-requests"] });
    },
  });
}

export function useRejectVendorPaymentRequest() {
  const qc = useQueryClient();
  return useMutation<{ success: boolean }, Error, { id: number; rejection_reason?: string }>({
    mutationFn: async ({ id, rejection_reason }) => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests/${id}/reject`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ rejection_reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rejection failed");
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendor-payment-requests"] });
    },
  });
}

export function useVendorList() {
  return useQuery<OneTimeVendor[]>({
    queryKey: ["vendor-list"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests/vendors/list`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load vendors");
      return res.json();
    },
  });
}

export function useCreateGuestRequestLink() {
  return useMutation<{ link: string; token: string }, Error, { jobId?: number | null }>({
    mutationFn: async ({ jobId }) => {
      const token = localStorage.getItem("neumann_token");
      const res = await fetch(`${BASE}/api/vendor-payment-requests/guest-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ jobId: jobId ?? null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create guest request link");
      return data;
    },
  });
}
