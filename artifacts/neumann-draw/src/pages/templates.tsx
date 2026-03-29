import { useState, useRef, useEffect } from "react";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { useToast } from "@/hooks/use-toast";
import { useContractors } from "@/hooks/use-contractors";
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
  HardHat,
  Package,
  Pencil,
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

function calcChildTotal(child: TemplateLineItem) {
  const labor = (parseFloat(child.quantity ?? "0") || 0) * (parseFloat(child.pricePerUnit ?? "0") || 0);
  const constrMat = (parseFloat(child.materialsQuantity ?? "0") || 0) * (parseFloat(child.materialsCostPerUnit ?? "0") || 0);
  const desMat = (parseFloat(child.designMaterialsQuantity ?? "0") || 0) * (parseFloat(child.designMaterialsCostPerUnit ?? "0") || 0);
  return labor + constrMat + desMat;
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

function SheetInput({
  value, onChange, placeholder = "", type = "text", className = "",
}: {
  value: string; onChange: (v: string) => void; placeholder?: string; type?: string; className?: string;
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 bg-white ${className}`}
    />
  );
}

function SheetTextarea({ value, onChange, placeholder = "" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <textarea
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      rows={2}
      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 bg-white resize-none"
    />
  );
}

function PurchaserToggle({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-2">
      {["neumann_homes", "contractor"].map(v => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`px-3 py-1.5 text-xs rounded-full border font-medium transition-colors ${
            value === v
              ? "bg-primary text-white border-primary"
              : "bg-white text-slate-500 border-slate-200 hover:border-primary/40"
          }`}
        >
          {v === "neumann_homes" ? "Neumann Homes" : "Contractor"}
        </button>
      ))}
    </div>
  );
}

function ContractorSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data: contractors } = useContractors();
  const [searchTerm, setSearchTerm] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const filtered = contractors?.filter(c => 
    c.name?.toLowerCase().includes(searchTerm.toLowerCase())
  ) ?? [];

  const handleSelect = (name: string) => {
    onChange(name);
    setSearchTerm("");
    setShowDropdown(false);
    setIsOpen(false);
  };

  return (
    <div className="relative">
      <div className="w-full border border-slate-200 rounded-lg bg-white overflow-hidden">
        <div className="px-3 py-2">
          <input
            type="text"
            value={showDropdown ? searchTerm : value}
            onChange={e => {
              setSearchTerm(e.target.value);
              setShowDropdown(true);
            }}
            onFocus={() => {
              setShowDropdown(true);
              setIsOpen(true);
            }}
            onBlur={() => setTimeout(() => setShowDropdown(false), 100)}
            placeholder={showDropdown ? "Search…" : "Search or select contractor"}
            className="w-full outline-none text-sm bg-transparent"
          />
        </div>
      </div>
      {showDropdown && isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-50 max-h-60 overflow-y-auto">
          {value && !showDropdown && (
            <button
              type="button"
              onClick={() => handleSelect(value)}
              className="w-full text-left px-3 py-2.5 hover:bg-orange-50 bg-orange-100 border-b border-slate-200 text-sm font-medium text-slate-900 flex items-center justify-between"
            >
              {value}
              <span className="text-primary">✓</span>
            </button>
          )}
          {filtered.length > 0 ? (
            filtered.map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelect(c.name || "")}
                className={`w-full text-left px-3 py-2.5 border-b border-slate-100 last:border-b-0 text-sm transition-colors ${
                  value === c.name 
                    ? "bg-orange-100 text-slate-900 font-medium" 
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                {c.name}
                {value === c.name && <span className="float-right text-primary">✓</span>}
              </button>
            ))
          ) : (
            <div className="px-3 py-3 text-sm text-slate-500 text-center">
              {searchTerm ? "No contractors found" : "— TBD / Unassigned —"}
            </div>
          )}
          <button
            type="button"
            onClick={() => handleSelect("")}
            className="w-full text-left px-3 py-2.5 border-t border-slate-100 text-sm text-slate-600 hover:bg-slate-50"
          >
            Set placeholder name…
          </button>
        </div>
      )}
    </div>
  );
}

