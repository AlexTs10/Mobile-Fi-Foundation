import { useState } from "react";
import { useLocation } from "wouter";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useCreateJob } from "@/hooks/use-jobs";
import { ArrowLeft, Building2, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";

const RENOVATION_TYPES = [
  { value: "full_gut", label: "Full Gut Renovation" },
  { value: "kitchen_bath", label: "Kitchen & Bath" },
  { value: "addition", label: "Addition" },
  { value: "interior_refresh", label: "Interior Refresh" },
  { value: "exterior_only", label: "Exterior Only" },
  { value: "structural", label: "Structural Repair" },
  { value: "mixed", label: "Mixed / Other" },
];

export default function CreateJob() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createJob = useCreateJob();
  
  const [address, setAddress] = useState("");
  const [status, setStatus] = useState<"under_contract" | "active" | "complete">("under_contract");
  const [sqft, setSqft] = useState("");
  const [renovationType, setRenovationType] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.trim()) return;

    const sqftNum = sqft.trim() ? parseInt(sqft.trim()) : null;
    if (sqft.trim() && (isNaN(sqftNum!) || sqftNum! <= 0)) {
      toast({ title: "Invalid sqft", description: "Square footage must be a positive number.", variant: "destructive" });
      return;
    }

    createJob.mutate({
      data: {
        address,
        status,
        sqft: sqftNum,
        renovationType: renovationType || null,
      },
    }, {
      onSuccess: (data) => {
        toast({
          title: "Job Created",
          description: "The job has been successfully created.",
        });
        setLocation(`/jobs/${data.id}`);
      },
      onError: (err) => {
        toast({
          title: "Error",
          description: err.message || "Failed to create job.",
          variant: "destructive"
        });
      }
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <Link href="/jobs" className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-primary mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back to Jobs
        </Link>

        <Card className="border-slate-200 shadow-xl shadow-slate-200/50">
          <CardHeader className="bg-slate-50/50 border-b pb-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-primary/10 text-primary rounded-lg">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <CardTitle className="text-2xl font-display">Create New Job</CardTitle>
                <CardDescription className="text-base mt-1">Enter the property details to initialize a new project.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-8">
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-3">
                <Label htmlFor="address" className="text-base">Property Address</Label>
                <Input 
                  id="address" 
                  placeholder="e.g. 123 Main St, Austin, TX" 
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="h-12 text-lg"
                  autoFocus
                  required
                />
              </div>

              <div className="space-y-3">
                <Label htmlFor="status" className="text-base">Initial Status</Label>
                <Select value={status} onValueChange={(val: any) => setStatus(val)}>
                  <SelectTrigger className="h-12 text-base">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="under_contract">Under Contract</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="complete">Complete</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-3">
                  <Label htmlFor="sqft" className="text-base">Square Footage <span className="text-slate-400 font-normal">(optional)</span></Label>
                  <Input
                    id="sqft"
                    type="number"
                    placeholder="e.g. 2400"
                    value={sqft}
                    onChange={(e) => setSqft(e.target.value)}
                    className="h-12 text-base"
                    min="1"
                  />
                </div>

                <div className="space-y-3">
                  <Label htmlFor="renovationType" className="text-base">Renovation Type <span className="text-slate-400 font-normal">(optional)</span></Label>
                  <Select value={renovationType} onValueChange={setRenovationType}>
                    <SelectTrigger className="h-12 text-base">
                      <SelectValue placeholder="Select type…" />
                    </SelectTrigger>
                    <SelectContent>
                      {RENOVATION_TYPES.map(rt => (
                        <SelectItem key={rt.value} value={rt.value}>{rt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="pt-6 flex gap-4">
                <Button 
                  type="button" 
                  variant="outline" 
                  className="flex-1 h-12 text-base"
                  onClick={() => setLocation("/jobs")}
                  disabled={createJob.isPending}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  className="flex-1 h-12 text-base shadow-lg hover:shadow-xl transition-all"
                  disabled={!address.trim() || createJob.isPending}
                >
                  {createJob.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : "Save Job"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
