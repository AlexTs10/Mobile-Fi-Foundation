import { useState } from "react";
import { useDrawRequests, type DrawRequest } from "@/hooks/use-draw-requests";
import { Navbar } from "@/components/layout/navbar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, ChevronDown, ChevronUp, FileText, MapPin } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
  approved: "bg-green-100 text-green-800 border-green-200",
  rejected: "bg-red-100 text-red-800 border-red-200",
  paid: "bg-blue-100 text-blue-800 border-blue-200",
};

const formatMoney = (n: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n));

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function DrawRequestCard({ dr }: { dr: DrawRequest }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-0">
        <button
          className="w-full text-left p-5 flex items-start justify-between gap-4"
          onClick={() => setExpanded((v) => !v)}
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <Badge
                variant="outline"
                className={`${STATUS_COLORS[dr.status] ?? "bg-slate-100 text-slate-700"} font-medium border capitalize text-xs`}
              >
                {dr.status}
              </Badge>
              <span className="text-xs text-slate-400">{formatDate(dr.createdAt)}</span>
            </div>
            <div className="flex items-start gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
              <span className="font-semibold text-slate-900 text-sm leading-snug">{dr.jobAddress}</span>
            </div>
            {dr.contractorName && (
              <p className="text-xs text-slate-500 mt-0.5 ml-5">{dr.contractorName}{dr.contractorCompany ? ` · ${dr.contractorCompany}` : ""}</p>
            )}
          </div>

          <div className="text-right flex-shrink-0 flex flex-col items-end gap-1">
            <span className="text-lg font-display font-bold text-slate-900">{formatMoney(dr.totalAmount)}</span>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <FileText className="w-3 h-3" />
              {dr.lineItems.length} item{dr.lineItems.length !== 1 ? "s" : ""}
            </span>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400 mt-1" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 mt-1" />
            )}
          </div>
        </button>

        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="border-t border-slate-100 mx-5 mb-2" />

              {/* Work description */}
              <div className="px-5 pb-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Work Completed</div>
                <p className="text-sm text-slate-600 leading-relaxed">{dr.workCompletedDescription}</p>
              </div>

              {/* Line items */}
              <div className="px-5 pb-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Line Items</div>
                <div className="rounded-lg border border-slate-100 overflow-hidden">
                  {dr.lineItems.map((li, i) => (
                    <div
                      key={li.lineItemId}
                      className={`flex items-center justify-between px-4 py-2.5 text-sm ${i > 0 ? "border-t border-slate-100" : ""}`}
                    >
                      <div>
                        <span className="font-medium text-slate-800">{li.trade}</span>
                        <span className="text-slate-400 ml-2 text-xs">{li.description}</span>
                      </div>
                      <div className="flex items-center gap-3 ml-4">
                        <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                          {li.percentRequested}%
                        </span>
                        <span className="font-semibold text-slate-900">{formatMoney(li.dollarAmount)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}

export default function DrawRequestsHistory() {
  const { data: requests, isLoading, error } = useDrawRequests();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-8">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">My Requests</h1>
          <p className="mt-2 text-slate-600">All submitted draw requests and their current status.</p>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
            <p>Loading requests…</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
            Failed to load draw requests. Please try again.
          </div>
        ) : requests?.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <FileText className="w-12 h-12 text-slate-300 mb-4" />
            <h3 className="text-xl font-bold text-slate-900 mb-2">No requests yet</h3>
            <p className="text-slate-500 max-w-sm">
              Open a job and tap "Submit Draw Request" to request payment for completed work.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {requests?.map((dr, i) => (
              <motion.div
                key={dr.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.05 }}
              >
                <DrawRequestCard dr={dr} />
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
