import { useState, useEffect } from "react";
import { useLocation, Link } from "wouter";
import { useJobs } from "@/hooks/use-jobs";
import { useTrades } from "@/hooks/use-trades";
import { useSubmitContractorRequest } from "@/hooks/use-contractor-requests";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ArrowLeft, Loader2, Plus, Trash2, CheckCircle, AlertTriangle, Send, MapPin,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";

const formatMoney = (n: number | string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

interface DraftItem {
  trade: string;
  description: string;
  reason: string;
  amountRequested: string;
}

function ItemForm({
  trades,
  usedTrades,
  onAdd,
  onCancel,
}: {
  trades: string[];
  usedTrades: string[];
  onAdd: (item: DraftItem) => void;
  onCancel: () => void;
}) {
  const [trade, setTrade] = useState("");
  const [description, setDescription] = useState("");
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");

  const duplicateTrade = trade && usedTrades.includes(trade);
  const descLen = description.trim().length;
  const reasonLen = reason.trim().length;
  const parsedAmount = parseFloat(amount);
  const canAdd =
    !!trade &&
    !duplicateTrade &&
    descLen >= 20 &&
    reasonLen >= 10 &&
    !isNaN(parsedAmount) &&
    parsedAmount > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="border border-primary/30 bg-primary/5 rounded-xl p-4 space-y-4"
    >
      <h4 className="text-sm font-semibold text-slate-700">Add Item</h4>

      {/* Trade */}
      <div className="space-y-1.5">
        <Label className="text-sm font-semibold text-slate-700">
          Trade <span className="text-destructive">*</span>
        </Label>
        <Select value={trade} onValueChange={setTrade}>
          <SelectTrigger className={duplicateTrade ? "border-orange-400" : ""}>
            <SelectValue placeholder="Select a trade…" />
          </SelectTrigger>
          <SelectContent>
            {trades.map((t) => (
              <SelectItem key={t} value={t} disabled={usedTrades.includes(t)}>
                {t}
                {usedTrades.includes(t) ? " (already added)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {duplicateTrade && (
          <p className="text-xs text-orange-600 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            You already have a {trade} request in this submission. Add it to that item or submit separately.
          </p>
        )}
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-sm font-semibold text-slate-700">
            Description <span className="text-destructive">*</span>
          </Label>
          <span className={`text-xs ${descLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
            {descLen >= 20 ? (
              <span className="flex items-center gap-1"><CheckCircle className="w-3 h-3" /> min met</span>
            ) : (
              `${20 - descLen} more`
            )}
          </span>
        </div>
        <Textarea
          placeholder="Describe what additional work is needed and why this cost is occurring…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="min-h-[90px] resize-none"
        />
      </div>

      {/* Reason not in original budget */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-sm font-semibold text-slate-700">
            Why wasn't this in the original budget? <span className="text-destructive">*</span>
          </Label>
          <span className={`text-xs ${reasonLen >= 10 ? "text-green-600" : "text-slate-400"}`}>
            {reasonLen >= 10 ? (
              <span className="flex items-center gap-1"><CheckCircle className="w-3 h-3" /> min met</span>
            ) : (
              `${10 - reasonLen} more`
            )}
          </span>
        </div>
        <Textarea
          placeholder="e.g. Hidden damage discovered during demo, change in client scope, unforeseen site conditions…"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="min-h-[80px] resize-none"
        />
      </div>

      {/* Amount */}
      <div className="space-y-1.5">
        <Label className="text-sm font-semibold text-slate-700">
          Amount requested <span className="text-destructive">*</span>
        </Label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium text-sm select-none">$</span>
          <Input
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="pl-7"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <Button
          size="sm"
          onClick={() => onAdd({ trade, description: description.trim(), reason: reason.trim(), amountRequested: amount })}
          disabled={!canAdd}
          className="flex-1"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Add to Request
        </Button>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm text-slate-400 hover:text-slate-700 px-2 py-1 transition-colors"
        >
          Cancel
        </button>
      </div>
    </motion.div>
  );
}

export default function ChangeOrderForm() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const searchParams = new URLSearchParams(window.location.search);
  const returnTo = searchParams.get("returnTo") || "/change-orders";
  const jobIdFromUrl = searchParams.get("jobId") ? parseInt(searchParams.get("jobId")!) : null;

  const [selectedJobId, setSelectedJobId] = useState<number | null>(jobIdFromUrl);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [showItemForm, setShowItemForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { data: jobs } = useJobs();
  const { data: tradesData, isLoading: tradesLoading } = useTrades();
  const submitRequest = useSubmitContractorRequest();

  const assignedJobs = (jobs ?? []);
  const lockedJob = jobIdFromUrl !== null
    ? assignedJobs.find((j) => j.id === jobIdFromUrl) ?? null
    : null;

  useEffect(() => {
    if (!jobs || jobIdFromUrl === null) return;
    const isAssigned = jobs.some((j) => j.id === jobIdFromUrl);
    if (!isAssigned) {
      setSelectedJobId(null);
    }
  }, [jobs, jobIdFromUrl]);

  const activeTrades = (tradesData ?? []).map((t) => t.name);
  const usedTrades = items.map((i) => i.trade);

  const handleAddItem = (item: DraftItem) => {
    setItems((prev) => [...prev, item]);
    setShowItemForm(false);
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async () => {
    if (!selectedJobId || items.length === 0) return;
    setSubmitting(true);
    let successCount = 0;
    let failCount = 0;
    for (const item of items) {
      try {
        await submitRequest.mutateAsync({
          jobId: selectedJobId,
          trade: item.trade,
          description: item.description,
          amountRequested: parseFloat(item.amountRequested),
          contractorReason: item.reason,
          costType: "labor",
        });
        successCount++;
      } catch {
        failCount++;
      }
    }
    setSubmitting(false);
    if (failCount === 0) {
      toast({
        title: `${successCount} request${successCount > 1 ? "s" : ""} submitted`,
        description: "Your requests are now pending PM review.",
      });
      setLocation(returnTo);
    } else {
      toast({
        title: `${successCount} submitted, ${failCount} failed`,
        description: "Some requests could not be submitted. Please try again.",
        variant: "destructive",
      });
    }
  };

  const totalAmount = items.reduce((sum, i) => sum + parseFloat(i.amountRequested || "0"), 0);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-24">
      <Navbar />

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <Link href={returnTo}>
          <Button variant="ghost" size="sm" className="-ml-2 mb-6 text-slate-600 hover:text-slate-900">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back
          </Button>
        </Link>

        <div className="mb-8">
          <h1 className="text-2xl font-display font-bold text-slate-900">Request Change Order</h1>
          <p className="text-slate-500 mt-1">
            Add one or more items by trade. Each will be reviewed separately by the PM.
          </p>
        </div>

        <div className="space-y-5">
          {/* Job — locked read-only card (project context) or picker (direct navigation).
              Show card when jobIdFromUrl is set and jobs are still loading OR job is confirmed valid.
              Fall back to picker only when jobs have loaded and the jobId isn't in contractor's list. */}
          {jobIdFromUrl !== null && (lockedJob !== null || !jobs) ? (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-5 flex items-start gap-3">
                <MapPin className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Job</div>
                  {lockedJob ? (
                    <div className="font-semibold text-slate-900">{lockedJob.address}</div>
                  ) : (
                    <div className="h-4 w-48 bg-slate-200 rounded animate-pulse mt-0.5" />
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-5">
                <Label className="text-sm font-semibold text-slate-700 mb-2 block">
                  Job <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={selectedJobId?.toString() || ""}
                  onValueChange={(v) => {
                    setSelectedJobId(parseInt(v));
                    setItems([]);
                    setShowItemForm(false);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a job…" />
                  </SelectTrigger>
                  <SelectContent>
                    {assignedJobs.map((j: { id: number; address: string }) => (
                      <SelectItem key={j.id} value={j.id.toString()}>
                        {j.address}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>
          )}

          {/* Items list */}
          {selectedJobId && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-700">
                    Change Order Items
                    {items.length > 0 && (
                      <span className="ml-2 text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">
                        {items.length}
                      </span>
                    )}
                  </h3>
                </div>

                {/* Existing items */}
                <AnimatePresence>
                  {items.map((item, idx) => (
                    <motion.div
                      key={`${item.trade}-${idx}`}
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex items-start justify-between gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                            {item.trade}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">
                            {formatMoney(item.amountRequested)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 leading-snug line-clamp-2">
                          {item.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="flex-shrink-0 p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {/* Item form */}
                <AnimatePresence>
                  {showItemForm && (
                    <ItemForm
                      trades={activeTrades}
                      usedTrades={usedTrades}
                      onAdd={handleAddItem}
                      onCancel={() => setShowItemForm(false)}
                    />
                  )}
                </AnimatePresence>

                {/* Add another button */}
                {!showItemForm && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full border-dashed"
                    onClick={() => setShowItemForm(true)}
                    disabled={tradesLoading}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    {items.length === 0 ? "Add Item" : "Add Another Item"}
                  </Button>
                )}

                {items.length === 0 && !showItemForm && (
                  <p className="text-xs text-slate-400 text-center py-2">
                    Add at least one item to submit.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Summary + submit */}
          {selectedJobId && items.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="border-slate-200 shadow-sm">
                <CardContent className="p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                    Submission Summary
                  </div>
                  <div className="space-y-2 text-sm mb-5">
                    {items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between">
                        <span className="text-slate-600">{item.trade}</span>
                        <span className="font-semibold text-slate-900">{formatMoney(item.amountRequested)}</span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2 mt-2">
                      <span className="font-semibold text-slate-700">Total requested</span>
                      <span className="font-bold text-primary">{formatMoney(totalAmount)}</span>
                    </div>
                  </div>

                  <Button
                    className="w-full h-12 font-semibold"
                    onClick={handleSubmit}
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Submitting…
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 mr-2" />
                        Submit {items.length} Request{items.length > 1 ? "s" : ""}
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </div>
      </main>
    </div>
  );
}
