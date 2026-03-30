import { useState } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HardHat, ArrowRight, Loader2, Eye, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { useContractorSpecialties } from "@/hooks/use-contractor-specialties";
import { LanguageToggle } from "@/components/ui/language-toggle";
import { useLanguage } from "@/hooks/use-language";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function ContractorRegister() {
  const [, params] = useRoute("/register/:token");
  const token = params?.token ?? "";
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { setSession } = useAuth();
  const { language, setLanguage } = useLanguage();

  const [isLoading, setIsLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const { data: specialties, isLoading: specialtiesLoading } = useContractorSpecialties();

  const [formData, setFormData] = useState({
    name: "",
    companyName: "",
    email: "",
    phone: "",
    tradeSpecialty: "",
    languagePreference: language as "en" | "es",
    password: "",
    confirmPassword: "",
    achNameOnAccount: "",
    achRouting: "",
    achAccount: "",
    achAccountType: "checking" as "checking" | "savings",
    legalName: "",
    taxId: "",
    w9AddressLine1: "",
    w9AddressLine2: "",
    w9City: "",
    w9State: "",
    w9Zip: "",
  });
  const [taxIdType, setTaxIdType] = useState<"ssn" | "ein">("ssn");
  const [showTaxId, setShowTaxId] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData((prev) => ({ ...prev, [id]: value }));
    if (id === "password" || id === "confirmPassword") {
      setPasswordError(null);
    }
  };

  const handleConfirmBlur = () => {
    if (formData.confirmPassword && formData.password !== formData.confirmPassword) {
      setPasswordError("Passwords do not match");
    } else {
      setPasswordError(null);
    }
  };

  const passwordsMatch = formData.password === formData.confirmPassword;
  const canSubmit =
    !isLoading &&
    passwordsMatch &&
    formData.confirmPassword.length > 0 &&
    formData.tradeSpecialty.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!passwordsMatch) {
      setPasswordError("Passwords do not match");
      return;
    }

    setIsLoading(true);

    try {
      const { confirmPassword: _, ...submitData } = formData;
      const endpoint = token
        ? `${BASE}/api/auth/register/${token}`
        : `${BASE}/api/auth/register/portal`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...submitData, taxIdType }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Registration failed");
      }

      const result = await res.json();
      setSession(result.token, result.user);
      toast({ title: "Registration Successful", description: "Welcome to NeumannDraw!" });
      setLocation("/contractor-payment-request");
    } catch (err: unknown) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Registration failed",
        variant: "destructive",
      });
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-20">
      <header className="bg-primary text-primary-foreground py-16 px-4 text-center relative overflow-hidden">
        <img
          src="https://pixabay.com/get/g55e51618d47c3990ae301b839eb4aaf56089b0fe3c28b22763ed8729df3d9d9c6218be02b8e18be5660fdfc5b8aa11a4c6e442b2878c813d56014a04775f7c34_1280.jpg"
          alt="Construction site"
          className="absolute inset-0 w-full h-full object-cover mix-blend-overlay opacity-20"
        />
        {/* Language toggle — top right of header */}
        <div className="absolute top-4 right-4 z-10">
          <LanguageToggle language={language} onChange={setLanguage} />
        </div>
        <div className="relative z-10 max-w-3xl mx-auto">
          <div className="w-16 h-16 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center mx-auto mb-6 border border-white/20">
            <HardHat className="w-8 h-8" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold mb-4">Contractor Registration</h1>
          <p className="text-lg text-primary-foreground/80">
            Create your account to start submitting payment requests.
          </p>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-20">
        <form onSubmit={handleSubmit}>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">

            {/* Preferred Language — top of form */}
            <Card className="border-slate-200 shadow-xl shadow-slate-200/50">
              <CardContent className="pt-6">
                <div className="space-y-2">
                  <Label htmlFor="languagePreference">Preferred Language</Label>
                  <Select
                    value={formData.languagePreference}
                    onValueChange={(val) => {
                      setFormData((prev) => ({ ...prev, languagePreference: val as "en" | "es" }));
                      setLanguage(val as "en" | "es");
                    }}
                  >
                    <SelectTrigger id="languagePreference">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="es">Español</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {/* Basic Info */}
            <Card className="border-slate-200 shadow-xl shadow-slate-200/50">
              <CardHeader className="bg-slate-50/50 border-b">
                <CardTitle className="text-xl font-display">Personal & Business Info</CardTitle>
              </CardHeader>
              <CardContent className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name *</Label>
                  <Input id="name" value={formData.name} onChange={handleChange} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="companyName">Company Name</Label>
                  <Input id="companyName" value={formData.companyName} onChange={handleChange} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email *</Label>
                  <Input id="email" type="email" value={formData.email} onChange={handleChange} required autoComplete="email" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number *</Label>
                  <Input id="phone" type="tel" value={formData.phone} onChange={handleChange} required />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="tradeSpecialty">Trade Specialty *</Label>
                  <Select
                    value={formData.tradeSpecialty}
                    onValueChange={(val) => setFormData((prev) => ({ ...prev, tradeSpecialty: val }))}
                    disabled={specialtiesLoading || (specialties?.length ?? 0) === 0}
                  >
                    <SelectTrigger id="tradeSpecialty" className="min-h-10">
                      <SelectValue placeholder={specialtiesLoading ? "Loading specialties…" : (specialties?.length ?? 0) === 0 ? "No specialties available" : "Select your trade"} />
                    </SelectTrigger>
                    <SelectContent>
                      {(specialties ?? []).length === 0 ? (
                        <div className="p-2 text-center text-sm text-slate-500">
                          No specialties available yet. Please contact your administrator.
                        </div>
                      ) : (
                        (specialties ?? []).map((s) => (
                          <SelectItem key={s.id} value={s.name}>
                            {s.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-slate-500 mt-1">
                    Select the trade or specialty that best describes your work.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Payment Information */}
            <Card className="border-slate-200 shadow-xl shadow-slate-200/50">
              <CardHeader className="bg-slate-50/50 border-b">
                <CardTitle className="text-xl font-display">Payment Information</CardTitle>
                <CardDescription>Bank account details for receiving payments.</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="achNameOnAccount">Name on Account</Label>
                  <Input
                    id="achNameOnAccount"
                    value={formData.achNameOnAccount}
                    onChange={handleChange}
                    placeholder="Name as it appears on your bank account"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="achRouting">Routing Number</Label>
                  <Input
                    id="achRouting"
                    value={formData.achRouting}
                    onChange={handleChange}
                    placeholder="9-digit routing number"
                    maxLength={9}
                    inputMode="numeric"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="achAccount">Account Number</Label>
                  <Input
                    id="achAccount"
                    value={formData.achAccount}
                    onChange={handleChange}
                    placeholder="Bank account number"
                    inputMode="numeric"
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Account Type</Label>
                  <RadioGroup
                    value={formData.achAccountType}
                    onValueChange={(val) => setFormData((prev) => ({ ...prev, achAccountType: val as "checking" | "savings" }))}
                    className="flex gap-6"
                  >
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="checking" id="acct-checking" />
                      <Label htmlFor="acct-checking" className="cursor-pointer">Checking</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="savings" id="acct-savings" />
                      <Label htmlFor="acct-savings" className="cursor-pointer">Savings</Label>
                    </div>
                  </RadioGroup>
                </div>
              </CardContent>
            </Card>

            {/* Login Credentials */}
            <Card className="border-slate-200 shadow-xl shadow-slate-200/50">
              <CardHeader className="bg-slate-50/50 border-b">
                <CardTitle className="text-xl font-display">Login Credentials</CardTitle>
                <CardDescription>Your email will be used to sign in.</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="password">Password *</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={formData.password}
                      onChange={handleChange}
                      required
                      autoComplete="new-password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      onClick={() => setShowPassword((s) => !s)}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm Password *</Label>
                  <div className="relative">
                    <Input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      onBlur={handleConfirmBlur}
                      required
                      autoComplete="new-password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      onClick={() => setShowConfirmPassword((s) => !s)}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {passwordError && (
                    <p className="text-sm text-red-600">{passwordError}</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* W9 Tax Information */}
            <Card className="border-slate-200 shadow-xl shadow-slate-200/50">
              <CardHeader className="bg-slate-50/50 border-b">
                <CardTitle className="text-xl font-display">W9 Tax Information</CardTitle>
                <CardDescription>Required for payment processing. All fields required except address line 2.</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="legalName">Legal name *</Label>
                  <Input
                    id="legalName"
                    value={formData.legalName}
                    onChange={handleChange}
                    placeholder="Name as it appears on tax returns"
                    required
                  />
                </div>
                <div className="space-y-3">
                  <Label>Tax ID type *</Label>
                  <RadioGroup value={taxIdType} onValueChange={(v) => setTaxIdType(v as "ssn" | "ein")} className="flex gap-6">
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="ssn" id="reg-ssn" />
                      <Label htmlFor="reg-ssn" className="cursor-pointer">SSN</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="ein" id="reg-ein" />
                      <Label htmlFor="reg-ein" className="cursor-pointer">EIN</Label>
                    </div>
                  </RadioGroup>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="taxId">
                    {taxIdType === "ssn" ? "Social Security Number" : "Employer Identification Number"} *
                  </Label>
                  <div className="relative">
                    <Input
                      id="taxId"
                      type={showTaxId ? "text" : "password"}
                      value={formData.taxId}
                      onChange={handleChange}
                      placeholder={taxIdType === "ssn" ? "XXX-XX-XXXX" : "XX-XXXXXXX"}
                      autoComplete="off"
                      className="pr-10"
                      required
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      onClick={() => setShowTaxId((s) => !s)}
                      tabIndex={-1}
                    >
                      {showTaxId ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="w9AddressLine1">Address line 1 *</Label>
                  <Input
                    id="w9AddressLine1"
                    value={formData.w9AddressLine1}
                    onChange={handleChange}
                    placeholder="123 Main St"
                    autoComplete="street-address"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="w9AddressLine2">Address line 2</Label>
                  <Input
                    id="w9AddressLine2"
                    value={formData.w9AddressLine2}
                    onChange={handleChange}
                    placeholder="Apt, suite, unit (optional)"
                    autoComplete="address-line2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="w9City">City *</Label>
                    <Input id="w9City" value={formData.w9City} onChange={handleChange} placeholder="Raleigh" autoComplete="address-level2" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="w9State">State *</Label>
                    <Input id="w9State" value={formData.w9State} onChange={handleChange} placeholder="NC" maxLength={2} autoComplete="address-level1" required />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="w9Zip">ZIP code *</Label>
                  <Input id="w9Zip" value={formData.w9Zip} onChange={handleChange} placeholder="27601" autoComplete="postal-code" required />
                </div>
              </CardContent>
            </Card>

            <Button
              type="submit"
              className="w-full h-14 text-lg shadow-lg hover:shadow-xl transition-all"
              disabled={!canSubmit}
            >
              {isLoading ? <Loader2 className="w-6 h-6 animate-spin mr-2" /> : "Create Account"}
              {!isLoading && <ArrowRight className="w-5 h-5 ml-2" />}
            </Button>
          </motion.div>
        </form>

        <p className="text-center text-sm text-slate-500 mt-8">
          Already have an account?{" "}
          <Link href="/" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </main>
    </div>
  );
}
