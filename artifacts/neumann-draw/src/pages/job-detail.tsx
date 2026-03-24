import { useState } from "react";
import { useRoute, Link } from "wouter";
import { useJob } from "@/hooks/use-jobs";
import { useUpdateLineItem, useBulkAssignLineItems } from "@/hooks/use-line-items";
import { useContractors } from "@/hooks/use-contractors";
import { useAuth } from "@/hooks/use-auth";
import { useLineItemBudgets } from "@/hooks/use-draw-requests";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft, Plus, UserPlus, HardHat, FileSpreadsheet, Building, Loader2,
  TrendingUp, ChevronDown, ChevronRight, GitBranch, AlertTriangle, Pencil,
  Users, X, CheckSquare, FileDiff,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { AnimatePresence, motion } from "framer-motion";

interface LineItemWithChildren {
  id: number;
  jobId: number;
  parentLineItemId: number | null;
  trade: string;
  description: string;
  quantity: string;
  unit: string;
  pricePerUnit: string;
  totalBudgeted: string;
  assignedToUserId: number | null;
  assignedToUserName: string | null;
  placeholderName: string | null;
  wasMissingFromSow: boolean | null;
  postSowAddition: boolean | null;
  createdAt: string;
  children: LineItemWithChildren[];
}

const formatMoney = (amount: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(amount));

