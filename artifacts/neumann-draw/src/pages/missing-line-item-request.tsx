import { useState } from "react";
import { useLocation, Link } from "wouter";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateMissingLineItemRequest } from "@/hooks/use-missing-line-item-requests";
import { useJobs } from "@/hooks/use-jobs";
import { ArrowLeft, Loader2, AlertTriangle, HelpCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const TRADES = [
  "Concrete", "Framing", "Roofing", "Electrical", "Plumbing", "HVAC",
  "Drywall", "Flooring", "Painting", "Cabinetry", "Tile", "Insulation",
  "Windows", "Doors", "Landscaping", "Cleanup", "Other",
];

export default function MissingLineItemRequest() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const create = useCreateMissingLineItemRequest();
  const { data: jobs } = useJobs();

  const [jobId, setJobId] = useState("");
  const [trade, setTrade] = useState("");
  const [description, setDescription] = useState("");
  const [quotedAmount, setQuotedAmount] = useState("");

  const eligibleJobs = (jobs || []).filter(
    (j) => j.status === "active" || j.status === "complete" || j.status === "under_contract"
  );

  const descLen = description.trim().length;
  const canSubmit =
    jobId &&
    trade &&
    descLen >= 20 &&
    parseFloat(quotedAmount) > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    create.mutate(
      {
        jobId: parseInt(jobId),
        trade,
        description: description.trim(),
        quotedAmount: parseFloat(quotedAmount),
      },
      {
        onSuccess: () => {
          toast({
            title: "Request submitted",
            description: "Your project manager has been notified and will review your request.",
          });
          setLocation("/change-orders");
        },
        onError: (err) => {
          toast({ title: "Submission failed", description: err.message, variant: "destructive" });
        },
      }
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <Link
          href="/change-orders"
          className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-primary mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back to Change Orders
        </Link>

        {/* Info banner */}
        <div className="mb-6 flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-800 mb-1">Reporting a missing line item</p>
            <p className="text-sm text-amber-700 leading-relaxed">
              Use this form to flag work that should have been included in the original scope of work (SOW)
              but wasn't. Your PM will review and add it to the job if approved.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <Card className="border-slate-200 shadow-lg shadow-slate-200/40">
            <CardHeader className="bg-slate-50/50 border-b">
              <CardTitle className="text-xl font-display">Missing Line Item Request</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">

              <div className="space-y-2">
                <Label htmlFor="job">Job <span className="text-destructive">*</span></Label>
                <Select value={jobId} onValueChange={setJobId} required>
                  <SelectTrigger id="job">
                    <SelectValue placeholder="Select a job…" />
                  </SelectTrigger>
                  <SelectContent>
                    {eligibleJobs.map((j) => (
                      <SelectItem key={j.id} value={j.id.toString()}>
                        {j.address}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="trade">Trade / Category <span className="text-destructive">*</span></Label>
                <Select value={trade} onValueChange={setTrade} required>
                  <SelectTrigger id="trade">
                    <SelectValue placeholder="Select a trade…" />
                  </SelectTrigger>
                  <SelectContent>
                    {TRADES.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="description">
                    Description <span className="text-destructive">*</span>
                  </Label>
                  <span className={`text-xs ${descLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
                    {descLen >= 20 ? "✓ Good" : `${20 - descLen} more chars needed`}
                  </span>
                </div>
                <Textarea
                  id="description"
                  placeholder="Describe the work that should have been in the original SOW, why it was missed, and how you discovered the gap…"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="min-h-[120px] resize-none"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Label htmlFor="amount">
                    Your Quoted Amount <span className="text-destructive">*</span>
                  </Label>
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <HelpCircle className="w-3 h-3" />
                    PM may adjust
                  </span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium">$</span>
                  <Input
                    id="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    value={quotedAmount}
                    onChange={(e) => setQuotedAmount(e.target.value)}
                    className="pl-7"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <Button
                  type="submit"
                  className="flex-1 h-12"
                  disabled={!canSubmit || create.isPending}
                >
                  {create.isPending ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Submitting…</>
                  ) : (
                    "Submit Request"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 px-6"
                  onClick={() => setLocation("/change-orders")}
                >
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </main>
    </div>
  );
}
