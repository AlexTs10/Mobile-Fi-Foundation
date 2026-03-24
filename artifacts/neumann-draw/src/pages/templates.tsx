import { useState, useRef, useEffect } from "react";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  useTemplates,
  useTemplate,
  useCreateTemplate,
  useUpdateTemplate,
  useDeleteTemplate,
  useCreateTemplateLineItem,
  useUpdateTemplateLineItem,
  useDeleteTemplateLineItem,
  type TemplateSummary,
  type TemplateLineItem,
} from "@/hooks/use-templates";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  FolderPlus,
  GitBranch,
  ArrowLeft,
  Loader2,
  FileText,
  Clock,
} from "lucide-react";

// ── Formatters ────────────────────────────────────────────────────────────────
function fmtMoney(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

function fmtDate(d: string) {
  return new Date(d).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// ── Inline editable cell ──────────────────────────────────────────────────────
function InlineCell({
  value,
  onSave,
  type = "text",
  placeholder = "—",
  className = "",
}: {
  value: string;
  onSave: (v: string) => void;
  type?: "text" | "number";
  placeholder?: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) inputRef.current.focus();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (draft !== value) onSave(draft);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type={type}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") { setDraft(value); setEditing(false); }
        }}
        className={`border border-primary/50 rounded px-2 py-0.5 text-sm outline-none focus:ring-2 focus:ring-primary/20 bg-white ${className}`}
        onClick={(e) => e.stopPropagation()}
      />
    );
  }

  return (
    <span
      className={`cursor-pointer hover:bg-primary/5 px-1 rounded min-w-[2rem] inline-block ${value ? "" : "text-slate-400 italic"} ${className}`}
      onClick={(e) => { e.stopPropagation(); setEditing(true); setDraft(value); }}
    >
      {value || placeholder}
    </span>
  );
}

