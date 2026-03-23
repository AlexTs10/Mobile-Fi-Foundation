import { useJobs } from "@/hooks/use-jobs";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Briefcase, ChevronRight, Loader2, FileText, DollarSign } from "lucide-react";
import { Link } from "wouter";
import { motion } from "framer-motion";

export default function JobsList() {
  const { user } = useAuth();
  const { data: jobs, isLoading, error } = useJobs();

  const isPrivileged = user?.role === "pm" || user?.role === "owner";

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-green-100 text-green-800 border-green-200";
      case "complete": return "bg-slate-100 text-slate-800 border-slate-200";
      case "under_contract": return "bg-yellow-100 text-yellow-800 border-yellow-200";
      default: return "bg-slate-100 text-slate-800";
    }
  };

  const formatStatus = (status: string) => {
    return status.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  };

  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
              {user?.role === "contractor" ? "My Jobs" : "Jobs Directory"}
            </h1>
            <p className="mt-2 text-slate-600">
              Manage your construction projects and line items.
            </p>
          </div>

          {isPrivileged && (
            <Link href="/jobs/new">
              <Button className="w-full sm:w-auto shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5">
                <Plus className="w-4 h-4 mr-2" />
                Create Job
              </Button>
            </Link>
          )}
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
            <p>Loading projects...</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
            Failed to load jobs. Please try again later.
          </div>
        ) : jobs?.length === 0 ? (
          <Card className="border-dashed border-2 border-slate-300 bg-transparent shadow-none">
            <CardContent className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                <Briefcase className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">No jobs found</h3>
              <p className="text-slate-500 max-w-sm mb-6">
                {isPrivileged ? "Get started by creating your first construction job." : "You haven't been assigned to any jobs yet."}
              </p>
              {isPrivileged && (
                <Link href="/jobs/new">
                  <Button>Create your first job</Button>
                </Link>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {jobs?.map((job, index) => (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
                key={job.id}
              >
                <Link href={`/jobs/${job.id}`}>
                  <Card className="h-full hover-elevate cursor-pointer border-slate-200 shadow-md group">
                    <CardContent className="p-6 flex flex-col h-full">
                      <div className="flex justify-between items-start mb-4">
                        <Badge variant="outline" className={`${getStatusColor(job.status)} font-medium border`}>
                          {formatStatus(job.status)}
                        </Badge>
                        <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-accent transition-colors" />
                      </div>
                      
                      <h3 className="text-xl font-bold text-slate-900 mb-6 group-hover:text-primary transition-colors line-clamp-2">
                        {job.address}
                      </h3>
                      
                      <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between text-sm text-slate-600 font-medium">
                        <div className="flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-slate-400" />
                          {job.lineItemCount} items
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-900">
                          <DollarSign className="w-4 h-4 text-slate-400" />
                          {formatMoney(job.totalBudgeted)}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
