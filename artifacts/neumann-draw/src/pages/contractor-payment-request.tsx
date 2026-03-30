import { useJobs } from "@/hooks/use-jobs";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, ChevronRight, FileText, DollarSign, Briefcase } from "lucide-react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";

const formatMoney = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

export default function ContractorPaymentRequest() {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { data: jobs, isLoading, error } = useJobs();

  const activeJobs = jobs?.filter(
    (j) => !["archived", "complete"].includes(j.status)
  ) ?? [];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-8">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
            Request Payment
          </h1>
          <p className="mt-2 text-slate-600">Select your project to submit a draw request.</p>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
            <p>Loading your projects…</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center text-sm">
            Failed to load jobs. Please try again.
          </div>
        ) : activeJobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
              <Briefcase className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">No projects currently assigned to you</h3>
            <p className="text-slate-500 text-sm max-w-sm mb-6">
              You can still submit a payment request for work completed off a formal project.
            </p>
            <Button
              size="lg"
              onClick={() => navigate("/contractor-payment-request/unlisted")}
            >
              Request payment for an unlisted project
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {activeJobs.map((job, index) => {
              const totalBudgeted = (job as { totalBudgeted?: number }).totalBudgeted ?? 0;
              const totalDrawn = (job as { totalDrawn?: number }).totalDrawn ?? 0;
              const remaining = Math.max(0, totalBudgeted - totalDrawn);
              const lineItemCount = (job as { lineItemCount?: number }).lineItemCount ?? 0;

              return (
                <motion.div
                  key={job.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: index * 0.05 }}
                >
                  <Card
                    className="cursor-pointer hover:shadow-md hover:border-primary/30 transition-all border-slate-200 shadow-sm group"
                    onClick={() => navigate(`/jobs/${job.id}/draw-request/new`)}
                  >
                    <CardContent className="p-5 flex items-center gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="text-base font-semibold text-slate-900 truncate group-hover:text-primary transition-colors">
                          {job.address}
                        </p>
                        <div className="flex items-center gap-4 mt-1.5">
                          <span className="flex items-center gap-1 text-xs text-slate-500">
                            <FileText className="w-3.5 h-3.5" />
                            {lineItemCount} {lineItemCount === 1 ? "line item" : "line items"}
                          </span>
                          <span className="flex items-center gap-1 text-xs text-slate-500">
                            <DollarSign className="w-3.5 h-3.5" />
                            {formatMoney(remaining)} remaining
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-slate-400 flex-shrink-0 group-hover:text-primary transition-colors" />
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}

            <div className="pt-6">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-slate-50 px-3 text-xs text-slate-400">Don't see your project?</span>
                </div>
              </div>
              <div className="mt-4 flex justify-center">
                <Button
                  variant="outline"
                  onClick={() => navigate("/contractor-payment-request/unlisted")}
                >
                  Request payment for an unlisted project
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
