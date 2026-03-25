import { useState } from "react";
import { useLocation, useRoute, Link } from "wouter";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useUpdateLineItem } from "@/hooks/use-line-items";
import { useContractors } from "@/hooks/use-contractors";
import { useJob } from "@/hooks/use-jobs";
import { ArrowLeft, Loader2, Calculator } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

export default function EditLineItem() {
  const [, params] = useRoute("/jobs/:jobId/line-items/:lineItemId/edit");
  const jobId = parseInt(params?.jobId || "0");
  const lineItemId = parseInt(params?.lineItemId || "0");
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const { data: job } = useJob(jobId);
  const { data: contractors } = useContractors();
  const updateLineItem = useUpdateLineItem();

  // Find the line item in the job
  const findLineItem = (items: any[]): any | null => {
    for (const item of items) {
      if (item.id === lineItemId) return item;
      if (item.children?.length > 0) {
        const found = findLineItem(item.children);
        if (found) return found;
      }
    }
    return null;
  };

  const lineItem = job?.lineItems ? findLineItem(job.lineItems) : null;

  const [trade, setTrade] = useState(lineItem?.trade || "");
  const [description, setDescription] = useState(lineItem?.description || "");
  const [quantity, setQuantity] = useState(lineItem?.quantity || "");
  const [unit, setUnit] = useState(lineItem?.unit || "lot");
  const [pricePerUnit, setPricePerUnit] = useState(lineItem?.pricePerUnit || "");
  const [assignMode, setAssignMode] = useState<"contractor" | "placeholder">(
    lineItem?.assignedToUserId ? "contractor" : "placeholder"
  );
  const [assignedToUserId, setAssignedToUserId] = useState(lineItem?.assignedToUserId?.toString() || "");
  const [placeholderName, setPlaceholderName] = useState(lineItem?.placeholderName || "");

  const total = (parseFloat(quantity) || 0) * (parseFloat(pricePerUnit) || 0);
  const isParent = lineItem?.children && lineItem.children.length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trade || !description || !quantity || !pricePerUnit) return;

    updateLineItem.mutate({
      id: lineItemId.toString(),
      data: {
        trade,
        description,
        quantity: parseFloat(quantity),
        unit,
        pricePerUnit: parseFloat(pricePerUnit),
        assignedToUserId: assignMode === "contractor" && assignedToUserId ? parseInt(assignedToUserId) : null,
        placeholderName: assignMode === "placeholder" ? placeholderName : undefined,
      } as Parameters<typeof updateLineItem.mutate>[0]["data"]
    }, {
      onSuccess: () => {
        toast({ title: "Line Item Updated" });
        setLocation(`/jobs/${jobId}`);
      },
      onError: (err) => {
        toast({ title: "Error", description: err.message, variant: "destructive" });
      }
    });
  };

  if (!lineItem) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <Link href={`/jobs/${jobId}`} className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-primary mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back to Job
        </Link>

        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              <Card className="border-slate-200 shadow-lg shadow-slate-200/40">
                <CardHeader className="bg-slate-50/50 border-b">
                  <CardTitle className="text-xl font-display">Edit Line Item</CardTitle>
                </CardHeader>
                <CardContent className="pt-6 space-y-6">
                  <div className="space-y-3">
                    <Label htmlFor="trade">Trade / Item Type <span className="text-destructive">*</span></Label>
                    <Input
                      id="trade"
                      placeholder="e.g. Hardwood Flooring, Wall Framing"
                      value={trade}
                      onChange={e => setTrade(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-3">
                    <Label htmlFor="description">Scope Description <span className="text-destructive">*</span></Label>
                    <Input id="description" placeholder="Brief description of work" value={description} onChange={e => setDescription(e.target.value)} required />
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

              {!isParent && (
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

            <div className="space-y-6">
              <Card className="border-primary/20 bg-primary/5 shadow-xl shadow-primary/5 sticky top-24">
                <CardHeader>
                  <CardTitle className="text-lg font-display flex items-center gap-2">
                    <Calculator className="w-5 h-5 text-primary" /> Updated Budget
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
                  <div className="flex justify-between items-end mb-6">
                    <span className="text-base font-semibold text-slate-900">Total</span>
                    <span className="text-3xl font-display font-bold text-primary">
                      ${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <Button
                      type="submit"
                      className="w-full h-12 text-base shadow-lg"
                      disabled={updateLineItem.isPending}
                    >
                      {updateLineItem.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : "Save Changes"}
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
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