// ── Edit line item sheet ──────────────────────────────────────────────────────
function EditLineItemSheet({
  item,
  templateId,
  onClose,
  onDelete,
}: {
  item: TemplateLineItem;
  templateId: number;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { toast } = useToast();
  const updateItem = useUpdateTemplateLineItem(templateId);
  const deleteItem = useDeleteTemplateLineItem(templateId);

  const [itemName, setItemName] = useState(item.description || item.trade);
  const [laborDesc, setLaborDesc] = useState(item.laborDescription ?? "");
  const [qty, setQty] = useState(item.quantity ?? "");
  const [unit, setUnit] = useState(item.unit ?? "");
  const [ppu, setPpu] = useState(item.pricePerUnit ?? "");
  const [matQty, setMatQty] = useState(item.materialsQuantity ?? "");
  const [matUnit, setMatUnit] = useState(item.materialsUnit ?? "");
  const [matCpu, setMatCpu] = useState(item.materialsCostPerUnit ?? "");
  const [constrPurchaser, setConstrPurchaser] = useState(item.constructionMaterialsPurchaserType ?? "neumann_homes");
  const [cmDesc, setCmDesc] = useState(item.constructionMaterialsDescription ?? "");
  const [desQty, setDesQty] = useState(item.designMaterialsQuantity ?? "");
  const [desUnit, setDesUnit] = useState(item.designMaterialsUnit ?? "");
  const [desCpu, setDesCpu] = useState(item.designMaterialsCostPerUnit ?? "");
  const [desPurchaser, setDesPurchaser] = useState(item.designMaterialsPurchaserType ?? "neumann_homes");
  const [dmDesc, setDmDesc] = useState(item.designMaterialsDescription ?? "");
  const [placeholder, setPlaceholder] = useState(item.placeholderName ?? "");
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  const laborTotal = (parseFloat(qty) || 0) * (parseFloat(ppu) || 0);
  const matTotal = (parseFloat(matQty) || 0) * (parseFloat(matCpu) || 0);
  const desTotal = (parseFloat(desQty) || 0) * (parseFloat(desCpu) || 0);
  const grandTotal = laborTotal + matTotal + desTotal;

  const handleSave = async () => {
    if (!itemName.trim()) return;
    setSaving(true);
    try {
      await updateItem.mutateAsync({
        id: item.id,
        description: itemName.trim(),
        trade: item.trade,
        laborDescription: laborDesc || null,
        quantity: qty || null,
        unit: unit || null,
        pricePerUnit: ppu || null,
        materialsQuantity: matQty || null,
        materialsUnit: matUnit || null,
        materialsCostPerUnit: matCpu || null,
        constructionMaterialsPurchaserType: constrPurchaser,
        constructionMaterialsDescription: cmDesc || null,
        designMaterialsQuantity: desQty || null,
        designMaterialsUnit: desUnit || null,
        designMaterialsCostPerUnit: desCpu || null,
        designMaterialsPurchaserType: desPurchaser,
        designMaterialsDescription: dmDesc || null,
        placeholderName: placeholder || null,
      });
      toast({ title: "Line item saved" });
      onClose();
    } catch {
      toast({ title: "Failed to save", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) { setDeleteConfirm(true); return; }
    setSaving(true);
    try {
      await deleteItem.mutateAsync(item.id);
      onDelete();
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Edit Line Item"
      footer={
        <div className="space-y-2">
          {grandTotal > 0 && (
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-sm text-slate-500">Estimated total</span>
              <span className="font-bold text-slate-900">{fmtMoney(grandTotal)}</span>
            </div>
          )}
          <Button className="w-full" onClick={handleSave} disabled={saving || !itemName.trim()}>
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Save Changes
          </Button>
          <Button
            variant={deleteConfirm ? "destructive" : "outline"}
            className="w-full"
            onClick={handleDelete}
            disabled={saving}
          >
            <Trash2 className="w-4 h-4 mr-2" />
            {deleteConfirm ? "Confirm Delete" : "Delete Line Item"}
          </Button>
        </div>
      }
    >
      <div className="space-y-1">
        {/* Name */}
        <div className="mb-4">
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5 block">Item Name</label>
          <SheetInput value={itemName} onChange={setItemName} placeholder="e.g. Demo drywall, Install flooring" />
        </div>

        {/* LABOR SECTION */}
        <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-4 mb-3">
          <div className="flex items-center gap-2 mb-3">
            <HardHat className="w-4 h-4 text-blue-500" />
            <span className="text-sm font-bold text-blue-800">Labor</span>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-2">
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Qty</label>
              <SheetInput value={qty} onChange={setQty} placeholder="0" type="number" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Unit</label>
              <SheetInput value={unit} onChange={setUnit} placeholder="lot" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">$/Unit</label>
              <SheetInput value={ppu} onChange={setPpu} placeholder="0.00" type="number" />
            </div>
          </div>
          {laborTotal > 0 && (
            <div className="text-right text-sm font-semibold text-blue-700 mb-2">{fmtMoney(laborTotal)}</div>
          )}
          <div>
            <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Description (optional)</label>
            <SheetTextarea value={laborDesc} onChange={setLaborDesc} placeholder="Labor scope notes…" />
          </div>
        </div>

        {/* CONST. MATERIALS SECTION */}
        <div className="bg-violet-50/60 border border-violet-100 rounded-xl p-4 mb-3">
          <div className="flex items-center gap-2 mb-3">
            <Package className="w-4 h-4 text-violet-500" />
            <span className="text-sm font-bold text-violet-800">Construction Materials</span>
          </div>
          <div className="mb-2">
            <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Purchased by</label>
            <PurchaserToggle value={constrPurchaser} onChange={setConstrPurchaser} />
          </div>
          <div className="grid grid-cols-3 gap-2 mb-2">
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Qty</label>
              <SheetInput value={matQty} onChange={setMatQty} placeholder="0" type="number" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Unit</label>
              <SheetInput value={matUnit} onChange={setMatUnit} placeholder="sf" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">$/Unit</label>
              <SheetInput value={matCpu} onChange={setMatCpu} placeholder="0.00" type="number" />
            </div>
          </div>
          {matTotal > 0 && (
            <div className="text-right text-sm font-semibold text-violet-700 mb-2">{fmtMoney(matTotal)}</div>
          )}
          <div>
            <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Description (optional)</label>
            <SheetTextarea value={cmDesc} onChange={setCmDesc} placeholder="Materials spec notes…" />
          </div>
        </div>

        {/* DESIGN MATERIALS SECTION */}
        <div className="bg-teal-50/60 border border-teal-100 rounded-xl p-4 mb-3">
          <div className="flex items-center gap-2 mb-3">
            <Package className="w-4 h-4 text-teal-500" />
            <span className="text-sm font-bold text-teal-800">Design Materials</span>
          </div>
          <div className="mb-2">
            <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Purchased by</label>
            <PurchaserToggle value={desPurchaser} onChange={setDesPurchaser} />
          </div>
          <div className="grid grid-cols-3 gap-2 mb-2">
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Qty</label>
              <SheetInput value={desQty} onChange={setDesQty} placeholder="0" type="number" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Unit</label>
              <SheetInput value={desUnit} onChange={setDesUnit} placeholder="unit" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">$/Unit</label>
              <SheetInput value={desCpu} onChange={setDesCpu} placeholder="0.00" type="number" />
            </div>
          </div>
          {desTotal > 0 && (
            <div className="text-right text-sm font-semibold text-teal-700 mb-2">{fmtMoney(desTotal)}</div>
          )}
          <div>
            <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Description (optional)</label>
            <SheetTextarea value={dmDesc} onChange={setDmDesc} placeholder="Design materials spec…" />
          </div>
        </div>

        {/* CONTRACTOR ASSIGNMENT */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <HardHat className="w-4 h-4 text-slate-500" />
            <span className="text-sm font-bold text-slate-700">Default Contractor</span>
          </div>
          <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Search or type contractor name</label>
          <ContractorSearch value={placeholder} onChange={setPlaceholder} />
        </div>
      </div>
    </BottomSheet>
  );
}

// ── Add line item sheet ───────────────────────────────────────────────────────
function AddLineItemSheet({
  templateId,
  parentId,
  parentTrade,
  onClose,
}: {
  templateId: number;
  parentId: number;
  parentTrade: string;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const createItem = useCreateTemplateLineItem(templateId);

  const [itemName, setItemName] = useState("");
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState("lot");
  const [ppu, setPpu] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!itemName.trim()) return;
    setSaving(true);
    try {
      await createItem.mutateAsync({
        isParent: false,
        trade: parentTrade,
        description: itemName.trim(),
        quantity: qty || null,
        unit: unit || null,
        pricePerUnit: ppu || null,
        parentId,
      });
      toast({ title: "Line item added" });
      onClose();
    } catch {
      toast({ title: "Failed to add line item", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={`Add to ${parentTrade}`}
      footer={
        <Button className="w-full" onClick={handleSave} disabled={saving || !itemName.trim()}>
          {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
          Add Line Item
        </Button>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5 block">Item Name</label>
          <SheetInput
            value={itemName}
            onChange={setItemName}
            placeholder="e.g. Demo drywall, Install flooring"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 block">Labor Estimate (optional)</label>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Qty</label>
              <SheetInput value={qty} onChange={setQty} placeholder="0" type="number" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">Unit</label>
              <SheetInput value={unit} onChange={setUnit} placeholder="lot" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide mb-1 block">$/Unit</label>
              <SheetInput value={ppu} onChange={setPpu} placeholder="0.00" type="number" />
            </div>
          </div>
          {(parseFloat(qty) || 0) * (parseFloat(ppu) || 0) > 0 && (
            <div className="text-right text-sm font-semibold text-blue-700 mt-1">
              {fmtMoney((parseFloat(qty) || 0) * (parseFloat(ppu) || 0))}
            </div>
          )}
        </div>
        <p className="text-xs text-slate-400 italic">You can add materials, design costs, and contractor details after saving.</p>
      </div>
    </BottomSheet>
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
  const deleteItem = useDeleteTemplateLineItem(templateId);

  const [expandedParents, setExpandedParents] = useState<Set<number>>(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: number; name: string } | null>(null);
  const [editSheet, setEditSheet] = useState<TemplateLineItem | null>(null);
  const [addSheet, setAddSheet] = useState<{ parentId: number; parentTrade: string } | null>(null);

  const toggleParent = (id: number) =>
    setExpandedParents((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const handleAddTradeGroup = async () => {
    try {
      const count = (template?.lineItems?.length ?? 0);
      const created = await createItem.mutateAsync({ isParent: true, trade: "New Trade Group", displayOrder: count });
      setExpandedParents(p => new Set(p).add(created.id));
    } catch {
      toast({ title: "Failed to add trade group", variant: "destructive" });
    }
  };

  const handleDeleteParent = async () => {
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
    .reduce((s, c) => s + calcChildTotal(c), 0);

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

      {/* Line items card */}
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
          <>
            {/* Column header */}
            <div className="grid grid-cols-[1fr_auto_auto] px-5 py-2.5 border-b border-slate-200 bg-slate-50/60">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Trade / Description</span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 pr-10">Total</span>
              <span />
            </div>

            {template.lineItems.map((parent) => {
              const isExpanded = expandedParents.has(parent.id);
              const childTotal = parent.children.reduce((s, c) => s + calcChildTotal(c), 0);

              return (
                <div key={parent.id} className="border-b border-slate-100 last:border-b-0">
                  {/* Parent row */}
                  <div
                    className="flex items-center gap-3 px-5 py-3 bg-slate-50/80 cursor-pointer hover:bg-slate-100/70 transition-colors"
                    onClick={() => toggleParent(parent.id)}
                  >
                    <span onClick={e => { e.stopPropagation(); toggleParent(parent.id); }}>
                      {isExpanded
                        ? <ChevronDown className="w-4 h-4 text-slate-500 flex-shrink-0" />
                        : <ChevronRight className="w-4 h-4 text-slate-500 flex-shrink-0" />}
                    </span>
                    <GitBranch className="w-4 h-4 text-primary/60 flex-shrink-0" />
                    <div className="flex-1 min-w-0" onClick={e => e.stopPropagation()}>
                      <TradeGroupNameCell parent={parent} templateId={templateId} />
                    </div>
                    <span className="text-xs text-slate-400 bg-slate-200 px-2 py-0.5 rounded-full flex-shrink-0">
                      {parent.children.length} item{parent.children.length !== 1 ? "s" : ""}
                    </span>
                    <span className="text-sm font-semibold text-slate-700 min-w-[5rem] text-right">
                      {fmtMoney(childTotal)}
                    </span>
                    <button
                      onClick={e => { e.stopPropagation(); setDeleteConfirm({ id: parent.id, name: parent.trade }); }}
                      className="text-slate-300 hover:text-red-500 transition-colors p-1 rounded flex-shrink-0"
                      title="Delete trade group"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Children */}
                  {isExpanded && (
                    <div>
                      {parent.children.map((child) => {
                        const total = calcChildTotal(child);
                        const hasConstr = !!(child.materialsQuantity || child.materialsCostPerUnit);
                        const hasDes = !!(child.designMaterialsQuantity || child.designMaterialsCostPerUnit);
                        const laborTotal = (parseFloat(child.quantity ?? "0") || 0) * (parseFloat(child.pricePerUnit ?? "0") || 0);

                        return (
                          <div
                            key={child.id}
                            className="flex items-start gap-3 pl-12 pr-5 py-3 border-t border-slate-100 hover:bg-slate-50/60 cursor-pointer transition-colors group"
                            onClick={() => setEditSheet(child)}
                          >
                            <span className="inline-block w-3 h-3 mt-1.5 mr-1 border-l-2 border-b-2 border-slate-300 rounded-bl flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-slate-800 text-sm">
                                  {child.description || child.trade || "Untitled"}
                                </span>
                                {child.placeholderName && (
                                  <span className="inline-flex items-center gap-1 text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                                    <HardHat className="w-3 h-3" /> {child.placeholderName}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                                {laborTotal > 0 && (
                                  <span className="text-[11px] text-blue-600 flex items-center gap-1">
                                    <HardHat className="w-3 h-3" /> Labor {fmtMoney(laborTotal)}
                                  </span>
                                )}
                                {hasConstr && (
                                  <span className="text-[11px] text-violet-600 flex items-center gap-1">
                                    <Package className="w-3 h-3" /> Const. {fmtMoney((parseFloat(child.materialsQuantity ?? "0") || 0) * (parseFloat(child.materialsCostPerUnit ?? "0") || 0))}
                                  </span>
                                )}
                                {hasDes && (
                                  <span className="text-[11px] text-teal-600 flex items-center gap-1">
                                    <Package className="w-3 h-3" /> Design {fmtMoney((parseFloat(child.designMaterialsQuantity ?? "0") || 0) * (parseFloat(child.designMaterialsCostPerUnit ?? "0") || 0))}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <span className="font-semibold text-slate-900 text-sm">{fmtMoney(total)}</span>
                              <Pencil className="w-3.5 h-3.5 text-slate-300 group-hover:text-primary transition-colors" />
                            </div>
                          </div>
                        );
                      })}

                      {/* Add line item */}
                      <div className="pl-12 pr-5 py-2 border-t border-slate-100 bg-slate-50/30">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setAddSheet({ parentId: parent.id, parentTrade: parent.trade })}
                          disabled={createItem.isPending}
                          className="h-7 text-xs bg-white border-primary/30 text-primary hover:bg-primary/5"
                        >
                          <Plus className="w-3 h-3 mr-1" /> Add Line Item
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Add trade group footer */}
            <div className="px-5 py-4 border-t border-slate-100">
              <Button
                variant="outline"
                onClick={handleAddTradeGroup}
                disabled={createItem.isPending}
                className="h-9 text-sm border-dashed border-slate-300 text-slate-500 hover:text-primary hover:border-primary/40"
              >
                <FolderPlus className="w-4 h-4 mr-2" /> Add Trade Group
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Edit sheet */}
      {editSheet && (
        <EditLineItemSheet
          item={editSheet}
          templateId={templateId}
          onClose={() => setEditSheet(null)}
          onDelete={() => setEditSheet(null)}
        />
      )}

      {/* Add sheet */}
      {addSheet && (
        <AddLineItemSheet
          templateId={templateId}
          parentId={addSheet.parentId}
          parentTrade={addSheet.parentTrade}
          onClose={() => setAddSheet(null)}
        />
      )}

      {/* Delete trade group confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-3">Delete "{deleteConfirm.name}"?</h3>
            <p className="text-slate-600 text-sm mb-6">
              This will permanently delete this trade group and all its line items from the template.
              Line items already loaded onto jobs will not be affected.
            </p>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
              <Button variant="destructive" onClick={handleDeleteParent} disabled={deleteItem.isPending}>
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

// ── Trade group name inline cell (separate to use updateItem hook) ─────────────
function TradeGroupNameCell({
  parent,
  templateId,
}: {
  parent: TemplateLineItem;
  templateId: number;
}) {
  const updateItem = useUpdateTemplateLineItem(templateId);
  return (
    <InlineCell
      value={parent.trade}
      onSave={(v) => updateItem.mutateAsync({ id: parent.id, trade: v }).catch(() => {})}
      className="font-bold text-slate-900 text-base"
      placeholder="Trade name"
    />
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

      {/* Delete template confirmation */}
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
      <main className="max-w-4xl mx-auto px-4 py-8">
        {selectedTemplateId === null ? (
          <TemplatesList onSelect={setSelectedTemplateId} />
        ) : (
          <TemplateEditor
            templateId={selectedTemplateId}
            onBack={() => setSelectedTemplateId(null)}
          />
        )}
      </main>
    </div>
  );
}
