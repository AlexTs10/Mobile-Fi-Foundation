import { useState, useRef, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, CheckCircle, Upload, ChevronRight, ChevronLeft, HardHat } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  lookupVendor,
  usePublicJobs,
  usePublicParentLineItems,
  usePublicChildLineItems,
  useSubmitVendorPaymentRequest,
} from "@/hooks/use-vendor-payments";

type Step = "form" | "review" | "success";

const formatMoney = (n: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

export default function VendorPay() {
  const [step, setStep] = useState<Step>("form");

  // Vendor lookup
  const [email, setEmail] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [isReturning, setIsReturning] = useState<boolean | null>(null);

  // Vendor info
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");
  const [w9File, setW9File] = useState<File | null>(null);
  const [achRouting, setAchRouting] = useState("");
  const [achAccount, setAchAccount] = useState("");
  const [achAccountType, setAchAccountType] = useState<"checking" | "savings" | "">("");

  // Payment details
  const preselectedJobId = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const jid = params.get("job_id");
    return jid ? parseInt(jid) : null;
  }, []);
  const [jobId, setJobId] = useState<number | null>(preselectedJobId);
  const [description, setDescription] = useState("");
  const [amountRequested, setAmountRequested] = useState("");
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");

  const w9Ref = useRef<HTMLInputElement>(null);
  const invoiceRef = useRef<HTMLInputElement>(null);

  const { data: jobs, isLoading: jobsLoading } = usePublicJobs();
  const submit = useSubmitVendorPaymentRequest();

  const selectedJob = jobs?.find((j) => j.id === jobId);

  // Vendor lookup on email blur
  async function handleEmailBlur() {
    if (!email.trim() || !email.includes("@")) return;
    setLookingUp(true);
    setIsReturning(null);
    try {
      const result = await lookupVendor(email.trim());
      setIsReturning(result.is_returning);
      if (result.is_returning) {
        setName(result.name ?? "");
        setCompanyName(result.companyName ?? "");
      } else {
        setName("");
        setCompanyName("");
      }
    } catch {
      setIsReturning(false);
    } finally {
      setLookingUp(false);
    }
  }

  function validate(): boolean {
    const errs: Record<string, string> = {};

    if (!email.trim() || !email.includes("@")) errs.email = "Valid email is required";
    if (!name.trim()) errs.name = "Name is required";
    if (!phone.trim()) errs.phone = "Phone is required";

    if (isReturning === false) {
      if (!w9File) errs.w9 = "W9 document is required for new vendors";
      if (!achRouting.trim()) errs.achRouting = "ACH routing number is required";
      if (!achAccount.trim()) errs.achAccount = "ACH account number is required";
      if (!achAccountType) errs.achAccountType = "Account type is required";
    }

    if (!jobId) errs.jobId = "Please select a job";
    if (description.trim().length < 20)
      errs.description = `Description must be at least 20 characters (${description.trim().length}/20)`;
    const amt = parseFloat(amountRequested);
    if (!amountRequested || isNaN(amt) || amt <= 0) errs.amount = "Enter a valid amount";

    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function handleProceedToReview() {
    if (validate()) setStep("review");
  }

  async function handleSubmit() {
    setSubmitError("");
    const fd = new FormData();
    fd.append("email", email.trim().toLowerCase());
    fd.append("name", name.trim());
    fd.append("company_name", companyName.trim());
    fd.append("phone", phone.trim());
    fd.append("job_id", String(jobId));
    fd.append("description", description.trim());
    fd.append("amount_requested", amountRequested);

    if (isReturning === false) {
      fd.append("ach_routing", achRouting.trim());
      fd.append("ach_account", achAccount.trim());
      fd.append("ach_account_type", achAccountType);
      if (w9File) fd.append("w9", w9File);
    }
    if (invoiceFile) fd.append("invoice", invoiceFile);

    try {
      await submit.mutateAsync(fd);
      setStep("success");
    } catch (e: unknown) {
      setSubmitError(e instanceof Error ? e.message : "Submission failed. Please try again.");
    }
  }

  // ─── Success screen ───────────────────────────────────────────────────────
  if (step === "success") {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100 mb-6">
          <CheckCircle className="h-9 w-9 text-green-600" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-3">Request Submitted</h1>
        <p className="text-slate-600 max-w-sm text-lg leading-relaxed">
          Your payment request has been submitted. Neumann Homes will be in touch once it has been
          reviewed.
        </p>
      </div>
    );
  }

  // ─── Review screen ────────────────────────────────────────────────────────
  if (step === "review") {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="bg-white border-b px-4 py-4 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <HardHat className="h-5 w-5" />
          </div>
          <span className="text-xl font-bold text-slate-900">Neumann Homes</span>
        </header>

        <main className="max-w-lg mx-auto px-4 py-8">
          <h2 className="text-2xl font-bold text-slate-900 mb-6">Review your request</h2>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100">
            <ReviewRow label="Name" value={name} />
            {companyName && <ReviewRow label="Company" value={companyName} />}
            <ReviewRow label="Email" value={email} />
            <ReviewRow label="Phone" value={phone} />
            <ReviewRow label="Job" value={selectedJob?.address ?? String(jobId)} />
            <ReviewRow label="Amount" value={formatMoney(amountRequested)} />
            <ReviewRow label="Description" value={description} multiline />
            {invoiceFile && <ReviewRow label="Invoice" value={invoiceFile.name} />}
            {isReturning === false && (
              <>
                <ReviewRow label="W9" value={w9File?.name ?? ""} />
                <ReviewRow label="ACH Routing" value={achRouting} />
                <ReviewRow label="ACH Account" value={`••••${achAccount.slice(-4)}`} />
                <ReviewRow label="Account Type" value={achAccountType} />
              </>
            )}
          </div>

          {submitError && (
            <p className="mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              {submitError}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-3">
            <Button
              size="lg"
              className="w-full text-base"
              onClick={handleSubmit}
              disabled={submit.isPending}
            >
              {submit.isPending ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Submitting…</>
              ) : (
                "Confirm & Submit"
              )}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="w-full"
              onClick={() => setStep("form")}
              disabled={submit.isPending}
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Back to Edit
            </Button>
          </div>
        </main>
      </div>
    );
  }

  // ─── Main form ────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b px-4 py-4 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <HardHat className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xl font-bold text-slate-900">Neumann Homes</p>
          <p className="text-xs text-slate-500">Payment Request Portal</p>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-8 space-y-8">
        {/* Vendor info section */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Your Information</h2>
          <div className="space-y-4">
            {/* Email */}
            <div>
              <Label htmlFor="email" className="text-sm font-medium text-slate-700">
                Email address <span className="text-red-500">*</span>
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setIsReturning(null);
                }}
                onBlur={handleEmailBlur}
                placeholder="you@company.com"
                className="mt-1 h-12 text-base"
                autoComplete="email"
              />
              {lookingUp && (
                <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" /> Checking…
                </p>
              )}
              {isReturning === true && (
                <p className="mt-1 text-sm text-green-700 font-medium">
                  ✓ Welcome back, {name}! Your payment info is already on file.
                </p>
              )}
              {isReturning === false && (
                <p className="mt-1 text-xs text-slate-500">
                  New vendor — please complete all fields below.
                </p>
              )}
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
            </div>

            {/* Name */}
            <div>
              <Label htmlFor="name" className="text-sm font-medium text-slate-700">
                Full name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                readOnly={isReturning === true}
                placeholder="Jane Smith"
                className={`mt-1 h-12 text-base ${isReturning === true ? "bg-slate-50 text-slate-500" : ""}`}
              />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
            </div>

            {/* Company */}
            <div>
              <Label htmlFor="company" className="text-sm font-medium text-slate-700">
                Company name
              </Label>
              <Input
                id="company"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                readOnly={isReturning === true}
                placeholder="Acme Contracting LLC"
                className={`mt-1 h-12 text-base ${isReturning === true ? "bg-slate-50 text-slate-500" : ""}`}
              />
            </div>

            {/* Phone */}
            <div>
              <Label htmlFor="phone" className="text-sm font-medium text-slate-700">
                Phone <span className="text-red-500">*</span>
              </Label>
              <Input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(555) 000-0000"
                className="mt-1 h-12 text-base"
              />
              {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
            </div>

            {/* W9 and ACH — new vendors only */}
            <AnimatePresence>
              {isReturning === false && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="space-y-4 overflow-hidden"
                >
                  {/* W9 */}
                  <div>
                    <Label className="text-sm font-medium text-slate-700">
                      W9 Document <span className="text-red-500">*</span>
                    </Label>
                    <div
                      className="mt-1 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-200 rounded-xl p-6 cursor-pointer hover:border-primary/50 transition-colors"
                      onClick={() => w9Ref.current?.click()}
                    >
                      <Upload className="h-6 w-6 text-slate-400" />
                      {w9File ? (
                        <p className="text-sm font-medium text-green-700">{w9File.name}</p>
                      ) : (
                        <p className="text-sm text-slate-500">Upload W9 (PDF or image)</p>
                      )}
                    </div>
                    <input
                      ref={w9Ref}
                      type="file"
                      accept=".pdf,image/*"
                      className="hidden"
                      onChange={(e) => setW9File(e.target.files?.[0] ?? null)}
                    />
                    {errors.w9 && <p className="mt-1 text-xs text-red-600">{errors.w9}</p>}
                  </div>

                  {/* ACH */}
                  <div>
                    <Label htmlFor="achRouting" className="text-sm font-medium text-slate-700">
                      ACH Routing Number <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="achRouting"
                      value={achRouting}
                      onChange={(e) => setAchRouting(e.target.value)}
                      placeholder="021000021"
                      className="mt-1 h-12 text-base font-mono"
                    />
                    {errors.achRouting && (
                      <p className="mt-1 text-xs text-red-600">{errors.achRouting}</p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="achAccount" className="text-sm font-medium text-slate-700">
                      ACH Account Number <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="achAccount"
                      value={achAccount}
                      onChange={(e) => setAchAccount(e.target.value)}
                      placeholder="000123456789"
                      className="mt-1 h-12 text-base font-mono"
                    />
                    {errors.achAccount && (
                      <p className="mt-1 text-xs text-red-600">{errors.achAccount}</p>
                    )}
                  </div>

                  <div>
                    <Label className="text-sm font-medium text-slate-700">
                      Account Type <span className="text-red-500">*</span>
                    </Label>
                    <Select
                      value={achAccountType}
                      onValueChange={(v) => setAchAccountType(v as "checking" | "savings")}
                    >
                      <SelectTrigger className="mt-1 h-12 text-base">
                        <SelectValue placeholder="Select account type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="checking">Checking</SelectItem>
                        <SelectItem value="savings">Savings</SelectItem>
                      </SelectContent>
                    </Select>
                    {errors.achAccountType && (
                      <p className="mt-1 text-xs text-red-600">{errors.achAccountType}</p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Payment details */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Payment Details</h2>
          <div className="space-y-4">
            {/* Job */}
            <div>
              <Label className="text-sm font-medium text-slate-700">
                Job / Project <span className="text-red-500">*</span>
              </Label>
              <Select
                value={jobId ? String(jobId) : ""}
                onValueChange={(v) => setJobId(Number(v))}
              >
                <SelectTrigger className="mt-1 h-12 text-base">
                  <SelectValue placeholder={jobsLoading ? "Loading jobs…" : "Select a job"} />
                </SelectTrigger>
                <SelectContent>
                  {jobs?.map((j) => (
                    <SelectItem key={j.id} value={String(j.id)}>
                      {j.address}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.jobId && <p className="mt-1 text-xs text-red-600">{errors.jobId}</p>}
            </div>

            {/* Description */}
            <div>
              <div className="flex justify-between items-end mb-1">
                <Label htmlFor="desc" className="text-sm font-medium text-slate-700">
                  Description of work completed <span className="text-red-500">*</span>
                </Label>
                <span className={`text-xs ${description.trim().length >= 20 ? "text-green-600" : "text-slate-400"}`}>
                  {description.trim().length}/20 min
                </span>
              </div>
              <Textarea
                id="desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the work completed in detail…"
                className="min-h-[120px] text-base resize-none"
              />
              {errors.description && (
                <p className="mt-1 text-xs text-red-600">{errors.description}</p>
              )}
            </div>

            {/* Amount */}
            <div>
              <Label htmlFor="amount" className="text-sm font-medium text-slate-700">
                Amount requesting <span className="text-red-500">*</span>
              </Label>
              <div className="relative mt-1">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 font-medium">
                  $
                </span>
                <Input
                  id="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amountRequested}
                  onChange={(e) => setAmountRequested(e.target.value)}
                  placeholder="0.00"
                  className="h-12 text-base pl-8"
                />
              </div>
              {errors.amount && <p className="mt-1 text-xs text-red-600">{errors.amount}</p>}
            </div>

            {/* Invoice */}
            <div>
              <Label className="text-sm font-medium text-slate-700">Invoice (optional)</Label>
              <div
                className="mt-1 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-200 rounded-xl p-6 cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => invoiceRef.current?.click()}
              >
                <Upload className="h-6 w-6 text-slate-400" />
                {invoiceFile ? (
                  <p className="text-sm font-medium text-green-700">{invoiceFile.name}</p>
                ) : (
                  <p className="text-sm text-slate-500">Upload invoice (PDF or image)</p>
                )}
              </div>
              <input
                ref={invoiceRef}
                type="file"
                accept=".pdf,image/*"
                className="hidden"
                onChange={(e) => setInvoiceFile(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>
        </section>

        {/* Errors summary */}
        {Object.keys(errors).length > 0 && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            Please fix the errors above before continuing.
          </p>
        )}

        <Button size="lg" className="w-full text-base" onClick={handleProceedToReview}>
          Review & Submit
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </main>
    </div>
  );
}

function ReviewRow({
  label,
  value,
  multiline,
}: {
  label: string;
  value: string;
  multiline?: boolean;
}) {
  return (
    <div className="px-4 py-3 flex gap-4">
      <span className="text-sm text-slate-500 w-28 shrink-0 font-medium">{label}</span>
      <span className={`text-sm text-slate-900 flex-1 ${multiline ? "whitespace-pre-wrap" : ""}`}>
        {value}
      </span>
    </div>
  );
}
