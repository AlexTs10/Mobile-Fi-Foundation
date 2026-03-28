import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const getHeaders = (): Record<string, string> => {
  const token = localStorage.getItem("neumann_token");
  return token
    ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
    : { "Content-Type": "application/json" };
};

export interface TemplateSummary {
  id: number;
  name: string;
  createdByUserId: number;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  lineItemCount: number;
}

export interface TemplateLineItem {
  id: number;
  templateId: number;
  parentId: number | null;
  isParent: boolean;
  trade: string;
  description: string;
  laborDescription: string | null;
  quantity: string | null;
  unit: string | null;
  pricePerUnit: string | null;
  materialsQuantity: string | null;
  materialsUnit: string | null;
  materialsCostPerUnit: string | null;
  constructionMaterialsPurchaserType: string;
  constructionMaterialsDescription: string | null;
  designMaterialsQuantity: string | null;
  designMaterialsUnit: string | null;
  designMaterialsCostPerUnit: string | null;
  designMaterialsPurchaserType: string;
  designMaterialsDescription: string | null;
  placeholderName: string | null;
  displayOrder: number;
  createdAt: string;
  children: TemplateLineItem[];
}

export interface TemplateFull extends TemplateSummary {
  lineItems: TemplateLineItem[];
}

export interface CostAccuracyLog {
  id: number;
  templateId: number;
  templateLineItemId: number;
  jobId: number;
  lineItemId: number;
  templateUnitCost: string;
  actualUnitCost: string;
  varianceAmount: string;
  variancePercent: string;
  flagged: boolean;
  reviewed: boolean;
  createdAt: string;
  templateName: string | null;
  templateItemTrade: string | null;
  templateItemDescription: string | null;
  jobAddress: string | null;
  jobStatus: string | null;
}

export interface CostAccuracySummary {
  templateId: number;
  templateName: string;
  totalFlagged: number;
  totalUnreviewed: number;
  avgVariancePercent: number;
  tradeNotes: string[];
}

// ── Templates list ────────────────────────────────────────────────────────────
export function useTemplates() {
  return useQuery<TemplateSummary[]>({
    queryKey: ["/api/sow-templates"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/sow-templates`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch templates");
      return res.json();
    },
  });
}

// ── Single template ───────────────────────────────────────────────────────────
export function useTemplate(id: number) {
  return useQuery<TemplateFull>({
    queryKey: ["/api/sow-templates", id],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/sow-templates/${id}`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch template");
      return res.json();
    },
    enabled: !!id,
  });
}

// ── Create template ───────────────────────────────────────────────────────────
export function useCreateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(`${BASE}/api/sow-templates`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error("Failed to create template");
      return res.json() as Promise<TemplateSummary>;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/sow-templates"] }),
  });
}

// ── Update template name ──────────────────────────────────────────────────────
export function useUpdateTemplate(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(`${BASE}/api/sow-templates/${id}`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error("Failed to update template");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/sow-templates"] });
      qc.invalidateQueries({ queryKey: ["/api/sow-templates", id] });
    },
  });
}

// ── Delete template ───────────────────────────────────────────────────────────
export function useDeleteTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE}/api/sow-templates/${id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });
      if (!res.ok) throw new Error("Failed to delete template");
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/sow-templates"] }),
  });
}

// ── Create template line item ─────────────────────────────────────────────────
export function useCreateTemplateLineItem(templateId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      isParent?: boolean;
      trade: string;
      description?: string;
      quantity?: string | null;
      unit?: string | null;
      pricePerUnit?: string | null;
      parentId?: number | null;
      displayOrder?: number;
    }) => {
      const res = await fetch(`${BASE}/api/sow-templates/${templateId}/line-items`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed to create line item");
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/sow-templates", templateId] }),
  });
}

// ── Update template line item ─────────────────────────────────────────────────
export function useUpdateTemplateLineItem(templateId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: { id: number; [key: string]: unknown }) => {
      const res = await fetch(`${BASE}/api/sow-templates/line-items/${id}`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed to update line item");
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/sow-templates", templateId] }),
  });
}

// ── Delete template line item ─────────────────────────────────────────────────
export function useDeleteTemplateLineItem(templateId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE}/api/sow-templates/line-items/${id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });
      if (!res.ok) throw new Error("Failed to delete line item");
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/sow-templates", templateId] }),
  });
}

// ── Load template onto job ────────────────────────────────────────────────────
export function useLoadTemplate(jobId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ templateId, mode }: { templateId: number; mode: "add" | "replace" }) => {
      const res = await fetch(`${BASE}/api/jobs/${jobId}/load-template`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ template_id: templateId, mode }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error ?? "Failed to load template");
      }
      return res.json() as Promise<{ parentsCreated: number; childrenCreated: number; templateName: string }>;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/jobs"] });
    },
  });
}

// ── Cost accuracy logs ────────────────────────────────────────────────────────
export function useCostAccuracyLogs(filter: string, templateId?: number, trade?: string) {
  return useQuery<CostAccuracyLog[]>({
    queryKey: ["/api/template-cost-accuracy", filter, templateId, trade],
    queryFn: async () => {
      const params = new URLSearchParams({ filter });
      if (templateId) params.set("template_id", String(templateId));
      if (trade) params.set("trade", trade);
      const res = await fetch(`${BASE}/api/template-cost-accuracy?${params}`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch cost accuracy logs");
      return res.json();
    },
  });
}

// ── Cost accuracy summary ─────────────────────────────────────────────────────
export function useCostAccuracySummary() {
  return useQuery<CostAccuracySummary[]>({
    queryKey: ["/api/template-cost-accuracy/summary"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/template-cost-accuracy/summary`, { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to fetch cost accuracy summary");
      return res.json();
    },
  });
}

// ── Mark reviewed ─────────────────────────────────────────────────────────────
export function useMarkReviewed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, updateTemplate }: { id: number; updateTemplate: boolean }) => {
      const res = await fetch(`${BASE}/api/template-cost-accuracy/${id}/reviewed`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ update_template: updateTemplate }),
      });
      if (!res.ok) throw new Error("Failed to mark reviewed");
      return res.json() as Promise<{ success: boolean; updatedTemplate: boolean; newPrice: string }>;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/template-cost-accuracy"] });
      qc.invalidateQueries({ queryKey: ["/api/sow-templates"] });
    },
  });
}
