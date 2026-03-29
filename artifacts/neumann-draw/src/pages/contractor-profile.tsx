import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Loader2, User } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function ContractorProfile() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { language, setLanguage } = useLanguage();
  const [isSaving, setIsSaving] = useState(false);
  const [preferredLanguage, setPreferredLanguage] = useState<"en" | "es">(language);

  const handleSaveLanguage = async () => {
    setIsSaving(true);
    try {
      const token = localStorage.getItem("neumann_token");
      const res = await fetch(`${BASE}/api/users/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({ languagePreference: preferredLanguage }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to save preference");
      }

      setLanguage(preferredLanguage);
      toast({ title: "Preferences saved", description: "Your language preference has been updated." });
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to save",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">My Profile</h1>
          <p className="text-slate-500 text-sm mt-1">Manage your account settings and preferences.</p>
        </div>

        {/* Account Info */}
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="bg-slate-50/50 border-b pb-4">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <User className="w-4 h-4 text-slate-500" />
              Account Info
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Name</p>
                <p className="text-slate-900 font-medium">{user?.name ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Email</p>
                <p className="text-slate-900">{user?.email ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Company</p>
                <p className="text-slate-900">{(user as { companyName?: string })?.companyName ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Trade</p>
                <p className="text-slate-900">{(user as { tradeSpecialty?: string })?.tradeSpecialty ?? "—"}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Language Preference */}
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="bg-slate-50/50 border-b pb-4">
            <CardTitle className="text-base font-semibold">Language Preference</CardTitle>
            <CardDescription>Choose your preferred language for future translations.</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4">
              <div className="space-y-2 flex-1">
                <Label htmlFor="lang-pref">Preferred Language</Label>
                <Select
                  value={preferredLanguage}
                  onValueChange={(v) => setPreferredLanguage(v as "en" | "es")}
                >
                  <SelectTrigger id="lang-pref">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="es">Español</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={handleSaveLanguage}
                disabled={isSaving}
                className="flex-shrink-0"
              >
                {isSaving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving…</> : "Save Preference"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
