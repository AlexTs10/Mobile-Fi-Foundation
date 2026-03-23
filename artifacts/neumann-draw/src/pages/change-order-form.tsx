import { useState, useEffect } from "react";
import { useLocation, Link } from "wouter";
import { useJobs } from "@/hooks/use-jobs";
import { useLineItemBudgets, type LineItemBudget } from "@/hooks/use-draw-requests";
import { useCreateChangeOrder } from "@/hooks/use-change-orders";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Loader2, AlertCircle, CheckCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

const CO_RETURN_FLAG = "neumann_co_submitted";

const formatMoney = (n: number | string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

function BudgetRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`flex items-center justify-between py-2 text-sm ${highlight ? "font-semibold" : ""}`}>
      <span className="text-slate-500">{label}</span>
      <span className={highlight ? "text-primary" : "text-slate-800"}>{value}</span>
    </div>
  );
}

export default function ChangeOrderForm() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();

  const params = new URLSearchParams(window.location.search);
  const preJobId = params.get("jobId") ? parseInt(params.get("jobId")!) : null;
  const preLineItemId = params.get("lineItemId") ? parseInt(params.get("lineItemId")!) : null;
  const preTrade = params.get("trade") || "";
  const returnTo = params.get("returnTo") || "/change-orders";
  const isPrePopulated = !!preJobId && !!preLineItemId;

  const [selectedJobId, setSelectedJobId] = useState<number | null>(preJobId);
  const [selectedLineItemId, setSelectedLineItemId] = useState<number | null>(preLineItemId);
  const [trade, setTrade] = useState(preTrade);
  const [amountRequested, setAmountRequested] = useState("");
  const [description, setDescription] = useState("");

  const { data: jobs } = useJobs();
  const { data: budgets, isLoading: budgetsLoading } = useLineItemBudgets(selectedJobId || 0);

  const selectedBudget = budgets?.find((b) => b.lineItemId === selectedLineItemId) ?? null;

  const createChangeOrder = useCreateChangeOrder();

  useEffect(() => {
    if (!isPrePopulated && selectedLineItemId && budgets) {
      const budget = budgets.find((b) => b.lineItemId === selectedLineItemId);
      if (budget && !trade) setTrade(budget.trade);
    }
  }, [selectedLineItemId, budgets, isPrePopulated, trade]);

  const descLen = description.trim().length;
  const amount = parseFloat(amountRequested);
  const isAmountValid = !isNaN(amount) && amount > 0;
  const isDescValid = descLen >= 20;

  const canSubmit =
    !!selectedJobId && !!selectedLineItemId && !!trade && isAmountValid && isDescValid;

  const handleLineItemSelect = (id: string) => {
    const numId = parseInt(id);
    setSelectedLineItemId(numId);
    if (budgets) {
      const budget = budgets.find((b) => b.lineItemId === numId);
      if (budget) setTrade(budget.trade);
    }
  };

  const handleSubmit = async () => {
    if (!selectedJobId || !selectedLineItemId || !canSubmit) return;

    try {
      await createChangeOrder.mutateAsync({
        jobId: selectedJobId,
        lineItemId: selectedLineItemId,
        trade,
        amountRequested: amount,
        description: description.trim(),
      });

      if (returnTo !== "/change-orders") {
        sessionStorage.setItem(CO_RETURN_FLAG, "1");
        setLocation(returnTo);
      } else {
        toast({ title: "Change order submitted", description: "It will appear in your change orders list." });
        setLocation("/change-orders");
      }
    } catch (err: unknown) {
      toast({
        title: "Submission failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  const selectedJob = jobs?.find((j: { id: number }) => j.id === selectedJobId);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-24">
      <Navbar />

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <Link href={returnTo !== "/change-orders" ? returnTo : "/change-orders"}>
          <Button variant="ghost" size="sm" className="-ml-2 mb-6 text-slate-600 hover:text-slate-900">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back
          </Button>
        </Link>

        <div className="mb-8">
          <h1 className="text-2xl font-display font-bold text-slate-900">Request Change Order</h1>
          <p className="text-slate-500 mt-1">
            {isPrePopulated ? `For: ${preTrade} — Job #${preJobId}` : "Submit a change order for additional scope or cost."}
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
        >
          {/* Job + Line Item Selection (standalone mode) */}
          {!isPrePopulated && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-5 space-y-4">
                <div>
                  <Label className="text-sm font-semibold text-slate-700 mb-2 block">Job</Label>
                  <Select
                    value={selectedJobId?.toString() || ""}
                    onValueChange={(v) => {
                      setSelectedJobId(parseInt(v));
                      setSelectedLineItemId(null);
                      setTrade("");
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a job…" />
                    </SelectTrigger>
                    <SelectContent>
                      {jobs?.map((j: { id: number; address: string }) => (
                        <SelectItem key={j.id} value={j.id.toString()}>
                          {j.address}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {selectedJobId && (
                  <div>
                    <Label className="text-sm font-semibold text-slate-700 mb-2 block">Line Item</Label>
                    {budgetsLoading ? (
                      <div className="flex items-center gap-2 text-slate-400 text-sm py-2">
                        <Loader2 className="w-4 h-4 animate-spin" /> Loading line items…
                      </div>
                    ) : (budgets?.length ?? 0) === 0 ? (
                      <div className="flex items-center gap-2 text-slate-400 text-sm py-2">
                        <AlertCircle className="w-4 h-4" /> No line items assigned to you for this job.
                      </div>
                    ) : (
                      <Select
                        value={selectedLineItemId?.toString() || ""}
                        onValueChange={handleLineItemSelect}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select a line item…" />
                        </SelectTrigger>
                        <SelectContent>
                          {budgets?.map((b) => (
                            <SelectItem key={b.lineItemId} value={b.lineItemId.toString()}>
                              {b.trade} — {formatMoney(b.totalAuthorized)} authorized
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Pre-populated context */}
          {isPrePopulated && selectedBudget && (
            <Card className="border-slate-200 shadow-sm bg-slate-50">
              <CardContent className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Line Item Budget
                </div>
                <div className="divide-y divide-slate-200">
                  <BudgetRow label="Original budget" value={formatMoney(selectedBudget.totalBudgeted)} />
                  <BudgetRow label="Approved change orders" value={`+${formatMoney(selectedBudget.approvedChangeOrderTotal)}`} />
                  <BudgetRow label="Total authorized" value={formatMoney(selectedBudget.totalAuthorized)} highlight />
                  <BudgetRow label="Drawn to date" value={`${formatMoney(selectedBudget.totalDrawn)} (${selectedBudget.percentDrawn.toFixed(0)}%)`} />
                  <BudgetRow label="Remaining" value={formatMoney(selectedBudget.remaining)} />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Standalone selected item context */}
          {!isPrePopulated && selectedBudget && (
            <Card className="border-primary/10 shadow-sm bg-primary/5">
              <CardContent className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Current Budget — {selectedBudget.trade}
                </div>
                <div className="divide-y divide-slate-200">
                  <BudgetRow label="Original budget" value={formatMoney(selectedBudget.totalBudgeted)} />
                  <BudgetRow label="Approved change orders" value={`+${formatMoney(selectedBudget.approvedChangeOrderTotal)}`} />
                  <BudgetRow label="Total authorized" value={formatMoney(selectedBudget.totalAuthorized)} highlight />
                  <BudgetRow label="Remaining" value={formatMoney(selectedBudget.remaining)} />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Form fields (shown once a line item is selected) */}
          {((isPrePopulated) || (!isPrePopulated && selectedLineItemId)) && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-5 space-y-5">
                {/* Trade (read-only when pre-populated) */}
                <div>
                  <Label className="text-sm font-semibold text-slate-700 mb-2 block">Trade</Label>
                  {isPrePopulated ? (
                    <div className="px-3 py-2 bg-slate-100 rounded-md text-slate-700 text-sm border border-slate-200">
                      {trade}
                    </div>
                  ) : (
                    <Input
                      value={trade}
                      onChange={(e) => setTrade(e.target.value)}
                      placeholder="e.g., Framing, Electrical"
                    />
                  )}
                </div>

                {/* Amount */}
                <div>
                  <Label className="text-sm font-semibold text-slate-700 mb-2 block">
                    Additional amount requested
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium">$</span>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={amountRequested}
                      onChange={(e) => setAmountRequested(e.target.value)}
                      className="pl-7"
                    />
                  </div>
                  {selectedBudget && isAmountValid && (
                    <p className="text-xs text-slate-500 mt-1.5 flex items-center gap-1">
                      <CheckCircle className="w-3 h-3 text-green-500" />
                      New total authorized if approved:{" "}
                      <strong>{formatMoney(selectedBudget.totalAuthorized + amount)}</strong>
                    </p>
                  )}
                </div>

                {/* Description */}
                <div>
                  <Label className="text-sm font-semibold text-slate-700 mb-2 block">
                    Description of work <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    placeholder="Describe why this change order is needed and what additional work it covers…"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="min-h-[120px] resize-none"
                  />
                  <div className="flex justify-between mt-1.5">
                    <p className={`text-xs ${descLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
                      {descLen >= 20 ? (
                        <span className="flex items-center gap-1"><CheckCircle className="w-3 h-3" /> Minimum met</span>
                      ) : (
                        `${20 - descLen} more characters needed`
                      )}
                    </p>
                    <span className="text-xs text-slate-400">{descLen} chars</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Review summary + submit */}
          {canSubmit && selectedBudget && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Request Summary
                </div>
                <div className="space-y-2 text-sm text-slate-700 mb-5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Job</span>
                    <span className="font-medium text-right max-w-[60%]">
                      {isPrePopulated ? `Job #${preJobId}` : (selectedJob as { address?: string } | undefined)?.address}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Trade</span>
                    <span className="font-medium">{trade}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount requested</span>
                    <span className="font-bold text-primary">{formatMoney(amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Current authorized</span>
                    <span>{formatMoney(selectedBudget.totalAuthorized)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-2 mt-2">
                    <span className="text-slate-500 font-medium">New total if approved</span>
                    <span className="font-bold text-green-700">{formatMoney(selectedBudget.totalAuthorized + amount)}</span>
                  </div>
                </div>

                <Button
                  className="w-full h-12 font-semibold"
                  onClick={handleSubmit}
                  disabled={createChangeOrder.isPending}
                >
                  {createChangeOrder.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Submitting…
                    </>
                  ) : (
                    "Submit Change Order"
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

          {!isPrePopulated && !selectedLineItemId && selectedJobId && !budgetsLoading && (budgets?.length ?? 0) === 0 && (
            <div className="text-center py-10 text-slate-400 text-sm">
              No line items are assigned to you for this job.
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
}
