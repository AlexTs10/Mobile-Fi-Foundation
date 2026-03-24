import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Send, ClipboardList, MapPin } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import { useContractorRequests, useSubmitContractorRequest } from "@/hooks/use-contractor-requests";
import { useDrawRequests } from "@/hooks/use-draw-requests";
import { useJobs, useJob } from "@/hooks/use-jobs";
import { useLineItemBudgets } from "@/hooks/use-draw-requests";

const formatMoney = (n: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
  approved: "bg-green-100 text-green-800 border-green-200",
  rejected: "bg-red-100 text-red-800 border-red-200",
  paid: "bg-blue-100 text-blue-800 border-blue-200",
};

type Tab = "my-requests" | "submit";
type FilterStatus = "all" | "pending" | "approved" | "rejected" | "paid";

const FILTER_TABS: { key: FilterStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "paid", label: "Paid" },
];

function LineItemsLoader({
  jobId,
  value,
  onChange,
}: {
  jobId: number;
  value: string;
  onChange: (v: string) => void;
}) {
  const { data: budgets, isLoading } = useLineItemBudgets(jobId);

  return (
    <Select value={value} onValueChange={onChange} disabled={isLoading || !budgets}>
      <SelectTrigger>
        <SelectValue placeholder={isLoading ? "Loading…" : "Select a line item (optional)"} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">Not listed / new item</SelectItem>
        {(budgets || []).map((b) => (
          <SelectItem key={b.lineItemId} value={b.lineItemId.toString()}>
            {b.trade} — {b.description.slice(0, 40)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SubmitRequestTab({
  initialJobId,
  initialLineItemId,
  onSuccess,
}: {
  initialJobId?: string;
  initialLineItemId?: string;
  onSuccess: () => void;
}) {
  const { toast } = useToast();
  const submit = useSubmitContractorRequest();
  const { data: jobs, isLoading: jobsLoading } = useJobs();

  const activeJobs = (jobs || []).filter((j: { status: string }) =>
    ["active", "under_renovation", "under_contract"].includes(j.status)
  );

  const [selectedJobId, setSelectedJobId] = useState(initialJobId || "");
  const [selectedLineItemId, setSelectedLineItemId] = useState(initialLineItemId || "");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");

  const descLen = description.trim().length;
  const amountNum = parseFloat(amount);
  const canSubmit =
    selectedJobId && descLen >= 20 && !isNaN(amountNum) && amountNum > 0 && !submit.isPending;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    try {
      await submit.mutateAsync({
        jobId: parseInt(selectedJobId),
        lineItemId: selectedLineItemId && selectedLineItemId !== "none"
          ? parseInt(selectedLineItemId)
          : null,
        description: description.trim(),
        amountRequested: amountNum,
      });
      toast({
        title: "Request submitted",
        description: "Judson will review and be in touch.",
      });
      onSuccess();
    } catch (err: unknown) {
      toast({
        title: "Submission failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-5"
    >
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-5 sm:p-6 space-y-5">
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">
              Job <span className="text-destructive">*</span>
            </Label>
            <Select
              value={selectedJobId}
              onValueChange={(v) => { setSelectedJobId(v); setSelectedLineItemId(""); }}
              disabled={jobsLoading}
            >
              <SelectTrigger>
                <SelectValue placeholder={jobsLoading ? "Loading…" : "Select a job…"} />
              </SelectTrigger>
              <SelectContent>
                {activeJobs.map((j: { id: number; address: string }) => (
                  <SelectItem key={j.id} value={j.id.toString()}>{j.address}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedJobId && (
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">
                Which line item does this relate to?
              </Label>
              <LineItemsLoader
                jobId={parseInt(selectedJobId)}
                value={selectedLineItemId}
                onChange={setSelectedLineItemId}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold text-slate-700">
                Description <span className="text-destructive">*</span>
              </Label>
              <span className={`text-xs ${descLen >= 20 ? "text-green-600" : "text-slate-400"}`}>
                {descLen >= 20 ? "✓ Good" : `${20 - descLen} more chars needed`}
              </span>
            </div>
            <Textarea
              placeholder="Describe what you need and why…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-[120px] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">
              Amount requested <span className="text-destructive">*</span>
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium text-sm select-none">$</span>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-7"
              />
            </div>
          </div>

          <Button
            className="w-full h-12 text-base font-semibold"
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {submit.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Submitting…</>
            ) : (
              <><Send className="w-4 h-4 mr-2" /> Submit Request</>
            )}
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function MyRequestsTab() {
  const { data: contractorRequests, isLoading: crLoading } = useContractorRequests();
  const { data: drawRequests, isLoading: drLoading } = useDrawRequests();
  const isLoading = crLoading || drLoading;
  const [filter, setFilter] = useState<FilterStatus>("pending");

  type UnifiedItem = {
    id: string;
    type: "draw" | "request";
    jobAddress: string;
    label: string;
    amount: string;
    status: string;
    date: string;
  };

  const unified: UnifiedItem[] = [
    ...((drawRequests || []).map((dr) => ({
      id: `draw-${dr.id}`,
      type: "draw" as const,
      jobAddress: dr.jobAddress,
      label: `Payment request — ${formatMoney(dr.totalAmount)}`,
      amount: dr.totalAmount,
      status: dr.status,
      date: dr.createdAt,
    }))),
    ...((contractorRequests || []).map((cr) => ({
      id: `cr-${cr.id}`,
      type: "request" as const,
      jobAddress: cr.jobAddress,
      label: cr.description.length > 60 ? cr.description.slice(0, 60) + "…" : cr.description,
      amount: cr.amountRequested,
      status: cr.status,
      date: cr.createdAt,
    }))),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const filtered = filter === "all" ? unified : unified.filter((item) => item.status === filter);
  const pendingCount = unified.filter((item) => item.status === "pending").length;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (unified.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <ClipboardList className="w-12 h-12 text-slate-200 mb-4" />
        <h3 className="text-lg font-semibold text-slate-700 mb-1">No requests yet</h3>
        <p className="text-slate-400 text-sm">Your submitted requests will appear here.</p>
      </div>
    );
  }

  return (
    <>
      {/* Filter tabs */}
      <div className="flex gap-1 mb-5 overflow-x-auto pb-1">
        {FILTER_TABS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
              filter === key
                ? "bg-primary text-primary-foreground"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {label}
            {key === "pending" && pendingCount > 0 && (
              <span className="ml-1.5 bg-yellow-500 text-white text-xs px-1.5 py-0.5 rounded-full">
                {pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <ClipboardList className="h-10 w-10 mx-auto mb-3 text-slate-300" />
          <p className="font-medium">
            {filter === "all" ? "No requests" : `No ${filter} requests`}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item, i) => (
        <motion.div
          key={item.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.04 }}
        >
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <Badge
                      variant="outline"
                      className={`${STATUS_COLORS[item.status] || ""} border capitalize text-xs font-medium`}
                    >
                      {item.status}
                    </Badge>
                    <span className="text-xs text-slate-400">{formatDate(item.date)}</span>
                    {item.type === "request" && (
                      <span className="text-xs text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded font-medium">
                        Request
                      </span>
                    )}
                    {item.type === "draw" && (
                      <span className="text-xs text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded font-medium">
                        Payment
                      </span>
                    )}
                  </div>
                  <div className="flex items-start gap-1.5 mb-0.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
                    <span className="text-xs text-slate-500 leading-snug">{item.jobAddress}</span>
                  </div>
                  <p className="text-sm text-slate-800 font-medium leading-snug">{item.label}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-base font-display font-bold text-slate-900">
                    {formatMoney(item.amount)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      ))}
        </div>
      )}
    </>
  );
}

export default function ContractorRequestsPage() {
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(window.location.search);
  const initialTab = params.get("tab") === "submit" ? "submit" : "my-requests";
  const initialJobId = params.get("jobId") || undefined;
  const initialLineItemId = params.get("lineItemId") || undefined;

  const [tab, setTab] = useState<Tab>(initialTab);

  const handleSuccess = () => {
    setLocation("/contractor-requests");
    setTab("my-requests");
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-16">
      <Navbar />

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-display font-bold text-slate-900">Requests</h1>
          <p className="text-slate-500 mt-1 text-sm">
            Submit requests or view the status of your submissions.
          </p>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-1 p-1 bg-slate-100 rounded-xl mb-6">
          {(["my-requests", "submit"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={[
                "flex-1 py-2 px-4 rounded-lg text-sm font-semibold transition-all",
                tab === t
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700",
              ].join(" ")}
            >
              {t === "my-requests" ? "My Requests" : "Submit Request"}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {tab === "my-requests" ? (
            <motion.div key="my" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <MyRequestsTab />
            </motion.div>
          ) : (
            <motion.div key="submit" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <SubmitRequestTab
                initialJobId={initialJobId}
                initialLineItemId={initialLineItemId}
                onSuccess={handleSuccess}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