// ── Template editor ───────────────────────────────────────────────────────────
function TemplateEditor({
  templateId,
  onBack,
}: {
  templateId: number;
  onBack: () => void;
}) {
  const { toast } = useToast();
  const { data: template, isLoading } = useTemplate(templateId);
  const updateName = useUpdateTemplate(templateId);
  const createItem = useCreateTemplateLineItem(templateId);
  const updateItem = useUpdateTemplateLineItem(templateId);
  const deleteItem = useDeleteTemplateLineItem(templateId);

  const [expandedParents, setExpandedParents] = useState<Set<number>>(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: number; isParent: boolean } | null>(null);
  const [flashRows, setFlashRows] = useState<Record<string, "success" | "error">>({});

  const flashRow = (id: string, status: "success" | "error") => {
    setFlashRows((p) => ({ ...p, [id]: status }));
    setTimeout(() => setFlashRows((p) => { const n = { ...p }; delete n[id]; return n; }), 1500);
  };

  const toggleParent = (id: number) =>
    setExpandedParents((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const saveField = async (id: number, field: string, value: string) => {
    try {
      await updateItem.mutateAsync({ id, [field]: value });
      flashRow(String(id), "success");
    } catch {
      flashRow(String(id), "error");
      toast({ title: "Failed to save", variant: "destructive" });
    }
  };

  const handleAddTradeGroup = async () => {
    try {
      const count = (template?.lineItems?.length ?? 0);
      await createItem.mutateAsync({ isParent: true, trade: "New Trade Group", displayOrder: count });
    } catch {
      toast({ title: "Failed to add trade group", variant: "destructive" });
    }
  };

  const handleAddChild = async (parentId: number) => {
    try {
      const parent = template?.lineItems?.find((p) => p.id === parentId);
      const count = parent?.children?.length ?? 0;
      await createItem.mutateAsync({
        isParent: false,
        trade: parent?.trade ?? "",
        description: "New line item",
        quantity: "1",
        unit: "lot",
        pricePerUnit: "0",
        parentId,
        displayOrder: count,
      });
      setExpandedParents((p) => { const n = new Set(p); n.add(parentId); return n; });
    } catch {
      toast({ title: "Failed to add line item", variant: "destructive" });
    }
  };

  const handleDelete = async (id: number, isParent: boolean) => {
    if (isParent) {
      setDeleteConfirm({ id, isParent });
      return;
    }
    try {
      await deleteItem.mutateAsync(id);
      flashRow(String(id), "success");
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    }
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await deleteItem.mutateAsync(deleteConfirm.id);
      setDeleteConfirm(null);
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
      setDeleteConfirm(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  if (!template) return <div className="p-8 text-slate-500">Template not found.</div>;

  const grandTotal = template.lineItems
    .flatMap((p) => p.children)
    .reduce((s, c) => s + (parseFloat(c.quantity ?? "0") * parseFloat(c.pricePerUnit ?? "0")), 0);

  return (
    <div>
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="sm" onClick={onBack} className="text-slate-500 hover:text-slate-700">
          <ArrowLeft className="w-4 h-4 mr-1" /> Back to Templates
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <InlineCell
              value={template.name}
              onSave={(v) => updateName.mutateAsync(v).catch(() => toast({ title: "Failed to save name", variant: "destructive" }))}
              className="text-2xl font-display font-bold text-slate-900"
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Clock className="w-3.5 h-3.5" />
            Last saved {fmtDate(template.updatedAt)}
          </div>
        </div>
        <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm shrink-0">
          <span className="text-slate-500">Total estimate</span>
          <span className="font-bold text-slate-900 text-base">{fmtMoney(grandTotal)}</span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {template.lineItems.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-center">
            <FolderPlus className="w-12 h-12 text-slate-300 mb-4" />
            <p className="text-slate-500 font-medium mb-1">No line items yet</p>
            <p className="text-slate-400 text-sm mb-6">Add a trade group to get started</p>
            <Button onClick={handleAddTradeGroup} disabled={createItem.isPending}>
              <Plus className="w-4 h-4 mr-2" /> Add Trade Group
            </Button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60">
                <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Trade / Description</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 hidden sm:table-cell">Qty × Unit × Price</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Total</th>
                <th className="px-4 py-3 w-16"></th>
              </tr>
            </thead>
            <tbody>
              {template.lineItems.map((parent) => {
                const isExpanded = expandedParents.has(parent.id);
                const childTotal = parent.children.reduce(
                  (s, c) => s + (parseFloat(c.quantity ?? "0") * parseFloat(c.pricePerUnit ?? "0")),
                  0
                );
                const flash = flashRows[String(parent.id)];
                return (
                  <>
                    {/* Parent row */}
                    <tr
                      key={parent.id}
                      className={`border-b border-slate-200 cursor-pointer transition-colors duration-700 ${flash === "success" ? "bg-green-50" : flash === "error" ? "bg-red-50" : "bg-slate-50 hover:bg-slate-100/80"}`}
                      onClick={() => toggleParent(parent.id)}
                    >
                      <td className="px-6 py-3 align-middle">
                        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                          <span onClick={() => toggleParent(parent.id)}>
                            {isExpanded
                              ? <ChevronDown className="w-4 h-4 text-slate-500 flex-shrink-0 cursor-pointer" />
                              : <ChevronRight className="w-4 h-4 text-slate-500 flex-shrink-0 cursor-pointer" />}
                          </span>
                          <GitBranch className="w-4 h-4 text-primary/60 flex-shrink-0" />
                          <InlineCell
                            value={parent.trade}
                            onSave={(v) => saveField(parent.id, "trade", v)}
                            className="font-bold text-slate-900 text-base"
                            placeholder="Trade name"
                          />
                          <span className="text-xs text-slate-400 bg-slate-200 px-2 py-0.5 rounded-full flex-shrink-0">
                            {parent.children.length} item{parent.children.length !== 1 ? "s" : ""}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 align-middle text-slate-400 text-sm italic hidden sm:table-cell">— sub-items</td>
                      <td className="px-4 py-3 align-middle text-right font-semibold text-slate-700">{fmtMoney(childTotal)}</td>
                      <td className="px-4 py-3 align-middle">
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDelete(parent.id, true); }}
                          className="text-slate-400 hover:text-red-500 transition-colors p-1 rounded"
                          title="Delete trade group"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>

                    {/* Children rows */}
                    {isExpanded && parent.children.map((child) => {
                      const lineTotal = (parseFloat(child.quantity ?? "0") * parseFloat(child.pricePerUnit ?? "0"));
                      const cFlash = flashRows[String(child.id)];
                      return (
                        <tr
                          key={child.id}
                          className={`border-b border-slate-100 transition-colors duration-700 ${cFlash === "success" ? "bg-green-50" : cFlash === "error" ? "bg-red-50" : "hover:bg-slate-50/60"}`}
                        >
                          <td className="pl-10 pr-4 py-3 align-top">
                            <span className="inline-block w-3 h-3 mr-2 border-l-2 border-b-2 border-slate-300 rounded-bl" />
                            <InlineCell
                              value={child.description}
                              onSave={(v) => saveField(child.id, "description", v)}
                              placeholder="Description"
                              className="text-slate-700"
                            />
                          </td>
                          <td className="px-4 py-3 align-top hidden sm:table-cell">
                            <div className="flex items-center gap-1 flex-wrap">
                              <InlineCell
                                value={child.quantity ?? ""}
                                type="number"
                                onSave={(v) => saveField(child.id, "quantity", v)}
                                placeholder="qty"
                                className="w-14 text-slate-700"
                              />
                              <InlineCell
                                value={child.unit ?? ""}
                                onSave={(v) => saveField(child.id, "unit", v)}
                                placeholder="unit"
                                className="w-12 text-slate-600 text-xs"
                              />
                              <span className="text-slate-300 text-xs">×</span>
                              <InlineCell
                                value={child.pricePerUnit ?? ""}
                                type="number"
                                onSave={(v) => saveField(child.id, "pricePerUnit", v)}
                                placeholder="price"
                                className="w-20 text-slate-700"
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top text-right font-semibold text-slate-900">
                            {fmtMoney(lineTotal)}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <button
                              onClick={() => handleDelete(child.id, false)}
                              className="text-slate-400 hover:text-red-500 transition-colors p-1 rounded"
                              title="Delete line item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {/* Add line item inside parent */}
                    {isExpanded && (
                      <tr key={`add-${parent.id}`} className="border-b border-slate-100 bg-slate-50/30">
                        <td colSpan={4} className="pl-10 py-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => { e.stopPropagation(); handleAddChild(parent.id); }}
                            disabled={createItem.isPending}
                            className="h-7 text-xs bg-white border-primary/30 text-primary hover:bg-primary/5"
                          >
                            <Plus className="w-3 h-3 mr-1" /> Add Line Item
                          </Button>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Add trade group footer */}
        {template.lineItems.length > 0 && (
          <div className="px-6 py-4 border-t border-slate-100">
            <Button
              variant="outline"
              onClick={handleAddTradeGroup}
              disabled={createItem.isPending}
              className="h-9 text-sm border-dashed border-slate-300 text-slate-500 hover:text-primary hover:border-primary/40"
            >
              <FolderPlus className="w-4 h-4 mr-2" /> Add Trade Group
            </Button>
          </div>
        )}
      </div>

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-3">Delete Trade Group?</h3>
            <p className="text-slate-600 text-sm mb-6">
              This will permanently delete this trade group and all its line items from the template.
              Line items already loaded onto jobs will not be affected.
            </p>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
              <Button variant="destructive" onClick={confirmDelete} disabled={deleteItem.isPending}>
                {deleteItem.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Templates list ────────────────────────────────────────────────────────────
function TemplatesList({
  onSelect,
}: {
  onSelect: (id: number) => void;
}) {
  const { toast } = useToast();
  const { data: templates, isLoading } = useTemplates();
  const createTemplate = useCreateTemplate();
  const deleteTemplate = useDeleteTemplate();

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<TemplateSummary | null>(null);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      const created = await createTemplate.mutateAsync(newName.trim());
      setNewName("");
      setCreating(false);
      onSelect(created.id);
    } catch {
      toast({ title: "Failed to create template", variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await deleteTemplate.mutateAsync(deleteConfirm.id);
      setDeleteConfirm(null);
    } catch {
      toast({ title: "Failed to delete template", variant: "destructive" });
      setDeleteConfirm(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">SOW Templates</h1>
          <p className="mt-1 text-slate-500 text-sm">Create reusable budget templates to quickly populate job SOWs.</p>
        </div>
        <Button onClick={() => setCreating(true)} className="shrink-0">
          <Plus className="w-4 h-4 mr-2" /> Create New Template
        </Button>
      </div>

      {/* Create inline form */}
      {creating && (
        <div className="bg-white border border-primary/30 rounded-xl p-4 mb-4 flex items-center gap-3 shadow-sm">
          <input
            autoFocus
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreate();
              if (e.key === "Escape") { setCreating(false); setNewName(""); }
            }}
            placeholder="Template name (e.g. Full Renovation Standard)"
            className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
          />
          <Button onClick={handleCreate} disabled={!newName.trim() || createTemplate.isPending} size="sm">
            {createTemplate.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => { setCreating(false); setNewName(""); }}>Cancel</Button>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      ) : templates?.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl py-20 flex flex-col items-center text-center">
          <FileText className="w-12 h-12 text-slate-300 mb-4" />
          <p className="text-slate-500 font-medium mb-1">No templates yet</p>
          <p className="text-slate-400 text-sm mb-6">Create your first template to reuse across jobs</p>
          <Button onClick={() => setCreating(true)}>
            <Plus className="w-4 h-4 mr-2" /> Create New Template
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {templates?.map((t) => (
            <div
              key={t.id}
              className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between shadow-sm hover:border-primary/30 hover:shadow-md transition-all cursor-pointer group"
              onClick={() => onSelect(t.id)}
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <FileText className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <div className="font-semibold text-slate-900 group-hover:text-primary transition-colors">{t.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-3">
                    <span>{t.lineItemCount} line item{t.lineItemCount !== 1 ? "s" : ""}</span>
                    <span>·</span>
                    <span>by {t.createdByName ?? "Unknown"}</span>
                    <span>·</span>
                    <span>Updated {fmtDate(t.updatedAt)}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); setDeleteConfirm(t); }}
                className="text-slate-300 hover:text-red-500 transition-colors p-2 rounded-lg hover:bg-red-50 opacity-0 group-hover:opacity-100"
                title="Delete template"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-3">Delete Template?</h3>
            <p className="text-slate-600 text-sm mb-2">
              You are about to delete <strong>{deleteConfirm.name}</strong>.
            </p>
            <p className="text-slate-500 text-sm mb-6">
              Deleting this template will not affect any jobs it has already been loaded onto. Are you sure?
            </p>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
              <Button variant="destructive" onClick={handleDelete} disabled={deleteTemplate.isPending}>
                {deleteTemplate.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function TemplatesPage() {
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8">
        {selectedTemplateId === null ? (
          <TemplatesList onSelect={setSelectedTemplateId} />
        ) : (
          <TemplateEditor templateId={selectedTemplateId} onBack={() => setSelectedTemplateId(null)} />
        )}
      </main>
    </div>
  );
}
