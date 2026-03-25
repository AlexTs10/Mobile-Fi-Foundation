import { useState, useEffect } from "react";
import { useJobs, useUpdateJobStatus, useDeleteJob } from "@/hooks/use-jobs";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Plus, Briefcase, Loader2, FileText, DollarSign, Trash2, CreditCard, Calendar, FolderPlus, FileSpreadsheet, UserPlus } from "lucide-react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { toast } from "@/hooks/use-toast";

type JobStatus = "active" | "complete" | "under_contract" | "under_renovation" | "listed" | "closed" | "archived";

const ALL_STATUSES: JobStatus[] = ["under_contract", "under_renovation", "listed", "closed", "archived", "active", "complete"];

const STATUS_CONFIG: Record<JobStatus, { label: string; color: string }> = {
  under_contract:  { label: "Under Contract",  color: "bg-yellow-100 text-yellow-800 border-yellow-200" },
  under_renovation:{ label: "Under Renovation", color: "bg-blue-100 text-blue-800 border-blue-200" },
  listed:          { label: "Listed",           color: "bg-purple-100 text-purple-800 border-purple-200" },
  closed:          { label: "Closed",           color: "bg-green-100 text-green-800 border-green-200" },
  archived:        { label: "Archived",         color: "bg-slate-100 text-slate-600 border-slate-200" },
  active:          { label: "Active",           color: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  complete:        { label: "Complete",         color: "bg-slate-100 text-slate-800 border-slate-200" },
};

const DEFAULT_VISIBLE: JobStatus[] = ["under_contract", "under_renovation", "listed", "closed", "active", "complete"];

const formatMoney = (amount: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);

export default function JobsList() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const { data: jobs, isLoading, error } = useJobs();
  const updateStatus = useUpdateJobStatus();
  const deleteJob = useDeleteJob();
  const isContractor = user?.role === "contractor";

  useEffect(() => {
    if (isContractor) navigate("/contractor-payment-request");
  }, [isContractor]);

  const isPrivileged = user?.role === "pm" || user?.role === "owner" || user?.role === "ops";
  const isOwner = user?.role === "owner";

  const [visibleStatuses, setVisibleStatuses] = useState<Set<JobStatus>>(new Set(DEFAULT_VISIBLE));
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; address: string } | null>(null);
  const [pendingStatusChange, setPendingStatusChange] = useState<{ id: number; address: string; status: string } | null>(null);
  const [milestoneDate, setMilestoneDate] = useState(new Date().toISOString().slice(0, 10));

  const toggleStatus = (s: JobStatus) => {
    setVisibleStatuses(prev => {
      const next = new Set(prev);
      if (next.has(s)) { next.delete(s); } else { next.add(s); }
      return next;
    });
  };

  const filteredJobs = jobs?.filter(j => visibleStatuses.has(j.status as JobStatus));

  const confirmStatusChange = async () => {
    if (!pendingStatusChange) return;
    try {
      await updateStatus.mutateAsync({ id: pendingStatusChange.id, status: pendingStatusChange.status, stageDate: milestoneDate });
      toast({ title: "Status updated" });
    } catch (err: unknown) {
      toast({ title: "Failed to update status", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    } finally {
      setPendingStatusChange(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await deleteJob.mutateAsync(deleteTarget.id);
      toast({ title: "Job deleted" });
      setDeleteTarget(null);
    } catch (err: unknown) {
      toast({ title: "Failed to delete job", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
              {user?.role === "contractor" ? "My Jobs" : "Jobs Directory"}
            </h1>
            <p className="mt-2 text-slate-600">Manage your construction projects and line items.</p>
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

        {isPrivileged && (
          <div className="flex flex-wrap gap-2 mb-6">
            {ALL_STATUSES.map(s => {
              const cfg = STATUS_CONFIG[s];
              const active = visibleStatuses.has(s);
              return (
                <button
                  key={s}
                  onClick={() => toggleStatus(s)}
                  className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-all ${
                    active
                      ? `${cfg.color} shadow-sm`
                      : "bg-white text-slate-400 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
        )}

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
            <p>Loading projects...</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
            Failed to load jobs. Please try again later.
          </div>
        ) : filteredJobs?.length === 0 ? (
          isContractor ? (
            <Card className="border-primary/20 bg-primary/5 shadow-md">
              <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                <div className="w-16 h-16 bg-primary rounded-full flex items-center justify-center mb-4 shadow-lg">
                  <CreditCard className="w-8 h-8 text-primary-foreground" />
                </div>
                <h3 className="text-2xl font-bold text-slate-900 mb-2">Request Payment</h3>
                <p className="text-slate-600 max-w-sm mb-6">
                  Submit a payment request even if you haven't been assigned to a job yet.
                </p>
                <Link href="/contractor-portal">
                  <Button size="lg" className="px-8 font-semibold shadow-lg">
                    <CreditCard className="w-4 h-4 mr-2" />
                    Request Payment
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-dashed border-2 border-slate-300 bg-transparent shadow-none">
              <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                  <Briefcase className="w-8 h-8 text-slate-400" />
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-2">No jobs found</h3>
                <p className="text-slate-500 max-w-sm mb-6">
                  {isPrivileged
                    ? jobs?.length === 0
                      ? "Get started by creating your first construction job."
                      : "No jobs match the selected status filters."
                    : "You haven't been assigned to any jobs yet."}
                </p>
                {isPrivileged && jobs?.length === 0 && (
                  <Link href="/jobs/new">
                    <Button>Create your first job</Button>
                  </Link>
                )}
              </CardContent>
            </Card>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredJobs?.map((job, index) => {
              const cfg = STATUS_CONFIG[job.status as JobStatus] ?? { label: job.status, color: "bg-slate-100 text-slate-800 border-slate-200" };
              return (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: index * 0.05 }}
                  key={job.id}
                >
                  <Card className="h-full border-slate-200 shadow-md flex flex-col">
                    <CardContent className="p-6 flex flex-col h-full">
                      <div className="flex justify-between items-start mb-4">
                        {isPrivileged ? (
                          <Select
                            value={job.status}
                            onValueChange={(val) => {
                              if (val === job.status) return;
                              setMilestoneDate(new Date().toISOString().slice(0, 10));
                              setPendingStatusChange({ id: job.id, address: job.address, status: val });
                            }}
                          >
                            <SelectTrigger
                              className={`h-auto py-0.5 px-2 text-xs font-medium border rounded-full w-auto gap-1 ${cfg.color}`}
                              style={{ boxShadow: "none" }}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ALL_STATUSES.map(s => (
                                <SelectItem key={s} value={s}>
                                  {STATUS_CONFIG[s].label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline" className={`${cfg.color} font-medium border`}>
                            {cfg.label}
                          </Badge>
                        )}

                        {isOwner && (
                          <button
                            onClick={() => setDeleteTarget({ id: job.id, address: job.address })}
                            className="p-1 text-slate-400 hover:text-red-500 transition-colors rounded"
                            title="Delete job"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <Link href={`/jobs/${job.id}/line-items/new`}>
                        <h3 className="text-xl font-bold text-slate-900 mb-4 line-clamp-2 hover:text-primary transition-colors cursor-pointer">
                          {job.address}
                        </h3>
                      </Link>

                      <div className="flex items-center justify-between text-sm text-slate-600 font-medium mb-4">
                        <div className="flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-slate-400" />
                          {job.lineItemCount} items
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-900">
                          <DollarSign className="w-4 h-4 text-slate-400" />
                          {formatMoney(job.totalBudgeted)}
                        </div>
                      </div>

                      {isPrivileged && (
                        <div className="mt-auto pt-4 border-t border-slate-100 flex flex-wrap gap-2">
                          <Link href={`/jobs/${job.id}/line-items/new`} onClick={e => e.stopPropagation()}>
                            <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:border-primary hover:text-primary transition-colors">
                              <FolderPlus className="w-3.5 h-3.5" />
                              Add Line Item
                            </button>
                          </Link>
                          <Link href={`/jobs/${job.id}/import`} onClick={e => e.stopPropagation()}>
                            <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:border-primary hover:text-primary transition-colors">
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              CSV Import
                            </button>
                          </Link>
                          <Link href={`/jobs/${job.id}/invite`} onClick={e => e.stopPropagation()}>
                            <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:border-primary hover:text-primary transition-colors">
                              <UserPlus className="w-3.5 h-3.5" />
                              Invite
                            </button>
                          </Link>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      {/* Milestone date dialog */}
      <Dialog open={!!pendingStatusChange} onOpenChange={open => { if (!open) setPendingStatusChange(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary" />
              Record Stage Date
            </DialogTitle>
            <DialogDescription>
              When did <strong>{pendingStatusChange?.address}</strong> transition to{" "}
              <strong>{STATUS_CONFIG[pendingStatusChange?.status as JobStatus]?.label ?? pendingStatusChange?.status}</strong>?
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Label className="text-sm font-medium mb-2 block">Stage Date</Label>
            <Input
              type="date"
              value={milestoneDate}
              onChange={e => setMilestoneDate(e.target.value)}
              className="h-10"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingStatusChange(null)} disabled={updateStatus.isPending}>
              Cancel
            </Button>
            <Button onClick={confirmStatusChange} disabled={updateStatus.isPending || !milestoneDate}>
              {updateStatus.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete job?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>{deleteTarget?.address}</strong> and all associated data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleDeleteConfirm}
              disabled={deleteJob.isPending}
            >
              {deleteJob.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