export default function JobDetail() {
  const [, params] = useRoute("/jobs/:id");
  const jobId = parseInt(params?.id || "0");
  const { user } = useAuth();
  const { toast } = useToast();

  const { data: job, isLoading, error } = useJob(jobId);
  const { data: contractors } = useContractors();
  const updateLineItem = useUpdateLineItem();
  const bulkAssign = useBulkAssignLineItems(jobId);

  const isContractor = user?.role === "contractor";
  const { data: budgets } = useLineItemBudgets(isContractor ? jobId : 0);

  const [assignDialogItem, setAssignDialogItem] = useState<LineItemWithChildren | null>(null);
  const [assignMode, setAssignMode] = useState<"contractor" | "placeholder">("contractor");
  const [selectedContractor, setSelectedContractor] = useState<string>("");
  const [placeholderName, setPlaceholderName] = useState("");
  const [isBulkAssign, setIsBulkAssign] = useState(false);
  const [assignPending, setAssignPending] = useState(false);

  const [expandedParents, setExpandedParents] = useState<Set<number>>(new Set());
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const isPrivileged = user?.role === "pm" || user?.role === "owner" || user?.role === "ops";

  const toggleParent = (id: number) => {
    setExpandedParents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleItem = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleParentChildren = (children: LineItemWithChildren[]) => {
    const childIds = children.map((c) => c.id);
    const allSelected = childIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        childIds.forEach((id) => next.delete(id));
      } else {
        childIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const openBulkAssignDialog = () => {
    setIsBulkAssign(true);
    setAssignMode("contractor");
    setSelectedContractor("");
    setPlaceholderName("");
    setAssignDialogItem({ id: 0, trade: `${selectedIds.size} items` } as LineItemWithChildren);
  };

  const openSingleAssignDialog = (item: LineItemWithChildren) => {
    setIsBulkAssign(false);
    setAssignMode(item.assignedToUserId ? "contractor" : "placeholder");
    setSelectedContractor(item.assignedToUserId ? item.assignedToUserId.toString() : "");
    setPlaceholderName(item.placeholderName || "");
    setAssignDialogItem(item);
  };

  const closeAssignDialog = () => {
    setAssignDialogItem(null);
    setIsBulkAssign(false);
  };

  const handleAssignSubmit = async () => {
    if (!assignDialogItem) return;

    const payload =
      assignMode === "contractor"
        ? { assignedToUserId: parseInt(selectedContractor), placeholderName: null }
        : { assignedToUserId: null, placeholderName: placeholderName };

    setAssignPending(true);
    const countBeforeReset = selectedIds.size;
    const wasBulk = isBulkAssign;

    try {
      if (wasBulk) {
        const ids = Array.from(selectedIds);
        closeAssignDialog();
        await bulkAssign.mutateAsync({ lineItemIds: ids, ...payload });
        setSelectedIds(new Set());
        setBulkMode(false);
        toast({ title: `${countBeforeReset} item${countBeforeReset !== 1 ? "s" : ""} assigned successfully` });
      } else {
        await new Promise<void>((resolve, reject) => {
          updateLineItem.mutate(
            { id: assignDialogItem.id, data: payload },
            {
              onSuccess: () => resolve(),
              onError: () => reject(new Error("Failed")),
            }
          );
        });
        closeAssignDialog();
        toast({ title: "Assigned successfully" });
      }
    } catch {
      toast({ title: "Error assigning contractor", variant: "destructive" });
    } finally {
      setAssignPending(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-green-100 text-green-800 border-green-200";
      case "complete": return "bg-slate-100 text-slate-800 border-slate-200";
      case "under_contract": return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "under_renovation": return "bg-blue-100 text-blue-800 border-blue-200";
      case "listed": return "bg-purple-100 text-purple-800 border-purple-200";
      case "closed": return "bg-green-100 text-green-800 border-green-200";
      case "archived": return "bg-slate-100 text-slate-600 border-slate-200";
      default: return "bg-slate-100 text-slate-800";
    }
  };

  if (isLoading)
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </div>
    );

  if (error || !job)
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <div className="p-8 text-center text-red-600">Failed to load job details.</div>
      </div>
    );

  const lineItems = (job.lineItems || []) as LineItemWithChildren[];

  const getTotalBudgeted = (items: LineItemWithChildren[]): number => {
    let total = 0;
    for (const item of items) {
      if (item.children && item.children.length > 0) {
        total += getTotalBudgeted(item.children);
      } else {
        total += Number(item.totalBudgeted);
      }
    }
    return total;
  };
  const totalBudgeted = getTotalBudgeted(lineItems);

  const budgetByItemId = Object.fromEntries(
    (budgets || []).map((b) => [b.lineItemId, b])
  );

  const countAllItems = (items: LineItemWithChildren[]): number => {
    return items.reduce((sum, item) => sum + 1 + countAllItems(item.children || []), 0);
  };

  function AssigneeCell({ item }: { item: LineItemWithChildren }) {
    const hasAssignee = !!item.assignedToUserId;
    const hasPlaceholder = !!item.placeholderName;

    if (hasAssignee) {
      return (
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-medium border border-blue-100 ${
            isPrivileged && !bulkMode ? "cursor-pointer hover:bg-blue-100" : ""
          }`}
          onClick={() => isPrivileged && !bulkMode && openSingleAssignDialog(item)}
        >
          <HardHat className="w-4 h-4 text-blue-500" />
          {item.assignedToUserName}
        </div>
      );
    }

    if (hasPlaceholder) {
      return (
        <div className="flex flex-col items-start gap-2">
          <div
            className={`text-slate-500 italic flex items-center gap-2 ${
              isPrivileged && !bulkMode ? "cursor-pointer hover:text-slate-700" : ""
            }`}
            onClick={() => isPrivileged && !bulkMode && openSingleAssignDialog(item)}
          >
            <span>{item.placeholderName} (TBD)</span>
          </div>
          {isPrivileged && !bulkMode && (
            <Link href={`/jobs/${job.id}/invite?lineItemId=${item.id}`}>
              <Button size="sm" variant="outline" className="h-7 text-xs bg-white">
                <UserPlus className="w-3 h-3 mr-1.5" /> Send Invite
              </Button>
            </Link>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col items-start gap-2">
        <span className="text-red-500 font-medium text-xs uppercase tracking-wider bg-red-50 px-2 py-0.5 rounded border border-red-100">
          Unassigned
        </span>
        {isPrivileged && !bulkMode && (
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => openSingleAssignDialog(item)}>
              Assign
            </Button>
            <Link href={`/jobs/${job.id}/invite?lineItemId=${item.id}`}>
              <Button size="sm" variant="default" className="h-7 text-xs">Invite</Button>
            </Link>
          </div>
        )}
      </div>
    );
  }

  function LeafRow({ item, isChild = false }: { item: LineItemWithChildren; isChild?: boolean }) {
    const isRoot = item.parentLineItemId === null;
    const isMissing = item.wasMissingFromSow;
    const isSelected = selectedIds.has(item.id);
    return (
      <tr
        className={`hover:bg-slate-50/80 transition-colors group ${isMissing ? "bg-amber-50/30" : ""} ${isSelected ? "bg-primary/5" : ""}`}
        onClick={() => bulkMode && toggleItem(item.id)}
      >
        {bulkMode && (
          <td className="pl-4 py-4 align-top w-8">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => toggleItem(item.id)}
              onClick={(e) => e.stopPropagation()}
              className="w-4 h-4 rounded border-slate-300 text-primary accent-primary cursor-pointer"
            />
          </td>
        )}
        <td className={`py-4 align-top ${isChild ? "pl-10 pr-6" : bulkMode ? "pr-6" : "px-6"}`}>
          {isChild && (
            <span className="inline-block w-3 h-3 mr-2 border-l-2 border-b-2 border-slate-300 rounded-bl mb-1" />
          )}
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <span className={`font-semibold text-slate-900 ${isChild ? "text-sm" : "text-base font-bold"}`}>{item.trade}</span>
            {isMissing && (
              <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-full font-medium">
                <AlertTriangle className="w-3 h-3" /> Missing from SOW
              </span>
            )}
          </div>
          <div className="text-slate-500 line-clamp-2 max-w-md text-sm">{item.description}</div>
        </td>
        <td className="px-6 py-4 align-top hidden sm:table-cell text-slate-600">
          {item.quantity} {item.unit}{" "}
          <span className="text-slate-400">×</span>{" "}
          {formatMoney(item.pricePerUnit)}
        </td>
        <td className="px-6 py-4 align-top text-right font-semibold text-slate-900">
          {formatMoney(item.totalBudgeted)}
        </td>
        <td className="px-6 py-4 align-top">
          {bulkMode ? (
            <span className={`text-xs ${isSelected ? "text-primary font-medium" : "text-slate-400"}`}>
              {isSelected ? "Selected" : "Click to select"}
            </span>
          ) : (
            <div className="flex flex-col gap-2">
              <AssigneeCell item={item} />
              <Link href={`/jobs/${job.id}/line-items/${item.id}/edit`}>
                <Button size="sm" variant="ghost" className="h-7 text-xs text-slate-400 hover:text-slate-700 hover:bg-slate-100 px-2">
                  <Pencil className="w-3 h-3 mr-1" /> Edit
                </Button>
              </Link>
              {isPrivileged && isRoot && !isChild && (
                <Link
                  href={`/jobs/${job.id}/line-items/new?parentLineItemId=${item.id}&parentTrade=${encodeURIComponent(item.trade)}`}
                >
                  <Button size="sm" variant="ghost" className="h-7 text-xs text-slate-400 hover:text-primary hover:bg-primary/5 px-2">
                    <Plus className="w-3 h-3 mr-1" /> Add Sub-item
                  </Button>
                </Link>
              )}
            </div>
          )}
        </td>
      </tr>
    );
  }

  function ParentRow({ item }: { item: LineItemWithChildren }) {
    const isExpanded = expandedParents.has(item.id);
    const childTotal = item.children.reduce((sum, c) => sum + Number(c.totalBudgeted), 0);
    const childIds = item.children.map((c) => c.id);
    const allChildrenSelected = childIds.length > 0 && childIds.every((id) => selectedIds.has(id));
    const someChildrenSelected = childIds.some((id) => selectedIds.has(id)) && !allChildrenSelected;

    return (
      <>
        <tr
          className="bg-slate-50 border-b border-slate-200 cursor-pointer hover:bg-slate-100/80 transition-colors"
          onClick={() => bulkMode ? toggleParentChildren(item.children) : toggleParent(item.id)}
        >
          {bulkMode && (
            <td className="pl-4 py-3.5 align-middle w-8">
              <input
                type="checkbox"
                checked={allChildrenSelected}
                ref={(el) => { if (el) el.indeterminate = someChildrenSelected; }}
                onChange={() => toggleParentChildren(item.children)}
                onClick={(e) => e.stopPropagation()}
                className="w-4 h-4 rounded border-slate-300 text-primary accent-primary cursor-pointer"
              />
            </td>
          )}
          <td className={`${bulkMode ? "pr-6" : "px-6"} py-3.5 align-middle`} colSpan={1}>
            <div className="flex items-center gap-2">
              {!bulkMode && (
                isExpanded ? (
                  <ChevronDown className="w-4 h-4 text-slate-500 flex-shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-500 flex-shrink-0" />
                )
              )}
              <GitBranch className="w-4 h-4 text-primary/60 flex-shrink-0" />
              <span className="font-bold text-slate-900 text-base">{item.trade}</span>
              <span className="text-xs text-slate-400 bg-slate-200 px-2 py-0.5 rounded-full">
                {item.children.length} sub-item{item.children.length !== 1 ? "s" : ""}
              </span>
              {bulkMode && someChildrenSelected && (
                <span className="text-xs text-primary font-medium bg-primary/10 px-2 py-0.5 rounded-full">
                  {childIds.filter((id) => selectedIds.has(id)).length} selected
                </span>
              )}
            </div>
            <div className="text-slate-500 text-sm mt-0.5 ml-10">{item.description}</div>
          </td>
          <td className="px-6 py-3.5 align-middle hidden sm:table-cell text-slate-400 text-sm italic">
            {bulkMode ? (
              <span className="text-xs text-slate-400">Click to select all</span>
            ) : (
              "— sub-items"
            )}
          </td>
          <td className="px-6 py-3.5 align-middle text-right font-semibold text-slate-700">
            {formatMoney(childTotal)}
          </td>
          <td className="px-6 py-3.5 align-middle">
            {!bulkMode && isPrivileged && (
              <Link
                href={`/jobs/${job.id}/line-items/new?parentLineItemId=${item.id}&parentTrade=${encodeURIComponent(item.trade)}`}
                onClick={(e) => e.stopPropagation()}
              >
                <Button size="sm" variant="outline" className="h-7 text-xs bg-white border-primary/30 text-primary hover:bg-primary/5">
                  <Plus className="w-3 h-3 mr-1" /> Add Sub-item
                </Button>
              </Link>
            )}
          </td>
        </tr>
        {(isExpanded || bulkMode) && (
          <>
            {item.children.map((child) => (
              <LeafRow key={child.id} item={child} isChild />
            ))}
          </>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-20">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link
          href="/jobs"
          className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-primary mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back to Jobs
        </Link>

        {/* Job Header */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 mb-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none">
            <Building className="w-48 h-48" />
          </div>

          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 relative z-10">
            <div>
              <Badge variant="outline" className={`${getStatusColor(job.status)} mb-3`}>
                {job.status.replace(/_/g, " ").toUpperCase()}
              </Badge>
              <h1 className="text-3xl sm:text-4xl font-display font-bold text-slate-900 tracking-tight leading-tight">
                {job.address}
              </h1>
              <p className="text-slate-500 mt-2 font-medium">Job ID #{job.id}</p>
            </div>

            <div className="bg-slate-50 rounded-xl p-5 border border-slate-100 min-w-[200px]">
              <div className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Total Budgeted
              </div>
              <div className="text-3xl font-display font-bold text-primary">
                {formatMoney(totalBudgeted)}
              </div>
            </div>
          </div>

          {isPrivileged && (
            <div className="flex flex-wrap gap-3 mt-8 pt-6 border-t border-slate-100">
              <Link href={`/jobs/${job.id}/line-items/new`}>
                <Button className="shadow-sm hover:shadow-md transition-all">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Line Item
                </Button>
              </Link>
              <Link href={`/jobs/${job.id}/import`}>
                <Button variant="outline" className="bg-white">
                  <FileSpreadsheet className="w-4 h-4 mr-2" />
                  Import CSV
                </Button>
              </Link>
            </div>
          )}
        </div>

        {/* Line Items */}
        <div className="flex items-center justify-between mb-4 px-1">
          <h2 className="text-xl font-display font-bold text-slate-900">
            Statement of Work ({countAllItems(lineItems)})
          </h2>
          {isPrivileged && lineItems.length > 0 && !isContractor && (
            <Button
              variant={bulkMode ? "default" : "outline"}
              size="sm"
              className={bulkMode ? "bg-primary text-white" : "bg-white"}
              onClick={() => {
                setBulkMode(!bulkMode);
                setSelectedIds(new Set());
                if (!bulkMode) {
                  setExpandedParents(new Set(lineItems.filter(i => i.children?.length > 0).map(i => i.id)));
                }
              }}
            >
              {bulkMode ? (
                <><X className="w-4 h-4 mr-2" /> Exit Bulk Select</>
              ) : (
                <><CheckSquare className="w-4 h-4 mr-2" /> Bulk Assign</>
              )}
            </Button>
          )}
        </div>

        {lineItems.length === 0 ? (
          <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-12 text-center flex flex-col items-center">
            <FileSpreadsheet className="w-12 h-12 text-slate-300 mb-4" />
            <h3 className="text-lg font-bold text-slate-800">No line items yet</h3>
            <p className="text-slate-500 mb-6 max-w-sm">
              Import a CSV or add line items manually to build out the statement of work.
            </p>
            {isPrivileged && (
              <div className="flex gap-4">
                <Link href={`/jobs/${job.id}/line-items/new`}>
                  <Button variant="outline">Add Manually</Button>
                </Link>
                <Link href={`/jobs/${job.id}/import`}>
                  <Button>Import CSV</Button>
                </Link>
              </div>
            )}
          </div>
        ) : isContractor ? (
          <div className="space-y-4">
            {lineItems.map((item) => {
              const b = budgetByItemId[item.id];
              const isMissing = item.wasMissingFromSow;
              return (
                <Card key={item.id} className={`shadow-sm ${isMissing ? "border-amber-200 bg-amber-50/20" : "border-slate-200"}`}>
                  <CardContent className="p-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <span className="font-bold text-slate-900 text-base">{item.trade}</span>
                          {isMissing && (
                            <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full font-semibold">
                              <AlertTriangle className="w-3 h-3" /> Missing from SOW
                            </span>
                          )}
                        </div>
                        <div className="text-sm text-slate-500 mt-0.5">{item.description}</div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-0.5">
                          Authorized
                        </div>
                        <div className="font-bold text-slate-900">
                          {b ? formatMoney(b.totalAuthorized) : formatMoney(item.totalBudgeted)}
                        </div>
                      </div>
                    </div>

                    {b && (
                      <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden text-sm mb-4">
                        <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50">
                          <span className="text-slate-500">Original budget</span>
                          <span className="font-medium text-slate-800">{formatMoney(Number(item.totalBudgeted))}</span>
                        </div>
                        <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50">
                          <span className="text-slate-500">Approved change orders</span>
                          <span className="font-medium text-slate-800">+{formatMoney(b.approvedChangeOrderTotal)}</span>
                        </div>
                        <div className="flex justify-between items-center px-4 py-2.5 bg-white">
                          <span className="font-semibold text-slate-700">Total authorized</span>
                          <span className="font-bold text-slate-900">{formatMoney(b.totalAuthorized)}</span>
                        </div>
                        <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50">
                          <span className="text-slate-500">Drawn to date</span>
                          <span className="font-medium text-slate-700">
                            {formatMoney(b.totalDrawn)}
                            <span className="text-slate-400 text-xs ml-1.5">({b.percentDrawn.toFixed(0)}%)</span>
                          </span>
                        </div>
                        <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50">
                          <span className="text-slate-500">Remaining</span>
                          <span className={`font-semibold ${b.remaining <= 0 ? "text-red-600" : "text-green-600"}`}>
                            {formatMoney(b.remaining)}
                          </span>
                        </div>
                      </div>
                    )}

                    <Link
                      href={`/change-orders/new?jobId=${job.id}&lineItemId=${item.id}&trade=${encodeURIComponent(item.trade)}`}
                    >
                      <Button variant="outline" size="sm" className="w-full border-primary/30 text-primary hover:bg-primary/5">
                        <FileDiff className="w-4 h-4 mr-1.5" />
                        Request Change Order
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              );
            })}

            <div className="pt-4 flex flex-col gap-3">
              <Link href={`/jobs/${job.id}/draw-request/new`}>
                <Button className="w-full h-12 text-base font-semibold shadow-md hover:shadow-lg transition-all">
                  <TrendingUp className="w-5 h-5 mr-2" />
                  Submit Draw Request
                </Button>
              </Link>
              <Link href="/missing-line-item-request/new">
                <Button variant="outline" className="w-full h-11 border-amber-200 text-amber-700 hover:bg-amber-50">
                  <AlertTriangle className="w-4 h-4 mr-2" />
                  Report a Missing Line Item
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            {bulkMode && (
              <div className="px-6 py-3 bg-primary/5 border-b border-primary/10 text-sm text-primary font-medium flex items-center gap-2">
                <CheckSquare className="w-4 h-4" />
                Click parent rows to select all their sub-items, or check individual items below.
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium uppercase tracking-wider">
                  <tr>
                    {bulkMode && <th className="pl-4 py-4 w-8" />}
                    <th className="px-6 py-4">Trade / Description</th>
                    <th className="px-6 py-4 hidden sm:table-cell">Details</th>
                    <th className="px-6 py-4 text-right">Budgeted</th>
                    <th className="px-6 py-4">Assignee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lineItems.map((item) => {
                    const hasChildren = item.children && item.children.length > 0;
                    if (hasChildren) {
                      return <ParentRow key={item.id} item={item} />;
                    }
                    return <LeafRow key={item.id} item={item} />;
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Floating bulk-assign bar */}
      <AnimatePresence>
        {bulkMode && selectedIds.size > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50"
          >
            <div className="flex items-center gap-3 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold">
                  {selectedIds.size}
                </div>
                <span className="text-sm font-medium">
                  {selectedIds.size} item{selectedIds.size !== 1 ? "s" : ""} selected
                </span>
              </div>
              <div className="w-px h-5 bg-slate-600" />
              <Button
                size="sm"
                className="bg-primary hover:bg-primary/90 text-white h-8 px-4"
                onClick={openBulkAssignDialog}
              >
                <Users className="w-3.5 h-3.5 mr-1.5" />
                Assign All
              </Button>
              <button
                className="text-slate-400 hover:text-white transition-colors"
                onClick={() => setSelectedIds(new Set())}
                title="Clear selection"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Assign Dialog */}
      <Dialog open={!!assignDialogItem} onOpenChange={(open) => !open && closeAssignDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isBulkAssign ? "Bulk Assign" : "Assign Line Item"}</DialogTitle>
            <DialogDescription>
              {isBulkAssign
                ? `Assign ${selectedIds.size} selected item${selectedIds.size !== 1 ? "s" : ""} to a contractor or set a placeholder.`
                : <>Assign <strong>{assignDialogItem?.trade}</strong> to a contractor or set a placeholder name.</>}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-6">
            <div className="flex p-1 bg-slate-100 rounded-lg">
              <button
                className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                  assignMode === "contractor" ? "bg-white shadow-sm text-slate-900" : "text-slate-500 hover:text-slate-700"
                }`}
                onClick={() => setAssignMode("contractor")}
              >
                Existing Contractor
              </button>
              <button
                className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                  assignMode === "placeholder" ? "bg-white shadow-sm text-slate-900" : "text-slate-500 hover:text-slate-700"
                }`}
                onClick={() => setAssignMode("placeholder")}
              >
                Placeholder Name
              </button>
            </div>

            {assignMode === "contractor" ? (
              <div className="space-y-3">
                <Label>Select Contractor</Label>
                <Select value={selectedContractor} onValueChange={setSelectedContractor}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select from list..." />
                  </SelectTrigger>
                  <SelectContent>
                    {contractors?.map((c) => (
                      <SelectItem key={c.id} value={c.id.toString()}>
                        {c.name} {c.companyName ? `(${c.companyName})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-3">
                <Label>Placeholder Name</Label>
                <Input
                  placeholder="e.g., TBD Plumber, John's Framing"
                  value={placeholderName}
                  onChange={(e) => setPlaceholderName(e.target.value)}
                />
                <p className="text-xs text-slate-500">
                  Use this when you haven't decided or invited the contractor yet.
                </p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeAssignDialog}>
              Cancel
            </Button>
            <Button
              onClick={handleAssignSubmit}
              disabled={
                assignPending ||
                (assignMode === "contractor" ? !selectedContractor : !placeholderName.trim())
              }
            >
              {assignPending ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Saving...</> : isBulkAssign ? `Assign ${selectedIds.size} Items` : "Save Assignment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
