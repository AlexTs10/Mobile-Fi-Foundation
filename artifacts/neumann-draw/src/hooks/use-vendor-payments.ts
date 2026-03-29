import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ─── Public helpers ───────────────────────────────────────────────────────────

export function usePublicJobs({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery<{ id: number; address: string }[]>({
    queryKey: ["public-jobs"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/jobs/public`);
      if (!res.ok) throw new Error("Failed to load jobs");
      return res.json();
    },
    enabled,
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
  return useQuery<{ id: number; name: string | null; description: string; trade: string }[]>({
    queryKey: ["public-child-line-items", parentId],
    enabled: parentId !== null,
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/line-items/${parentId}/children/public`);
      if (!res.ok) throw new Error("Failed to load line items");
      return res.json();
    },
  });
}

// ─── Contractor portal hooks ──────────────────────────────────────────────────

export function useCheckPortalEmail() {
  return useMutation<{ exists: boolean }, Error, string>({
    mutationFn: async (email: string) => {
      const res = await fetch(`${BASE}/api/contractor-portal/check?email=${encodeURIComponent(email)}`);
      if (!res.ok) throw new Error("Email check failed");
      return res.json();
    },
  });
}

export interface PortalAuthResult {
  token: string;
  user: {
    id: number;
    name: string;
    email: string | null;
    role: "contractor";
    companyName: string | null;
    firstPaymentPending: boolean;
  };
}

export interface PortalRegisterPayload {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  password: string;
  achRouting: string;
  achAccount: string;
  achAccountType: string;
  legalName: string;
  taxIdType: string;
  taxId: string;
  w9AddressLine1: string;
  w9AddressLine2: string;
  w9City: string;
  w9State: string;
  w9Zip: string;
}

export function usePortalRegister() {
  return useMutation<PortalAuthResult, Error, PortalRegisterPayload>({
    mutationFn: async (payload: PortalRegisterPayload) => {
      const res = await fetch(`${BASE}/api/auth/register/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      return data;
    },
  });
}

export function usePortalLogin() {
  return useMutation<PortalAuthResult, Error, { email: string; password: string }>({
    mutationFn: async ({ email, password }) => {
      const res = await fetch(`${BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      return data;
    },
  });
}

export function useSubmitContractorPaymentRequest() {
  return useMutation<{ success: boolean; id: number }, Error, FormData>({
    mutationFn: async (formData: FormData) => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests`, {
        method: "POST",
        headers: authHeaders(),
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");
      return data;
    },
  });
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type PriceComparison = "match" | "over" | "under" | "missing";

export interface VendorPaymentRequest {
  id: number;
  submittedByUserId: number | null;
  vendorId: number | null;
  vendorName: string;
  vendorCompany: string | null;
  vendorEmail: string;
  vendorPhone: string | null;
  vendorAchRouting?: string | null;
  vendorAchAccount?: string | null;
  vendorAchAccountType?: string | null;
  vendorW9Path?: string | null;
  jobId: number | null;
  jobAddress: string | null;
  description: string;
  amountRequested: string;
  invoicePath: string | null;
  status: "pending" | "approved" | "rejected";
  rejectionReason: string | null;
  lineItemId: number | null;
  createdNewLineItem: boolean;
  priceComparison: PriceComparison | null;
  workStartDate: string | null;
  workEndDate: string | null;
  splitCount: number | null;
  approvedByUserId: number | null;
  createdAt: string;
}

export interface ContractorAccount {
  id: number;
  name: string;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  firstPaymentPending: boolean;
  createdAt: string;
  requestCount: number;
  totalApproved: number;
}

export interface LineItemBudget {
  totalBudgeted: number;
  approvedCOTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  remaining: number;
}

// ─── Authenticated hooks ──────────────────────────────────────────────────────

export function useVendorPaymentRequests(status: string = "all") {
  return useQuery<VendorPaymentRequest[]>({
    queryKey: ["vendor-payment-requests", status],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests?status=${status}`, {
        headers: { ...authHeaders(), "Cache-Control": "no-cache" },
      });
      if (!res.ok) throw new Error("Failed to load vendor payment requests");
      return res.json();
    },
    refetchOnWindowFocus: true,
    staleTime: 0,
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

export function useLineItemBudget(lineItemId: number | null) {
  return useQuery<LineItemBudget>({
    queryKey: ["line-item-budget", lineItemId],
    enabled: lineItemId !== null,
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests/line-item-budget/${lineItemId}`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load line item budget");
      return res.json();
    },
  });
}

export function useApproveVendorPaymentRequest() {
  const qc = useQueryClient();
  return useMutation<
    { success: boolean; priceComparison: PriceComparison },
    Error,
    {
      id: number;
      job_id?: number;
      line_item_id?: number;
      pm_start_date?: string | null;
      pm_end_date?: string | null;
      new_line_item?: {
        parent_line_item_id?: number;
        new_parent_trade?: string;
        trade: string;
        name: string;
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

export interface SplitApproveItem {
  description: string;
  amount: number;
  job_id?: number;
  line_item_id?: number;
  new_line_item?: {
    parent_line_item_id?: number;
    new_parent_trade?: string;
    trade: string;
    name: string;
    description: string;
    quantity: number;
    unit: string;
    price_per_unit: number;
  };
}

export function useSplitApproveVendorPaymentRequest() {
  const qc = useQueryClient();
  return useMutation<{ success: boolean; splitCount: number }, Error, { id: number; items: SplitApproveItem[] }>({
    mutationFn: async ({ id, items }) => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests/${id}/split-approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Split approval failed");
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendor-payment-requests"] });
    },
  });
}

export function useMarkVendorPaymentAsPaid() {
  const qc = useQueryClient();
  return useMutation<{ success: boolean }, Error, number>({
    mutationFn: async (id) => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests/${id}/mark-paid`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to mark as paid");
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendor-payment-requests"] });
      qc.invalidateQueries({ queryKey: ["draw-requests"] });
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
  return useQuery<ContractorAccount[]>({
    queryKey: ["vendor-list"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/vendor-payment-requests/vendors/list`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load contractors");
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
      if (!res.ok) throw new Error(data.error || "Failed to create link");
      return data;
    },
  });
}
