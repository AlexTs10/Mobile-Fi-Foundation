import { useEffect, useState } from "react";
import { useLocation, useRoute, Link } from "wouter";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCreateInvite } from "@/hooks/use-invites";
import { ArrowLeft, Loader2, Link as LinkIcon, Check, Copy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function SendInvite() {
  const [, params] = useRoute("/jobs/:id/invite");
  const jobId = parseInt(params?.id || "0");
  const searchParams = new URLSearchParams(window.location.search);
  const lineItemId = searchParams.get("lineItemId") ? parseInt(searchParams.get("lineItemId")!) : null;
  
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createInvite = useCreateInvite();

  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (jobId) {
      createInvite.mutate({
        data: { jobId, lineItemId }
      }, {
        onSuccess: (data) => {
          // Construct absolute URL
          const url = new URL(`/register/${data.token}`, window.location.origin).toString();
          setInviteUrl(url);
        },
        onError: () => {
          toast({ title: "Failed to generate invite", variant: "destructive" });
        }
      });
    }
  }, [jobId]);

  const copyToClipboard = () => {
    if (inviteUrl) {
      navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast({ title: "Copied to clipboard" });
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-16">
        <Link href={`/jobs/${jobId}`} className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-primary mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back to Job
        </Link>

        <Card className="border-slate-200 shadow-xl shadow-slate-200/50 overflow-hidden relative">
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-primary to-accent" />
          
          <CardContent className="p-8 sm:p-12 text-center">
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <LinkIcon className="w-10 h-10 text-primary" />
            </div>
            
            <h1 className="text-3xl font-display font-bold text-slate-900 mb-2">Invite Contractor</h1>
            <p className="text-slate-600 mb-10 max-w-md mx-auto">
              Share this secure link with the contractor to onboard them to this project and set up their payment details.
            </p>

            {!inviteUrl ? (
              <div className="flex flex-col items-center justify-center py-8 text-slate-500">
                <Loader2 className="w-8 h-8 animate-spin mb-4 text-primary" />
                <p>Generating secure link...</p>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="relative group">
                  <textarea 
                    readOnly 
                    value={inviteUrl}
                    className="w-full bg-slate-100 border border-slate-200 rounded-xl p-4 pr-16 text-slate-700 font-mono text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/20"
                    rows={3}
                  />
                  <Button 
                    size="icon" 
                    variant="ghost" 
                    onClick={copyToClipboard}
                    className="absolute top-3 right-3 text-slate-500 hover:text-primary hover:bg-white shadow-sm transition-all"
                  >
                    {copied ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5" />}
                  </Button>
                </div>

                <div className="inline-flex items-center text-sm font-medium text-amber-700 bg-amber-50 px-4 py-2 rounded-full border border-amber-200">
                  <AlertTriangle className="w-4 h-4 mr-2" />
                  This link is single-use and will expire once completed.
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function AlertTriangle(props: any) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinelinejoin="round">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  )
}
