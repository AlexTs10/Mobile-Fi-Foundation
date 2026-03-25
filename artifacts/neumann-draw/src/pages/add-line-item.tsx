import { useState } from "react";
import { useLocation, useRoute, Link } from "wouter";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCreateLineItem } from "@/hooks/use-line-items";
import { useContractors } from "@/hooks/use-contractors";
import { useJob } from "@/hooks/use-jobs";
import { ArrowLeft, Loader2, Calculator, GitBranch, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function AddLineItem() {
  const [, params] = useRoute("/jobs/:id/line-items/new");
  const jobId = parseInt(params?.id || "0");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: job } = useJob(jobId);

  // Read optional parentLineItemId and parentTrade from query string
  const searchParams = new URLSearchParams(window.location.search);
  const parentLineItemId = searchParams.get("parentLineItemId")
    ? parseInt(searchParams.get("parentLineItemId")!)
    : null;
  const parentTrade = searchParams.get("parentTrade")
    ? decodeURIComponent(searchParams.get("parentTrade")!)
    : null;

  const isSubItem = parentLineItemId !== null;

  const createLineItem = useCreateLineItem();
  const { data: contractors } = useContractors();

  // Category-only form
  const [categoryName, setCategoryName] = useState("");

  // Sub-item form (all fields)
  const [trade, setTrade] = useState("");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("lot");
  const [pricePerUnit, setPricePerUnit] = useState("");
  const [postSowReason, setPostSowReason] = useState("");

  const [assignMode, setAssignMode] = useState<"contractor" | "placeholder">("placeholder");
  const [assignedToUserId, setAssignedToUserId] = useState<string>("");
  const [placeholderName, setPlaceholderName] = useState("TBD");

  const total = (parseFloat(quantity) || 0) * (parseFloat(pricePerUnit) || 0);

  // Detect post-SOW: adding a line item to an active or complete job
  const jobStatus = (job as { status?: string } | undefined)?.status;
  const isPostSow = jobStatus === "active" || jobStatus === "complete";
  const reasonLen = postSowReason.trim().length;
  const reasonValid = !isPostSow || reasonLen >= 20;

  const handleSubmitCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    createLineItem.mutate({
      id: jobId,
      data: {
        trade: categoryName.trim(),
        description: "",
        quantity: "1",
        unit: "lot",
        pricePerUnit: "0",
        assignedToUserId: null,
        placeholderName: null,
      } as Parameters<typeof createLineItem.mutate>[0]["data"]
    }, {
      onSuccess: () => {
        toast({ title: "Category Created" });
        setLocation(`/jobs/${jobId}`);
      },
      onError: (err) => {
        toast({ title: "Error", description: err.message, variant: "destructive" });
      }
    });
  };

  const handleSubmitSubItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trade || !description || !quantity || !pricePerUnit || !reasonValid) return;

    createLineItem.mutate({
      id: jobId,
      data: {
        trade,
        description,
        quantity: parseFloat(quantity),
        unit,
        pricePerUnit: parseFloat(pricePerUnit),
        assignedToUserId: assignMode === "contractor" && assignedToUserId ? parseInt(assignedToUserId) : null,
        placeholderName: assignMode === "placeholder" ? placeholderName : null,
        parentLineItemId,
        ...(isPostSow ? { postSowReason: postSowReason.trim() } : {}),
      } as Parameters<typeof createLineItem.mutate>[0]["data"]
    }, {
      onSuccess: () => {
        toast({ title: "Sub-item Added" });
        setLocation(`/jobs/${jobId}`);
      },
      onError: (err) => {
        toast({ title: "Error", description: err.message, variant: "destructive" });
      }
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <Link href={`/jobs/${jobId}`} className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-primary mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back to Job
        </Link>

        {/* Parent context banner */}
        {isSubItem && parentTrade && (
          <div className="mb-6 flex items-center gap-3 px-4 py-3 bg-primary/5 border border-primary/20 rounded-xl">
            <GitBranch className="w-5 h-5 text-primary flex-shrink-0" />
            <div>
              <div className="text-xs font-semibold text-primary uppercase tracking-wider mb-0.5">Adding sub-item under</div>
              <div className="font-bold text-slate-900">{parentTrade}</div>
            </div>
          </div>
        )}

        {/* Post-SOW warning banner — only for sub-items */}
        {isPostSow && isSubItem && (
          <div className="mb-6 flex items-start gap-3 px-4 py-4 bg-amber-50 border border-amber-300 rounded-xl">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-amber-900 mb-1">Post-SOW Addition</div>
              <p className="text-sm text-amber-800 leading-relaxed">
                This job is <span className="font-semibold capitalize">{jobStatus}</span>. Adding a line item now constitutes a
                post-SOW addition and will be flagged in the SOW Gap Report. A written reason is required.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={isSubItem ? handleSubmitSubItem : handleSubmitCategory}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

            {/* Form Fields */}
            <div className="lg:col-span-2 space-y-6">
              {!isSubItem ? (
                // CATEGORY FORM (Parent item)
                <Card className="border-slate-200 shadow-lg shadow-slate-200/40">
                  <CardHeader className="bg-slate-50/50 border-b">
                    <CardTitle className="text-xl font-display">Create Category</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-6 space-y-6">
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                      <p className="text-sm text-blue-800">
                        <strong>Categories are groups only.</strong> They don't have their own budget. Add <strong>sub-items</strong> under this category for the actual work items with costs.
                      </p>
                    </div>
                    <div className="space-y-3">
                      <Label htmlFor="categoryName">Category Name <span className="text-destructive">*</span></Label>
                      <Input
                        id="categoryName"
                        placeholder="e.g. Framing, Electrical, Plumbing, HVAC"
                        value={categoryName}
                        onChange={e => setCategoryName(e.target.value)}
                        required
                      />
                      <p className="text-xs text-slate-500">This will be a container for related work items.</p>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                // SUB-ITEM FORM (Child item with budget)
                <Card className="border-slate-200 shadow-lg shadow-slate-200/40">
                  <CardHeader className="bg-slate-50/50 border-b">
                    <CardTitle className="text-xl font-display">Sub-item Details</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-6 space-y-6">
                    <div className="space-y-3">
                      <Label htmlFor="trade">Line Item Title <span className="text-destructive">*</span></Label>
                      <Input
                        id="trade"
                        placeholder="e.g. Hardwood Flooring, Wall Framing, Electrical Panel"
                        value={trade}
                        onChange={e => setTrade(e.target.value)}
                        required
                      />
                    </div>

                    <div className="space-y-3">
                      <Label htmlFor="description">Description <span className="text-destructive">*</span></Label>
                      <Textarea
                        id="description"
                        placeholder="Detailed description of this work item…"
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        className="min-h-[80px] resize-none"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-3">
                        <Label htmlFor="quantity">Quantity <span className="text-destructive">*</span></Label>
                        <Input id="quantity" type="number" step="any" placeholder="1" value={quantity} onChange={e => setQuantity(e.target.value)} required />
                      </div>
                      <div className="space-y-3">
                        <Label htmlFor="unit">Unit <span className="text-destructive">*</span></Label>
                        <Input id="unit" placeholder="lot, sqft, hr" value={unit} onChange={e => setUnit(e.target.value)} required />
                      </div>
                      <div className="space-y-3">
                        <Label htmlFor="price">Price Per Unit <span className="text-destructive">*</span></Label>
                        <Input id="price" type="number" step="any" placeholder="0.00" value={pricePerUnit} onChange={e => setPricePerUnit(e.target.value)} required />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Post-SOW Reason Card — Only for sub-items */}
              {isPostSow && isSubItem && (
                <Card className="border-amber-200 bg-amber-50/30 shadow-lg shadow-slate-200/40">
                  <CardHeader className="bg-amber-50/50 border-b border-amber-100">
                    <CardTitle className="text-xl font-display flex items-center gap-2 text-amber-900">
                      <AlertTriangle className="w-5 h-5 text-amber-600" />
                      Post-SOW Reason Required
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-6">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="postSowReason">
                          Reason for adding to active job <span className="text-destructive">*</span>
                        </Label>
                        <span className={`text-xs ${reasonLen >= 20 ? "text-green-600" : "text-amber-600"}`}>
                          {reasonLen >= 20 ? "✓ Minimum met" : `${20 - reasonLen} more chars needed`}
                        </span>
                      </div>
                      <Textarea
                        id="postSowReason"
                        placeholder="Explain why this line item wasn't in the original scope of work, and why it's being added now…"
                        value={postSowReason}
                        onChange={(e) => setPostSowReason(e.target.value)}
                        className="min-h-[100px] resize-none border-amber-200 focus:border-amber-400"
                      />
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Assignment Card — Only for sub-items */}
              {isSubItem && (
                <Card className="border-slate-200 shadow-lg shadow-slate-200/40">
                  <CardHeader className="bg-slate-50/50 border-b">
                    <CardTitle className="text-xl font-display">Assignment</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-6 space-y-6">
                    <div className="flex p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${assignMode === 'placeholder' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}
                        onClick={() => setAssignMode('placeholder')}
                      >
                        Placeholder
                      </button>
                      <button
                        type="button"
                        className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${assignMode === 'contractor' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}
                        onClick={() => setAssignMode('contractor')}
                      >
                        Existing Contractor
                      </button>
                    </div>

                    {assignMode === "contractor" ? (
                      <div className="space-y-3">
                        <Label>Select Contractor</Label>
                        <Select value={assignedToUserId} onValueChange={setAssignedToUserId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select from list..." />
                          </SelectTrigger>
                          <SelectContent>
                            {contractors?.map(c => (
                              <SelectItem key={c.id} value={c.id.toString()}>{c.name} {c.companyName ? `(${c.companyName})` : ''}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <Label>Placeholder Name</Label>
                        <Input
                          placeholder="e.g., TBD Plumber"
                          value={placeholderName}
                          onChange={e => setPlaceholderName(e.target.value)}
                        />
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Sidebar */}
            <div className="space-y-6">
              {isSubItem ? (
                // Budget preview for sub-items
                <Card className="border-primary/20 bg-primary/5 shadow-xl shadow-primary/5 sticky top-24">
                  <CardHeader>
                    <CardTitle className="text-lg font-display flex items-center gap-2">
                      <Calculator className="w-5 h-5 text-primary" /> Budget Preview
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex justify-between text-sm text-slate-600 mb-2">
                      <span>Quantity</span>
                      <span className="font-medium text-slate-900">{quantity || 0}</span>
                    </div>
                    <div className="flex justify-between text-sm text-slate-600 mb-4 pb-4 border-b border-slate-200">
                      <span>Price</span>
                      <span className="font-medium text-slate-900">${pricePerUnit || '0.00'}</span>
                    </div>
                    <div className="flex justify-between items-end">
                      <span className="text-base font-semibold text-slate-900">Total</span>
                      <span className="text-3xl font-display font-bold text-primary">
                        ${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>

                    <div className="mt-8 space-y-3">
                      <Button
                        type="submit"
                        className="w-full h-12 text-base shadow-lg"
                        disabled={createLineItem.isPending}
                      >
                        {createLineItem.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : "Save Sub-item"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full h-12 bg-white"
                        onClick={() => setLocation(`/jobs/${jobId}`)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                // Simple confirmation for categories
                <Card className="border-slate-200 shadow-lg sticky top-24">
                  <CardHeader>
                    <CardTitle className="text-lg font-display">Create Category</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <p className="text-xs text-blue-700 font-medium">
                        After creating this category, you can add sub-items to it with specific costs and details.
                      </p>
                    </div>
                    <div className="space-y-3">
                      <Button
                        type="submit"
                        className="w-full h-12 text-base shadow-lg"
                        disabled={createLineItem.isPending}
                      >
                        {createLineItem.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : "Create Category"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full h-12 bg-white"
                        onClick={() => setLocation(`/jobs/${jobId}`)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
