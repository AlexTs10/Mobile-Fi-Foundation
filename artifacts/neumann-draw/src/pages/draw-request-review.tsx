import { useState, useEffect } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { useCreateDrawRequest, type LineItemBudget } from "@/hooks/use-draw-requests";
import { useCreateMissingLineItemRequest } from "@/hooks/use-missing-line-item-requests";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Loader2, CheckCircle, MapPin, FileText, Calendar, ClipboardList } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

const DRAFT_KEY = "neumann_draw_draft";

interface PendingAdditionalPayment {
  description: string;
  amount: number;
}

interface Draft {
  jobId: number;
  jobAddress: string;
  workCompletedDescription: string;
  selections: Record<number, number>;
  budgets: LineItemBudget[];
  pendingAdditionalPayment?: PendingAdditionalPayment;
}

const formatMoney = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

export default function DrawRequestReview() {
  const [, params] = useRoute("/jobs/:id/draw-request/review");
  const jobId = parseInt(params?.id || "0");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createDrawRequest = useCreateDrawRequest();
  const createMissingLineItemRequest = useCreateMissingLineItemRequest();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState(false);

  const [dates, setDates] = useState<Record<number, { startDate: string; endDate: string }>>({});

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
          <Link href="/contractor-payment-request">
            <Button variant="outline">Back to Jobs</Button>
          </Link>
        </div>
      </div>
    );
  }

  const selectedItems = draft.budgets
    .filter((b) => (draft.selections[b.lineItemId] ?? 0) > 0)
    .map((b) => ({
      ...b,
      selectedDollar: draft.selections[b.lineItemId],
    }));

  const totalAmount = selectedItems.reduce((sum, li) => sum + li.selectedDollar, 0);
  const coOnlyMode = selectedItems.length === 0 && !!draft.pendingAdditionalPayment;

  const allDatesProvided = selectedItems.every(
    (li) => dates[li.lineItemId]?.startDate && dates[li.lineItemId]?.endDate
  );

  const isSubmitting = createDrawRequest.isPending || createMissingLineItemRequest.isPending;

  const handleSubmit = async () => {
    if (!allDatesProvided) {
      toast({
        title: "Dates required",
        description: "Please enter start and end dates for every line item.",
        variant: "destructive",
      });
      return;
    }
    try {
      const promises: Promise<unknown>[] = [];

      if (!coOnlyMode) {
        promises.push(
          createDrawRequest.mutateAsync({
            jobId: draft.jobId,
            workCompletedDescription: draft.workCompletedDescription,
            lineItems: selectedItems.map((li) => ({
              lineItemId: li.lineItemId,
              amountRequested: li.selectedDollar,
              contractorStartDate: dates[li.lineItemId]?.startDate,
              contractorEndDate: dates[li.lineItemId]?.endDate,
            })),
          })
        );
      }

      if (draft.pendingAdditionalPayment) {
        promises.push(
          createMissingLineItemRequest.mutateAsync({
            jobId: draft.jobId,
            trade: "Unspecified",
            description: draft.pendingAdditionalPayment.description,
            quotedAmount: draft.pendingAdditionalPayment.amount,
          })
        );
      }

      await Promise.all(promises);
      localStorage.removeItem(DRAFT_KEY);
      toast({ title: "Request submitted", description: "Your payment request is pending review." });
      setLocation("/draw-requests");
    } catch (err: unknown) {
      toast({
        title: "Submission failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  const setDate = (lineItemId: number, field: "startDate" | "endDate", value: string) => {
    setDates(prev => ({
      ...prev,
      [lineItemId]: { ...prev[lineItemId], [field]: value },
    }));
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
          <p className="text-slate-500 mt-1">Add work dates and confirm before submitting.</p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-5 flex items-start gap-3">
              <MapPin className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Job</div>
                <div className="font-semibold text-slate-900">{draft.jobAddress}</div>
              </div>
            </CardContent>
          </Card>

          {!coOnlyMode && draft.workCompletedDescription && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-5 flex items-start gap-3">
                <FileText className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Work Completed</div>
                  <p className="text-slate-700 text-sm leading-relaxed">{draft.workCompletedDescription}</p>
                </div>
              </CardContent>
            </Card>
          )}

          {!coOnlyMode && (
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="pb-2 px-5 pt-5">
                <CardTitle className="text-base font-display flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary" />
                  Line Items &amp; Work Dates
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">Enter the start and end dates for each line item's work period.</p>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-slate-100">
                  {selectedItems.map((li) => (
                    <div key={li.lineItemId} className="px-5 py-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-slate-900 text-sm">{li.trade}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{li.description}</div>
                        </div>
                        <div className="font-bold text-slate-900 text-sm ml-4 flex-shrink-0">
                          {formatMoney(li.selectedDollar)}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label className="text-xs text-slate-500 mb-1 block">Start Date <span className="text-red-500">*</span></Label>
                          <Input
                            type="date"
                            value={dates[li.lineItemId]?.startDate || ""}
                            onChange={(e) => setDate(li.lineItemId, "startDate", e.target.value)}
                            className="h-9 text-sm"
                            required
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500 mb-1 block">End Date <span className="text-red-500">*</span></Label>
                          <Input
                            type="date"
                            value={dates[li.lineItemId]?.endDate || ""}
                            onChange={(e) => setDate(li.lineItemId, "endDate", e.target.value)}
                            className="h-9 text-sm"
                            required
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {draft.pendingAdditionalPayment && (
            <Card className="border-2 border-amber-300 bg-amber-50 shadow-sm">
              <CardContent className="p-5 flex items-start gap-3">
                <ClipboardList className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-1">
                    Pending Additional Payment Request
                  </div>
                  <p className="text-sm text-amber-900 leading-relaxed">
                    {draft.pendingAdditionalPayment.description}
                  </p>
                  <p className="text-base font-bold text-amber-800 mt-2">
                    {formatMoney(draft.pendingAdditionalPayment.amount)}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {!coOnlyMode && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between shadow-sm">
              <div className="text-sm font-semibold text-slate-500">Total Amount</div>
              <div className="text-2xl font-display font-bold text-primary">{formatMoney(totalAmount)}</div>
            </div>
          )}

          {!coOnlyMode && !allDatesProvided && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-700 rounded-lg px-4 py-3 text-sm">
              <Calendar className="w-4 h-4 flex-shrink-0" />
              Please enter start and end dates for all line items to continue.
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <Link href={`/jobs/${jobId}/draw-request/new`} className="flex-1">
              <Button variant="outline" className="w-full" disabled={isSubmitting}>
                Back
              </Button>
            </Link>
            <Button
              className="flex-1 h-12"
              onClick={handleSubmit}
              disabled={isSubmitting || !allDatesProvided}
            >
              {isSubmitting ? (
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
