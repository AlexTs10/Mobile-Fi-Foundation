import { useState, useRef } from "react";
import { useLocation } from "wouter";
import { useSubmitContractorPaymentRequest } from "@/hooks/use-vendor-payments";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, CheckCircle, UploadCloud, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const formatMoney = (val: string | number) => {
  const n = typeof val === "string" ? parseFloat(val) : val;
  return isNaN(n) ? "$0.00" : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export default function ContractorPaymentRequestForm() {
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const [payJobId, setPayJobId] = useState("");
  const [payDescription, setPayDescription] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payWorkStartDate, setPayWorkStartDate] = useState("");
  const [payWorkEndDate, setPayWorkEndDate] = useState(new Date().toISOString().split("T")[0]);
  const [payInvoice, setPayInvoice] = useState<File | null>(null);
  const [payReviewing, setPayReviewing] = useState(false);
  const [error, setError] = useState("");
  const invoiceInputRef = useRef<HTMLInputElement>(null);

  const submitRequest = useSubmitContractorPaymentRequest();

  const payDescLen = payDescription.trim().length;
  const payAmountNum = parseFloat(payAmount);
  const payAmountValid = !isNaN(payAmountNum) && payAmountNum > 0;

  const canReview = payJobId.trim() && payDescLen >= 20 && payAmountValid && payWorkStartDate && payWorkEndDate;

  const handleReview = () => {
    if (!canReview) return;
    setPayReviewing(true);
    setError("");
  };

  const handleSubmitPayment = async () => {
    setError("");
    if (!payJobId.trim()) {
      setError("Please enter a job address");
      return;
    }
    if (payDescription.trim().length < 20) {
      setError("Description must be at least 20 characters");
      return;
    }
    const amount = parseFloat(payAmount);
    if (isNaN(amount) || amount <= 0) {
      setError("Please enter a valid amount");
      return;
    }
    try {
      const formData = new FormData();
      formData.append("job_address", payJobId.trim());
      formData.append("description", payDescription.trim());
      formData.append("amount_requested", amount.toFixed(2));
      formData.append("work_start_date", payWorkStartDate);
      formData.append("work_end_date", payWorkEndDate);
      if (payInvoice) formData.append("invoice", payInvoice);
      await submitRequest.mutateAsync(formData);
      navigate("/dashboard");
      toast({ title: "Request Submitted", description: "Your payment request has been submitted successfully." });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Submission failed");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <Button variant="ghost" size="sm" className="-ml-2 mb-6 text-slate-600 hover:text-slate-900" onClick={() => navigate("/contractor-payment-request")}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Back
        </Button>

        <div className="mb-8">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Submit Payment Request</h1>
          <p className="mt-2 text-slate-600">Fill in the details for the work you've completed.</p>
        </div>

        {!payReviewing ? (
          <Card>
            <CardContent className="pt-6 space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="pay-job-address">Job Address <span className="text-red-500">*</span></Label>
                <Input
                  id="pay-job-address"
                  value={payJobId}
                  onChange={(e) => setPayJobId(e.target.value)}
                  placeholder="Enter the job address"
                  autoComplete="street-address"
                  className="h-11"
                />
                <p className="text-xs text-slate-400">Enter the address of the job site.</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pay-desc">
                  Description of Work <span className="text-red-500">*</span>
                </Label>
                <Textarea
                  id="pay-desc"
                  value={payDescription}
                  onChange={(e) => setPayDescription(e.target.value)}
                  placeholder="Describe the work you completed in detail…"
                  className="resize-none min-h-[100px]"
                />
                <p className={`text-xs ${payDescLen < 20 ? "text-slate-400" : "text-green-600"}`}>
                  {payDescLen} / 20 characters minimum
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pay-amount">Amount Requesting ($) <span className="text-red-500">*</span></Label>
                <Input
                  id="pay-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="pay-start-date">Work Start Date <span className="text-red-500">*</span></Label>
                  <Input
                    id="pay-start-date"
                    type="date"
                    value={payWorkStartDate}
                    onChange={(e) => setPayWorkStartDate(e.target.value)}
                    max={payWorkEndDate || undefined}
                    className="h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pay-end-date">Work End Date <span className="text-red-500">*</span></Label>
                  <Input
                    id="pay-end-date"
                    type="date"
                    value={payWorkEndDate}
                    onChange={(e) => setPayWorkEndDate(e.target.value)}
                    min={payWorkStartDate || undefined}
                    className="h-11"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Invoice (optional)</Label>
                <div
                  className="border-2 border-dashed border-slate-200 rounded-xl p-4 flex flex-col items-center gap-2 cursor-pointer hover:border-primary/50 hover:bg-slate-50 transition-colors"
                  onClick={() => invoiceInputRef.current?.click()}
                >
                  <UploadCloud className="h-5 w-5 text-slate-400" />
                  {payInvoice ? (
                    <p className="text-sm font-medium text-green-700">{payInvoice.name}</p>
                  ) : (
                    <p className="text-sm text-slate-500">Upload invoice PDF or image</p>
                  )}
                </div>
                <input
                  ref={invoiceInputRef}
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => setPayInvoice(e.target.files?.[0] ?? null)}
                />
              </div>

              {error && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {error}
                </div>
              )}

              <Button
                onClick={handleReview}
                disabled={!canReview}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white"
              >
                Review Request
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="pt-6 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Review Your Request</h2>
                <p className="text-sm text-slate-500 mt-0.5">Please review the information before submitting.</p>
              </div>

              <div className="bg-slate-50 rounded-lg p-4 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Job Address</span>
                  <span className="font-medium text-slate-800">{payJobId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Description</span>
                  <span className="font-medium text-slate-800 text-right max-w-[60%]">{payDescription}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Amount</span>
                  <span className="font-bold text-primary">{formatMoney(payAmountNum)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Work Start Date</span>
                  <span className="font-medium text-slate-800">{payWorkStartDate}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Work End Date</span>
                  <span className="font-medium text-slate-800">{payWorkEndDate}</span>
                </div>
                {payInvoice && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Invoice</span>
                    <span className="font-medium text-green-700">{payInvoice.name}</span>
                  </div>
                )}
              </div>

              {error && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {error}
                </div>
              )}

              <div className="flex gap-3">
                <Button variant="outline" onClick={() => { setPayReviewing(false); setError(""); }} className="flex-1">
                  ← Edit
                </Button>
                <Button
                  className="flex-1 bg-green-600 hover:bg-green-700"
                  onClick={handleSubmitPayment}
                  disabled={submitRequest.isPending}
                >
                  {submitRequest.isPending
                    ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Submitting…</>
                    : <><CheckCircle className="h-4 w-4 mr-2" />Submit Request</>}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
