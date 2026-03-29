import { useState, useEffect, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { LanguageToggle } from "@/components/ui/language-toggle";
import { useLanguage } from "@/hooks/use-language";
import {
  useCheckPortalEmail,
  usePortalRegister,
  usePortalLogin,
  useSubmitContractorPaymentRequest,
  type PortalRegisterPayload,
} from "@/hooks/use-vendor-payments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HardHat,
  Loader2,
  CheckCircle,
  ArrowRight,
  UploadCloud,
  LayoutDashboard,
  ChevronRight,
  Eye,
  EyeOff,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type PortalStep = "email" | "login" | "register" | "payment" | "success";

function formatMoney(val: string | number) {
  const n = typeof val === "string" ? parseFloat(val) : val;
  return isNaN(n) ? "$0.00" : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function ContractorPortal() {
  const { user, setSession, isLoading: authLoading } = useAuth();
  const [, navigate] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const preselectedJobId = params.get("job_id") ?? null;
  const { language, setLanguage } = useLanguage();

  const [step, setStep] = useState<PortalStep>("email");
  const [email, setEmail] = useState("");
  const [emailChecked, setEmailChecked] = useState(false);
  const [emailExists, setEmailExists] = useState(false);
  const [error, setError] = useState("");

  // Login
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register
  const [regName, setRegName] = useState("");
  const [regCompany, setRegCompany] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regPasswordConfirm, setRegPasswordConfirm] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegPasswordConfirm, setShowRegPasswordConfirm] = useState(false);
  const [regPasswordError, setRegPasswordError] = useState("");
  const [regAchRouting, setRegAchRouting] = useState("");
  const [regAchAccount, setRegAchAccount] = useState("");
  const [regAchType, setRegAchType] = useState<"checking" | "savings">("checking");
  // W9 info fields
  const [regLegalName, setRegLegalName] = useState("");
  const [regTaxIdType, setRegTaxIdType] = useState<"ssn" | "ein">("ssn");
  const [regTaxId, setRegTaxId] = useState("");
  const [showTaxId, setShowTaxId] = useState(false);
  const [regW9Addr1, setRegW9Addr1] = useState("");
  const [regW9Addr2, setRegW9Addr2] = useState("");
  const [regW9City, setRegW9City] = useState("");
  const [regW9State, setRegW9State] = useState("");
  const [regW9Zip, setRegW9Zip] = useState("");

  // Payment form
  const [payJobId, setPayJobId] = useState<string>(preselectedJobId ?? "");
  const [payDescription, setPayDescription] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payWorkStartDate, setPayWorkStartDate] = useState("");
  const [payWorkEndDate, setPayWorkEndDate] = useState(new Date().toISOString().split("T")[0]);
  const [payInvoice, setPayInvoice] = useState<File | null>(null);
  const [payReviewing, setPayReviewing] = useState(false);
  const invoiceInputRef = useRef<HTMLInputElement>(null);

  const checkEmail = useCheckPortalEmail();
  const registerPortal = usePortalRegister();
  const loginPortal = usePortalLogin();
  const submitRequest = useSubmitContractorPaymentRequest();

  // If already authenticated as contractor, jump to payment form
  useEffect(() => {
    if (!authLoading && user && user.role === "contractor") {
      setStep("payment");
    }
  }, [authLoading, user]);

  // If authenticated as non-contractor, redirect away
  useEffect(() => {
    if (!authLoading && user && user.role !== "contractor") {
      navigate("/jobs");
    }
  }, [authLoading, user, navigate]);

  async function handleEmailContinue() {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || emailChecked) return;
    setError("");
    try {
      const result = await checkEmail.mutateAsync(trimmed);
      setEmailExists(result.exists);
      setEmailChecked(true);
      setStep(result.exists ? "login" : "register");
    } catch {
      setError("Could not check email. Please try again.");
    }
  }

  function handleEmailChange(v: string) {
    setEmail(v);
    setEmailChecked(false);
    if (step === "login" || step === "register") setStep("email");
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !loginPassword) {
      setError("Email and password are required");
      return;
    }
    try {
      const result = await loginPortal.mutateAsync({ email: email.trim().toLowerCase(), password: loginPassword });
      if (result.user.role !== "contractor") {
        setError("This portal is for contractors only. Please use the main login.");
        return;
      }
      setSession(result.token, result.user);
      setStep("payment");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Login failed");
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setRegPasswordError("");
    if (!regName.trim() || !regPhone.trim() || !regPassword) {
      setError("Name, phone, and password are required");
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setRegPasswordError("Passwords do not match");
      return;
    }
    if (!regAchRouting.trim() || !regAchAccount.trim()) {
      setError("ACH routing and account number are required");
      return;
    }
    if (!regLegalName.trim() || !regTaxId.trim() || !regW9Addr1.trim() || !regW9City.trim() || !regW9State.trim() || !regW9Zip.trim()) {
      setError("All W9 fields are required");
      return;
    }
    const payload: PortalRegisterPayload = {
      name: regName.trim(),
      companyName: regCompany.trim(),
      email: email.trim().toLowerCase(),
      phone: regPhone.trim(),
      password: regPassword,
      achRouting: regAchRouting.trim(),
      achAccount: regAchAccount.trim(),
      achAccountType: regAchType,
      legalName: regLegalName.trim(),
      taxIdType: regTaxIdType,
      taxId: regTaxId.trim(),
      w9AddressLine1: regW9Addr1.trim(),
      w9AddressLine2: regW9Addr2.trim(),
      w9City: regW9City.trim(),
      w9State: regW9State.trim(),
      w9Zip: regW9Zip.trim(),
    };
    try {
      const result = await registerPortal.mutateAsync(payload);
      setSession(result.token, result.user);
      setStep("payment");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Registration failed");
    }
  }

  async function handleSubmitPayment() {
    setError("");
    if (!payJobId.trim()) { setError("Please enter a job address"); return; }
    if (payDescription.trim().length < 20) { setError("Description must be at least 20 characters"); return; }
    const amount = parseFloat(payAmount);
    if (isNaN(amount) || amount <= 0) { setError("Please enter a valid amount"); return; }
    if (!payWorkStartDate) { setError("Please enter the work start date"); return; }
    if (!payWorkEndDate) { setError("Please enter the work end date"); return; }
    try {
      const formData = new FormData();
      formData.append("job_address", payJobId.trim());
      formData.append("description", payDescription.trim());
      formData.append("amount_requested", amount.toFixed(2));
      formData.append("work_start_date", payWorkStartDate);
      formData.append("work_end_date", payWorkEndDate);
      if (payInvoice) formData.append("invoice", payInvoice);
      await submitRequest.mutateAsync(formData);
      setStep("success");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Submission failed");
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-start py-10 px-4 relative">
      {/* Language toggle — top right */}
      <div className="absolute top-4 right-4 z-20">
        <LanguageToggle language={language} onChange={setLanguage} />
      </div>

      <div className="w-full max-w-md">
        {/* Branding */}
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mb-4 shadow-lg">
            <HardHat className="w-8 h-8 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-display font-bold text-slate-900">Neumann Homes</h1>
          <p className="mt-1 text-slate-500 text-sm">Contractor Portal</p>
        </div>

        {/* ── Step: Email Entry ─────────────────────────────────────────── */}
        {(step === "email" || step === "login" || step === "register") && (
          <Card className="shadow-xl border-slate-200">
            <CardContent className="pt-6 space-y-5">
              {/* Email field (always visible in these steps) */}
              <div className="space-y-1.5">
                <Label htmlFor="portal-email">Email address</Label>
                <Input
                  id="portal-email"
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleEmailContinue(); } }}
                  autoFocus
                />
              </div>

              {/* Continue button — only shown before lookup resolves */}
              {step === "email" && (
                <Button
                  type="button"
                  className="w-full"
                  disabled={!email.trim() || checkEmail.isPending}
                  onClick={handleEmailContinue}
                >
                  {checkEmail.isPending ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Checking…</>
                  ) : (
                    "Continue"
                  )}
                </Button>
              )}

              {/* ── Login form ──────────────────────────────────────── */}
              {step === "login" && (
                <form onSubmit={handleLogin} className="space-y-4">
                  <p className="text-sm text-slate-600 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                    Welcome back! We found an account with this email.
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="login-password">Password</Label>
                    <div className="relative">
                      <Input
                        id="login-password"
                        type={showLoginPassword ? "text" : "password"}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="••••••••"
                        className="pr-10"
                        autoFocus
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        onClick={() => setShowLoginPassword((s) => !s)}
                      >
                        {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
                  <Button type="submit" className="w-full" disabled={loginPortal.isPending}>
                    {loginPortal.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Signing in…</> : <>Sign In <ChevronRight className="h-4 w-4 ml-1" /></>}
                  </Button>
                </form>
              )}

              {/* ── Registration form ───────────────────────────────── */}
              {step === "register" && (
                <form onSubmit={handleRegister} className="space-y-4">
                  <p className="text-sm text-slate-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    No account found. Fill in the form below to create your account.
                  </p>

                  <div className="space-y-1.5">
                    <Label htmlFor="reg-name">Full name <span className="text-red-500">*</span></Label>
                    <Input id="reg-name" value={regName} onChange={(e) => setRegName(e.target.value)} placeholder="Jane Smith" autoFocus />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-company">Company name</Label>
                    <Input id="reg-company" value={regCompany} onChange={(e) => setRegCompany(e.target.value)} placeholder="Smith Electrical LLC" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-phone">Phone <span className="text-red-500">*</span></Label>
                    <Input id="reg-phone" type="tel" value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="(555) 000-0000" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-password">Password <span className="text-red-500">*</span></Label>
                      <div className="relative">
                        <Input
                          id="reg-password"
                          type={showRegPassword ? "text" : "password"}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="••••••••"
                          className="pr-10"
                          autoComplete="new-password"
                        />
                        <button type="button" tabIndex={-1} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" onClick={() => setShowRegPassword((s) => !s)}>
                          {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-password-confirm">Confirm Password <span className="text-red-500">*</span></Label>
                      <div className="relative">
                        <Input
                          id="reg-password-confirm"
                          type={showRegPasswordConfirm ? "text" : "password"}
                          value={regPasswordConfirm}
                          onChange={(e) => { setRegPasswordConfirm(e.target.value); setRegPasswordError(""); }}
                          onBlur={() => { if (regPasswordConfirm && regPassword !== regPasswordConfirm) setRegPasswordError("Passwords do not match"); }}
                          placeholder="••••••••"
                          className="pr-10"
                          autoComplete="new-password"
                        />
                        <button type="button" tabIndex={-1} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" onClick={() => setShowRegPasswordConfirm((s) => !s)}>
                          {showRegPasswordConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {regPasswordError && <p className="text-xs text-red-600">{regPasswordError}</p>}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50">
                    <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">W9 Tax Information</p>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-legal-name">Legal name <span className="text-red-500">*</span></Label>
                      <Input
                        id="reg-legal-name"
                        value={regLegalName}
                        onChange={(e) => setRegLegalName(e.target.value)}
                        placeholder="Name as it appears on tax returns"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Tax ID type <span className="text-red-500">*</span></Label>
                      <RadioGroup value={regTaxIdType} onValueChange={(v) => setRegTaxIdType(v as "ssn" | "ein")} className="flex gap-4 mt-1">
                        <div className="flex items-center gap-2">
                          <RadioGroupItem value="ssn" id="taxid-ssn" />
                          <Label htmlFor="taxid-ssn" className="font-normal">SSN</Label>
                        </div>
                        <div className="flex items-center gap-2">
                          <RadioGroupItem value="ein" id="taxid-ein" />
                          <Label htmlFor="taxid-ein" className="font-normal">EIN</Label>
                        </div>
                      </RadioGroup>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-tax-id">
                        {regTaxIdType === "ssn" ? "Social Security Number" : "Employer Identification Number"} <span className="text-red-500">*</span>
                      </Label>
                      <div className="relative">
                        <Input
                          id="reg-tax-id"
                          type={showTaxId ? "text" : "password"}
                          value={regTaxId}
                          onChange={(e) => setRegTaxId(e.target.value)}
                          placeholder={regTaxIdType === "ssn" ? "XXX-XX-XXXX" : "XX-XXXXXXX"}
                          className="pr-10"
                          autoComplete="off"
                        />
                        <button
                          type="button"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          onClick={() => setShowTaxId((s) => !s)}
                          tabIndex={-1}
                        >
                          {showTaxId ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-w9-addr1">Address line 1 <span className="text-red-500">*</span></Label>
                      <Input
                        id="reg-w9-addr1"
                        value={regW9Addr1}
                        onChange={(e) => setRegW9Addr1(e.target.value)}
                        placeholder="123 Main St"
                        autoComplete="street-address"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-w9-addr2">Address line 2</Label>
                      <Input
                        id="reg-w9-addr2"
                        value={regW9Addr2}
                        onChange={(e) => setRegW9Addr2(e.target.value)}
                        placeholder="Apt, suite, unit (optional)"
                        autoComplete="address-line2"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-w9-city">City <span className="text-red-500">*</span></Label>
                        <Input id="reg-w9-city" value={regW9City} onChange={(e) => setRegW9City(e.target.value)} placeholder="Raleigh" autoComplete="address-level2" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-w9-state">State <span className="text-red-500">*</span></Label>
                        <Input id="reg-w9-state" value={regW9State} onChange={(e) => setRegW9State(e.target.value)} placeholder="NC" maxLength={2} autoComplete="address-level1" />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-w9-zip">ZIP code <span className="text-red-500">*</span></Label>
                      <Input id="reg-w9-zip" value={regW9Zip} onChange={(e) => setRegW9Zip(e.target.value)} placeholder="27601" autoComplete="postal-code" />
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50">
                    <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">ACH Banking Info</p>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-routing">Routing number <span className="text-red-500">*</span></Label>
                      <Input id="reg-routing" value={regAchRouting} onChange={(e) => setRegAchRouting(e.target.value)} placeholder="021000021" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-account">Account number <span className="text-red-500">*</span></Label>
                      <Input id="reg-account" value={regAchAccount} onChange={(e) => setRegAchAccount(e.target.value)} placeholder="1234567890" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Account type <span className="text-red-500">*</span></Label>
                      <RadioGroup value={regAchType} onValueChange={(v) => setRegAchType(v as "checking" | "savings")} className="flex gap-4 mt-1">
                        <div className="flex items-center gap-2">
                          <RadioGroupItem value="checking" id="checking" />
                          <Label htmlFor="checking" className="font-normal">Checking</Label>
                        </div>
                        <div className="flex items-center gap-2">
                          <RadioGroupItem value="savings" id="savings" />
                          <Label htmlFor="savings" className="font-normal">Savings</Label>
                        </div>
                      </RadioGroup>
                    </div>
                  </div>

                  {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
                  <Button type="submit" className="w-full" disabled={registerPortal.isPending}>
                    {registerPortal.isPending
                      ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Creating account…</>
                      : <>Create Account and Continue <ArrowRight className="h-4 w-4 ml-1" /></>}
                  </Button>
                </form>
              )}

              {/* Error before step shows */}
              {step === "email" && error && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
              )}

              <p className="text-center text-xs text-slate-400">
                Already have an account?{" "}
                <a href={`${BASE}/`} className="text-primary hover:underline">Sign in to the app</a>
              </p>
            </CardContent>
          </Card>
        )}

        {/* ── Step: Payment Form ──────────────────────────────────────────── */}
        {step === "payment" && (
          <Card className="shadow-xl border-slate-200">
            <CardContent className="pt-6 space-y-5">
              {!payReviewing ? (
                <>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Submit a Payment Request</h2>
                    <p className="text-sm text-slate-500 mt-0.5">Fill in the details for the work you've completed.</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pay-job-address">Please enter job address <span className="text-red-500">*</span></Label>
                    <Input
                      id="pay-job-address"
                      value={payJobId}
                      onChange={(e) => setPayJobId(e.target.value)}
                      placeholder="Enter the job address"
                      autoComplete="street-address"
                      className="h-11"
                    />
                    <p className="text-xs text-slate-400">
                      Enter the address of the job site.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pay-desc">
                      Description of work completed <span className="text-red-500">*</span>
                    </Label>
                    <Textarea
                      id="pay-desc"
                      value={payDescription}
                      onChange={(e) => setPayDescription(e.target.value)}
                      placeholder="Describe the work you completed in detail…"
                      className="resize-none min-h-[100px]"
                    />
                    <p className={`text-xs ${payDescription.length < 20 ? "text-slate-400" : "text-green-600"}`}>
                      {payDescription.length} / 20 characters minimum
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pay-amount">Amount requesting ($) <span className="text-red-500">*</span></Label>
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

                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Work Dates</p>
                      <p className="text-xs text-slate-400 mb-3">These dates help us track project timelines.</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="pay-work-start">When did you start this work? <span className="text-red-500">*</span></Label>
                        <Input
                          id="pay-work-start"
                          type="date"
                          value={payWorkStartDate}
                          onChange={(e) => setPayWorkStartDate(e.target.value)}
                          className="h-11"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pay-work-end">When did you complete this work? <span className="text-red-500">*</span></Label>
                        <Input
                          id="pay-work-end"
                          type="date"
                          value={payWorkEndDate}
                          onChange={(e) => setPayWorkEndDate(e.target.value)}
                          className="h-11"
                        />
                      </div>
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

                  {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

                  <Button
                    className="w-full"
                    onClick={() => {
                      setError("");
                      if (!payJobId.trim()) { setError("Please enter a job address"); return; }
                      if (payDescription.trim().length < 20) { setError("Description must be at least 20 characters"); return; }
                      const a = parseFloat(payAmount);
                      if (isNaN(a) || a <= 0) { setError("Please enter a valid amount"); return; }
                      if (!payWorkStartDate) { setError("Please enter the work start date"); return; }
                      if (!payWorkEndDate) { setError("Please enter the work end date"); return; }
                      setPayReviewing(true);
                    }}
                  >
                    Review Request <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </>
              ) : (
                /* Review summary */
                <>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Review Your Request</h2>
                    <p className="text-sm text-slate-500 mt-0.5">Confirm the details before submitting.</p>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-4 space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Job Address</p>
                      <p className="text-sm text-slate-900 mt-0.5">{payJobId}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Amount</p>
                      <p className="text-sm font-semibold text-slate-900 mt-0.5">{formatMoney(parseFloat(payAmount))}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Work Start</p>
                        <p className="text-sm text-slate-900 mt-0.5">{payWorkStartDate}</p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Work End</p>
                        <p className="text-sm text-slate-900 mt-0.5">{payWorkEndDate}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Work Description</p>
                      <p className="text-sm text-slate-800 whitespace-pre-wrap mt-0.5">{payDescription}</p>
                    </div>
                    {payInvoice && (
                      <div>
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Invoice</p>
                        <p className="text-sm text-slate-700 mt-0.5">{payInvoice.name}</p>
                      </div>
                    )}
                  </div>

                  {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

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
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── Step: Success ──────────────────────────────────────────────── */}
        {step === "success" && (
          <Card className="shadow-xl border-slate-200">
            <CardContent className="pt-8 pb-8 text-center space-y-5">
              <div className="flex justify-center">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                  <CheckCircle className="w-8 h-8 text-green-600" />
                </div>
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">Request Submitted</h2>
                <p className="text-slate-500 text-sm mt-2 max-w-xs mx-auto">
                  Your payment request has been submitted. You will hear back from Neumann Homes once it has been reviewed.
                </p>
              </div>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => navigate("/dashboard")}
              >
                <LayoutDashboard className="h-4 w-4 mr-2" />
                Go to your dashboard
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
