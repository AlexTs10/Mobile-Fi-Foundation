import { useState } from "react";
import { useRoute, useLocation } from "wouter";
import { useInviteContext } from "@/hooks/use-invites";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { HardHat, ArrowRight, Loader2, AlertCircle, Link2, Eye, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function TokenEntry() {
  const [, setLocation] = useLocation();
  const [value, setValue] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    // Accept either a full URL (extract last path segment) or a bare token
    const token = trimmed.includes("/") ? trimmed.split("/").filter(Boolean).pop()! : trimmed;
    setLocation(`/register/${token}`);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mb-4 shadow-lg">
            <HardHat className="w-8 h-8 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-display font-bold text-slate-900">Contractor Registration</h1>
          <p className="mt-2 text-slate-500 text-sm max-w-xs">
            Paste your invite link or token below to create your account.
          </p>
        </div>

        <Card className="border-slate-200 shadow-xl">
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="invite-token">Invite Link or Token</Label>
                <div className="flex gap-2">
                  <Input
                    id="invite-token"
                    placeholder="Paste your invite link here…"
                    value={value}
                    onChange={e => setValue(e.target.value)}
                    autoFocus
                    className="flex-1"
                  />
                  <Button type="submit" disabled={!value.trim()}>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              <p className="text-xs text-slate-400 flex items-start gap-1.5">
                <Link2 className="w-3 h-3 mt-0.5 flex-shrink-0" />
                Your project manager will send you the link via email or text.
              </p>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-slate-500 mt-6">
          Already have an account?{" "}
          <a href="/" className="text-primary font-medium hover:underline">Sign in</a>
        </p>
      </div>
    </div>
  );
}

export default function ContractorRegister() {
  const [, params] = useRoute("/register/:token");
  const token = params?.token || "";
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  // No token in URL — show token-entry screen
  if (!token) return <TokenEntry />;

  const { data: invite, isLoading: isInviteLoading, error: inviteError } = useInviteContext(token);

  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    companyName: "",
    email: "",
    phone: "",
    username: "",
    password: "",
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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.id]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const res = await fetch(`${BASE}/api/auth/register/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, taxIdType }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Registration failed");
      }

      const result = await res.json();
      localStorage.setItem("neumann_token", result.token);
      toast({ title: "Registration Successful", description: "Welcome to NeumannDraw!" });
      window.location.href = "/jobs"; // Force reload to pick up auth context
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
      setIsLoading(false);
    }
  };

  if (isInviteLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (inviteError || !invite) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-4 text-center">
        <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Invalid or Expired Invite</h1>
        <p className="text-slate-500 max-w-md">This invite link is no longer valid. Please request a new invite from the project manager.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-20">
      <header className="bg-primary text-primary-foreground py-16 px-4 text-center relative overflow-hidden">
        {/* landing page hero scenic mountain landscape */}
        <img 
          src="https://pixabay.com/get/g55e51618d47c3990ae301b839eb4aaf56089b0fe3c28b22763ed8729df3d9d9c6218be02b8e18be5660fdfc5b8aa11a4c6e442b2878c813d56014a04775f7c34_1280.jpg"
          alt="Construction site"
          className="absolute inset-0 w-full h-full object-cover mix-blend-overlay opacity-20"
        />
        <div className="relative z-10 max-w-3xl mx-auto">
          <div className="w-16 h-16 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center mx-auto mb-6 border border-white/20">
            <HardHat className="w-8 h-8" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold mb-4">Complete Your Profile</h1>
          <p className="text-lg text-primary-foreground/80">
            You've been invited to NeumannDraw for <strong>{invite.jobAddress}</strong>
            {invite.lineItemTrade && <span> to work on <strong>{invite.lineItemTrade}</strong></span>}.
          </p>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-20">
        <form onSubmit={handleSubmit}>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            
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
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" value={formData.email} onChange={handleChange} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input id="phone" type="tel" value={formData.phone} onChange={handleChange} />
                </div>
              </CardContent>
            </Card>

            {/* Account Setup */}
            <Card className="border-slate-200 shadow-xl shadow-slate-200/50">
              <CardHeader className="bg-slate-50/50 border-b">
                <CardTitle className="text-xl font-display">Login Credentials</CardTitle>
                <CardDescription>Setup your username and password for future access.</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="username">Username *</Label>
                  <Input id="username" value={formData.username} onChange={handleChange} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password *</Label>
                  <Input id="password" type="password" value={formData.password} onChange={handleChange} required />
                </div>
              </CardContent>
            </Card>

            {/* Payment Info */}
            <Card className="border-slate-200 shadow-xl shadow-slate-200/50 overflow-hidden">
              <div className="h-1.5 w-full bg-accent" />
              <CardHeader className="bg-slate-50/50 border-b">
                <CardTitle className="text-xl font-display">Payment Details (ACH)</CardTitle>
                <CardDescription>Securely provide routing and account info to receive draw payments.</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="achRouting">Routing Number</Label>
                    <Input id="achRouting" value={formData.achRouting} onChange={handleChange} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="achAccount">Account Number</Label>
                    <Input id="achAccount" type="password" value={formData.achAccount} onChange={handleChange} />
                  </div>
                </div>

                <div className="space-y-3">
                  <Label>Account Type</Label>
                  <RadioGroup 
                    value={formData.achAccountType} 
                    onValueChange={(val) => setFormData(p => ({ ...p, achAccountType: val as any }))}
                    className="flex gap-6"
                  >
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="checking" id="checking" />
                      <Label htmlFor="checking" className="cursor-pointer">Checking</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="savings" id="savings" />
                      <Label htmlFor="savings" className="cursor-pointer">Savings</Label>
                    </div>
                  </RadioGroup>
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
              disabled={isLoading}
            >
              {isLoading ? <Loader2 className="w-6 h-6 animate-spin mr-2" /> : "Complete Registration"}
              {!isLoading && <ArrowRight className="w-5 h-5 ml-2" />}
            </Button>
          </motion.div>
        </form>
      </main>
    </div>
  );
}
