import { useState, useEffect } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { useCreateDrawRequest, type LineItemBudget } from "@/hooks/use-draw-requests";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Loader2, CheckCircle, MapPin, FileText } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

const DRAFT_KEY = "neumann_draw_draft";

interface Draft {
  jobId: number;
  jobAddress: string;
  workCompletedDescription: string;
  selections: Record<number, number>;
  budgets: LineItemBudget[];
}

const formatMoney = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

export default function DrawRequestReview() {
  const [, params] = useRoute("/jobs/:id/draw-request/review");
  const jobId = parseInt(params?.id || "0");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createDrawRequest = useCreateDrawRequest();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) { setDraftError(true); return; }
      const parsed: Draft = JSON.parse(raw);
      if (parsed.jobId !== jobId) { setDraftError(true); return; }
      setDraft(parsed);
    } catch {
      setDraftError(true);
    }
  }, [jobId]);

  if (draftError || !draft) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
          <p className="text-slate-600">No payment request draft found.</p>
          <Link href={`/jobs/${jobId}`}>
            <Button variant="outline">Back to Job</Button>
          </Link>
        </div>
      </div>
    );
  }

  const selectedItems = draft.budgets
    .filter((b) => (draft.selections[b.lineItemId] ?? 0) > 0)
    .map((b) => {
      const pct = draft.selections[b.lineItemId];
      const dollar = b.totalAuthorized * (pct / 100);
      return { ...b, selectedPct: pct, selectedDollar: dollar };
    });

  const totalAmount = selectedItems.reduce((sum, li) => sum + li.selectedDollar, 0);

  const handleSubmit = async () => {
    try {
      await createDrawRequest.mutateAsync({
        jobId: draft.jobId,
        workCompletedDescription: draft.workCompletedDescription,
        lineItems: selectedItems.map((li) => ({
          lineItemId: li.lineItemId,
          percentRequested: li.selectedPct,
        })),
      });
      localStorage.removeItem(DRAFT_KEY);
      toast({ title: "Draw request submitted", description: "Your request is pending review." });
      setLocation("/draw-requests");
    } catch (err: unknown) {
      toast({
        title: "Submission failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-20">
      <Navbar />

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <Link href={`/jobs/${jobId}/draw-request/new`}>
          <Button variant="ghost" size="sm" className="-ml-2 mb-6 text-slate-600 hover:text-slate-900">
            <ArrowLeft className="w-4 h-4 mr-2" /> Go Back
          </Button>
        </Link>

        <div className="mb-8">
          <h1 className="text-2xl font-display font-bold text-slate-900">Review Request</h1>
          <p className="text-slate-500 mt-1">Confirm everything looks correct before submitting.</p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
        >
          {/* Job info */}
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-5 flex items-start gap-3">
              <MapPin className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Job</div>
                <div className="font-semibold text-slate-900">{draft.jobAddress}</div>
              </div>
            </CardContent>
          </Card>

          {/* Work description */}
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-5 flex items-start gap-3">
              <FileText className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Work Completed</div>
                <p className="text-slate-700 text-sm leading-relaxed">{draft.workCompletedDescription}</p>
              </div>
            </CardContent>
          </Card>

          {/* Line items */}
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="pb-3 px-5 pt-5">
              <CardTitle className="text-base font-display">Line Items</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-slate-100">
                {selectedItems.map((li) => (
                  <div key={li.lineItemId} className="flex items-center justify-between px-5 py-3.5">
                    <div>
                      <div className="font-semibold text-slate-900 text-sm">{li.trade}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{li.description}</div>
                    </div>
                    <div className="text-right ml-4 flex-shrink-0">
                      <Badge variant="outline" className="text-xs font-bold text-primary border-primary/20 bg-primary/5 mb-1">
                        {li.selectedPct}%
                      </Badge>
                      <div className="font-bold text-slate-900 text-sm">{formatMoney(li.selectedDollar)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Total */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between shadow-sm">
            <div className="text-sm font-semibold text-slate-500">Total Amount</div>
            <div className="text-2xl font-display font-bold text-primary">{formatMoney(totalAmount)}</div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <Link href={`/jobs/${jobId}/draw-request/new`} className="flex-1">
              <Button variant="outline" className="w-full" disabled={createDrawRequest.isPending}>
                Go Back
              </Button>
            </Link>
            <Button
              className="flex-1 h-12"
              onClick={handleSubmit}
              disabled={createDrawRequest.isPending}
            >
              {createDrawRequest.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Submitting…
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Submit Request
                </>
              )}
            </Button>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
