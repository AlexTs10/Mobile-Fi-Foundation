import { useState } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { HardHat, ArrowRight, Eye, EyeOff, CheckCircle2, Copy, ExternalLink } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LanguageToggle } from "@/components/ui/language-toggle";
import { useLanguage } from "@/hooks/use-language";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function PasswordInput({
  id,
  placeholder,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  placeholder?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  autoComplete?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        placeholder={placeholder ?? "••••••••"}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        className="pr-10"
      />
      <button
        type="button"
        tabIndex={-1}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        onClick={() => setShow((s) => !s)}
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

function ForgotPasswordPanel({ onBack }: { onBack: () => void }) {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${BASE}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }
      setResetUrl(data.resetUrl ?? null);
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const copyLink = () => {
    if (resetUrl) {
      navigator.clipboard.writeText(resetUrl);
      toast({ title: "Copied", description: "Reset link copied to clipboard." });
    }
  };

  return (
    <Card className="border-border/50 shadow-2xl shadow-black/5 bg-background/80 backdrop-blur-sm p-2 sm:p-4">
      <CardHeader>
        <CardTitle className="text-2xl text-center">
          {resetUrl ? "Reset Link Ready" : "Forgot Password"}
        </CardTitle>
        <CardDescription className="text-center text-base">
          {resetUrl
            ? "Copy the link below and share it with the user."
            : "Enter the account email to generate a password reset link."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {resetUrl ? (
          <div className="space-y-5">
            <div className="flex items-center gap-2 p-3 bg-muted rounded-lg border">
              <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
              <span className="text-sm text-muted-foreground break-all flex-1">{resetUrl}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={copyLink}>
                <Copy className="w-4 h-4 mr-2" />
                Copy Link
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => window.open(resetUrl, "_blank")}>
                <ExternalLink className="w-4 h-4 mr-2" />
                Open Link
              </Button>
            </div>
            <p className="text-xs text-center text-muted-foreground">
              This link expires in 1 hour.
            </p>
            <Button variant="ghost" className="w-full" onClick={onBack}>
              Back to Sign In
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg text-center"
              >
                {error}
              </motion.div>
            )}

            <div className="space-y-2">
              <Label htmlFor="fp-email">Email Address</Label>
              <Input
                id="fp-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(null); }}
                autoComplete="email"
                autoFocus
                required
              />
            </div>

            <Button
              type="submit"
              className="w-full group"
              size="lg"
              isLoading={isLoading}
              disabled={!email || isLoading}
            >
              {!isLoading && (
                <>
                  Generate Reset Link
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              <button
                type="button"
                className="text-primary font-medium hover:underline"
                onClick={onBack}
              >
                Back to Sign In
              </button>
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function LoginForm({ onSwitch }: { onSwitch: () => void }) {
  const { login } = useAuth();
  const [, setLocation] = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForgot, setShowForgot] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError("Please enter both email and password.");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      await login(email, password);
      setLocation("/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to sign in. Please check your credentials.");
    } finally {
      setIsLoading(false);
    }
  };

  if (showForgot) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key="forgot"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
        >
          <ForgotPasswordPanel onBack={() => setShowForgot(false)} />
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <Card className="border-border/50 shadow-2xl shadow-black/5 bg-background/80 backdrop-blur-sm p-2 sm:p-4">
      <CardHeader>
        <CardTitle className="text-2xl text-center">Welcome back</CardTitle>
        <CardDescription className="text-center text-base">
          Sign in to your account to continue
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg text-center"
            >
              {error}
            </motion.div>
          )}

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password">Password</Label>
                <button
                  type="button"
                  className="text-xs text-primary hover:underline"
                  onClick={() => setShowForgot(true)}
                >
                  Forgot password?
                </button>
              </div>
              <PasswordInput
                id="login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
          </div>

          <Button
            type="submit"
            className="w-full group mt-6"
            size="lg"
            isLoading={isLoading}
          >
            {!isLoading && (
              <>
                Sign in
                <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground mt-6">
          Don't have an account?{" "}
          <button
            type="button"
            className="text-primary font-medium hover:underline"
            onClick={onSwitch}
          >
            Create Account
          </button>
        </p>
      </CardContent>
    </Card>
  );
}

function RegisterForm({ onSwitch, language }: { onSwitch: () => void; language: "en" | "es" }) {
  const { setSession } = useAuth();
  const [, setLocation] = useLocation();

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [taxIdType, setTaxIdType] = useState<"ssn" | "ein">("ssn");
  const [showTaxId, setShowTaxId] = useState(false);
  const [preferredLanguage, setPreferredLanguage] = useState<"en" | "es">(language);

  const [form, setForm] = useState({
    name: "",
    companyName: "",
    email: "",
    phone: "",
    legalName: "",
    taxId: "",
    w9AddressLine1: "",
    w9AddressLine2: "",
    w9City: "",
    w9State: "",
    w9Zip: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (field === "confirmPassword" || field === "password") {
      setPasswordError(null);
    }
    setError(null);
  };

  const handleConfirmBlur = () => {
    if (form.confirmPassword && form.password !== form.confirmPassword) {
      setPasswordError("Passwords do not match");
    } else {
      setPasswordError(null);
    }
  };

  const passwordsMatch = form.password === form.confirmPassword;
  const canSubmit = !isLoading && passwordsMatch && form.confirmPassword.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordsMatch) {
      setPasswordError("Passwords do not match");
      return;
    }
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`${BASE}/api/auth/register/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          companyName: form.companyName || undefined,
          email: form.email,
          phone: form.phone,
          legalName: form.legalName,
          taxIdType,
          taxId: form.taxId,
          w9AddressLine1: form.w9AddressLine1,
          w9AddressLine2: form.w9AddressLine2 || undefined,
          w9City: form.w9City,
          w9State: form.w9State,
          w9Zip: form.w9Zip,
          password: form.password,
          languagePreference: preferredLanguage,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.error?.toLowerCase().includes("email")) {
          setError(data.error);
        } else {
          setError(data.error || "Registration failed");
        }
        return;
      }

      setSession(data.token, data.user);
      setLocation("/contractor-payment-request");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="border-border/50 shadow-2xl shadow-black/5 bg-background/80 backdrop-blur-sm p-2 sm:p-4">
      <CardHeader>
        <CardTitle className="text-2xl text-center">Create Account</CardTitle>
        <CardDescription className="text-center text-base">
          Set up your contractor account to get started
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg text-center"
            >
              {error}
            </motion.div>
          )}

          {/* Personal & Business */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Personal & Business
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="reg-name">Full Name <span className="text-destructive">*</span></Label>
                <Input id="reg-name" value={form.name} onChange={set("name")} required autoFocus />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-company">Company Name</Label>
                <Input id="reg-company" value={form.companyName} onChange={set("companyName")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-email">Email <span className="text-destructive">*</span></Label>
                <Input id="reg-email" type="email" value={form.email} onChange={set("email")} required autoComplete="email" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-phone">Phone <span className="text-destructive">*</span></Label>
                <Input id="reg-phone" type="tel" value={form.phone} onChange={set("phone")} required />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="reg-language">Preferred Language</Label>
                <Select value={preferredLanguage} onValueChange={(v) => setPreferredLanguage(v as "en" | "es")}>
                  <SelectTrigger id="reg-language">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="es">Español</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* W9 Tax Info */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              W9 Tax Information
            </h3>
            <div className="space-y-1.5">
              <Label htmlFor="reg-legalName">Legal Name (as it appears on tax returns) <span className="text-destructive">*</span></Label>
              <Input id="reg-legalName" value={form.legalName} onChange={set("legalName")} required />
            </div>
            <div className="space-y-2">
              <Label>Tax ID Type <span className="text-destructive">*</span></Label>
              <RadioGroup value={taxIdType} onValueChange={(v) => setTaxIdType(v as "ssn" | "ein")} className="flex gap-6">
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="ssn" id="ssn" />
                  <Label htmlFor="ssn" className="cursor-pointer font-normal">SSN</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="ein" id="ein" />
                  <Label htmlFor="ein" className="cursor-pointer font-normal">EIN</Label>
                </div>
              </RadioGroup>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-taxId">
                {taxIdType === "ssn" ? "Social Security Number" : "Employer Identification Number"} <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="reg-taxId"
                  type={showTaxId ? "text" : "password"}
                  value={form.taxId}
                  onChange={set("taxId")}
                  placeholder={taxIdType === "ssn" ? "XXX-XX-XXXX" : "XX-XXXXXXX"}
                  autoComplete="off"
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowTaxId((s) => !s)}
                >
                  {showTaxId ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-addr1">Address Line 1 <span className="text-destructive">*</span></Label>
              <Input id="reg-addr1" value={form.w9AddressLine1} onChange={set("w9AddressLine1")} placeholder="123 Main St" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-addr2">Address Line 2</Label>
              <Input id="reg-addr2" value={form.w9AddressLine2} onChange={set("w9AddressLine2")} placeholder="Apt, suite, unit (optional)" />
            </div>
            <div className="grid grid-cols-5 gap-3">
              <div className="space-y-1.5 col-span-2">
                <Label htmlFor="reg-city">City <span className="text-destructive">*</span></Label>
                <Input id="reg-city" value={form.w9City} onChange={set("w9City")} required />
              </div>
              <div className="space-y-1.5 col-span-1">
                <Label htmlFor="reg-state">State <span className="text-destructive">*</span></Label>
                <Input id="reg-state" value={form.w9State} onChange={set("w9State")} maxLength={2} placeholder="NC" required />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label htmlFor="reg-zip">ZIP <span className="text-destructive">*</span></Label>
                <Input id="reg-zip" value={form.w9Zip} onChange={set("w9Zip")} placeholder="27601" required />
              </div>
            </div>
          </div>

          {/* Password */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Password
            </h3>
            <div className="space-y-1.5">
              <Label htmlFor="reg-password">Password <span className="text-destructive">*</span></Label>
              <div className="relative">
                <Input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={set("password")}
                  autoComplete="new-password"
                  className="pr-10"
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowPassword((s) => !s)}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-confirm">Confirm Password <span className="text-destructive">*</span></Label>
              <div className="relative">
                <Input
                  id="reg-confirm"
                  type={showConfirmPassword ? "text" : "password"}
                  value={form.confirmPassword}
                  onChange={set("confirmPassword")}
                  onBlur={handleConfirmBlur}
                  autoComplete="new-password"
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowConfirmPassword((s) => !s)}
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {passwordError && (
                <p className="text-sm text-destructive">{passwordError}</p>
              )}
            </div>
          </div>

          <Button
            type="submit"
            className="w-full group"
            size="lg"
            isLoading={isLoading}
            disabled={!canSubmit}
          >
            {!isLoading && (
              <>
                Create Account
                <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground mt-6">
          Already have an account?{" "}
          <button
            type="button"
            className="text-primary font-medium hover:underline"
            onClick={onSwitch}
          >
            Sign in
          </button>
        </p>
      </CardContent>
    </Card>
  );
}

export default function Login() {
  const [view, setView] = useState<"login" | "register">("login");
  const { language, setLanguage } = useLanguage();

  return (
    <div className="min-h-screen w-full flex bg-muted/30">
      {/* LEFT: Branding panel (hidden on mobile) */}
      <div className="hidden lg:flex w-1/2 relative bg-primary overflow-hidden items-center justify-center">
        <img
          src={`${import.meta.env.BASE_URL}images/construction-bg.png`}
          alt="Construction Blueprint Background"
          className="absolute inset-0 w-full h-full object-cover opacity-40 mix-blend-overlay"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 to-transparent z-10" />

        <div className="relative z-20 flex flex-col items-center text-center px-12 text-primary-foreground">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="mb-8 flex justify-center">
              <div className="h-24 w-24 rounded-3xl bg-white/10 backdrop-blur-xl border border-white/20 shadow-2xl flex items-center justify-center">
                <img
                  src={`${import.meta.env.BASE_URL}images/logo-mark.png`}
                  alt="Logo"
                  className="w-16 h-16 drop-shadow-lg"
                />
              </div>
            </div>
            <h1 className="text-4xl lg:text-5xl font-display font-bold tracking-tight mb-4">
              Build the Future.
            </h1>
            <p className="text-lg text-primary-foreground/80 max-w-md mx-auto">
              The premier platform for managing construction payments, line items, and job financials seamlessly.
            </p>
          </motion.div>
        </div>
      </div>

      {/* RIGHT: Form panel */}
      <div className="w-full lg:w-1/2 flex items-start justify-center p-4 sm:p-8 relative overflow-y-auto min-h-screen">
        <div className="absolute top-0 right-0 w-full h-full lg:hidden overflow-hidden pointer-events-none opacity-[0.03]">
          <img
            src={`${import.meta.env.BASE_URL}images/construction-bg.png`}
            alt="Background"
            className="w-full h-full object-cover"
          />
        </div>

        {/* Language toggle — top right */}
        <div className="absolute top-4 right-4 z-20">
          <LanguageToggle language={language} onChange={setLanguage} />
        </div>

        <div className="w-full max-w-lg relative z-10 py-8">
          <div className="mb-10 text-center lg:hidden">
            <div className="mx-auto h-16 w-16 mb-4 rounded-2xl bg-primary flex items-center justify-center shadow-lg">
              <HardHat className="h-8 w-8 text-primary-foreground" />
            </div>
            <h1 className="text-3xl font-display font-bold text-foreground">NeumannDraw</h1>
          </div>

          <AnimatePresence mode="wait">
            {view === "login" ? (
              <motion.div
                key="login"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
              >
                <LoginForm onSwitch={() => setView("register")} />
              </motion.div>
            ) : (
              <motion.div
                key="register"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
              >
                <RegisterForm onSwitch={() => setView("login")} language={language} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
