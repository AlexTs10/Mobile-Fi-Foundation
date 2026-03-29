import { useState } from "react";
import { useUsers, useDeleteUser } from "@/hooks/use-users";
import { useJobStatuses, useToggleJobStatus } from "@/hooks/use-job-statuses";
import { useAllTrades, useCreateTrade, useToggleTrade } from "@/hooks/use-trades";
import {
  useAllContractorSpecialties,
  useCreateContractorSpecialty,
  useToggleContractorSpecialty,
} from "@/hooks/use-contractor-specialties";
import {
  useAllRenovationTypes,
  useCreateRenovationType,
  useToggleRenovationType,
} from "@/hooks/use-renovation-types";
import { useAuth } from "@/hooks/use-auth";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Plus, Users, Loader2, Building2, Mail, Phone, Hammer, HardHat, Home, Search, Trash2, Briefcase } from "lucide-react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

const JOB_STATUSES = ["active", "under_contract", "under_renovation", "listed", "complete", "closed", "archived"] as const;
type JobStatus = typeof JOB_STATUSES[number];

const STATUS_CONFIG: Record<JobStatus, { label: string; color: string }> = {
  active:           { label: "Active",            color: "bg-green-100 text-green-800 border-green-200" },
  under_contract:   { label: "Under Contract",    color: "bg-blue-100 text-blue-800 border-blue-200" },
  under_renovation: { label: "Under Renovation",  color: "bg-amber-100 text-amber-800 border-amber-200" },
  listed:           { label: "Listed",            color: "bg-purple-100 text-purple-800 border-purple-200" },
  complete:         { label: "Complete",          color: "bg-teal-100 text-teal-800 border-teal-200" },
  closed:           { label: "Closed",            color: "bg-slate-100 text-slate-700 border-slate-200" },
  archived:         { label: "Archived",          color: "bg-slate-100 text-slate-500 border-slate-200" },
};

const ROLE_COLORS: Record<string, string> = {
  owner: "bg-purple-100 text-purple-800 border-purple-200",
  pm: "bg-blue-100 text-blue-800 border-blue-200",
  ops: "bg-amber-100 text-amber-800 border-amber-200",
  contractor: "bg-green-100 text-green-800 border-green-200",
};

type PageTab = "team" | "trades" | "specialties" | "renovation-types" | "jobs";

function TradesSettings() {
  const { data: trades, isLoading } = useAllTrades();
  const createTrade = useCreateTrade();
  const toggleTrade = useToggleTrade();
  const { toast } = useToast();
  const [newName, setNewName] = useState("");

  const activeTrades = (trades ?? []).filter((t) => t.active);
  const inactiveTrades = (trades ?? []).filter((t) => !t.active);

  const handleAdd = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    try {
      await createTrade.mutateAsync(trimmed);
      setNewName("");
      toast({ title: "Trade group added", description: `"${trimmed}" is now available in the SOW dropdown.` });
    } catch (err: unknown) {
      toast({
        title: "Failed to add trade",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  const handleToggle = async (id: number, active: boolean, name: string) => {
    try {
      await toggleTrade.mutateAsync({ id, active });
      toast({
        title: active ? "Trade activated" : "Trade deactivated",
        description: `"${name}" is now ${active ? "visible" : "hidden"} in the contractor dropdown.`,
      });
    } catch (err: unknown) {
      toast({
        title: "Failed to update trade",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin mr-3" />
        <p>Loading trades…</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* Add new trade */}
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Add New Trade Group</h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="e.g. Pest Control"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              className="flex-1"
            />
            <Button
              onClick={handleAdd}
              disabled={!newName.trim() || createTrade.isPending}
              className="flex-shrink-0"
            >
              {createTrade.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <><Plus className="w-4 h-4 mr-1.5" /> Add</>
              )}
            </Button>
          </div>
          <p className="text-xs text-slate-400 mt-2">
            Trade groups are used in the Statement of Work and change orders. Only active trade groups appear in dropdowns.
          </p>
        </CardContent>
      </Card>

      {/* Active trades */}
      <div>
        <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
          Active Trade Groups ({activeTrades.length})
        </h3>
        <div className="space-y-2">
          {activeTrades.map((trade) => (
            <div
              key={trade.id}
              className="flex items-center justify-between px-4 py-3 bg-white rounded-lg border border-slate-200 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <Hammer className="w-4 h-4 text-slate-400" />
                <span className="font-medium text-slate-800">{trade.name}</span>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="text-slate-400 hover:text-red-600 hover:bg-red-50 text-xs h-7"
                onClick={() => handleToggle(trade.id, false, trade.name)}
                disabled={toggleTrade.isPending}
              >
                Deactivate
              </Button>
            </div>
          ))}
          {activeTrades.length === 0 && (
            <p className="text-sm text-slate-400 py-4 text-center">No active trade groups. Add one above.</p>
          )}
        </div>
      </div>

      {/* Inactive trades */}
      {inactiveTrades.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">
            Deactivated Trade Groups ({inactiveTrades.length})
          </h3>
          <div className="space-y-2">
            {inactiveTrades.map((trade) => (
              <div
                key={trade.id}
                className="flex items-center justify-between px-4 py-3 bg-slate-50 rounded-lg border border-slate-200"
              >
                <div className="flex items-center gap-3">
                  <Hammer className="w-4 h-4 text-slate-300" />
                  <span className="text-slate-400 line-through">{trade.name}</span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-slate-400 hover:text-green-700 hover:bg-green-50 text-xs h-7"
                  onClick={() => handleToggle(trade.id, true, trade.name)}
                  disabled={toggleTrade.isPending}
                >
                  Reactivate
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ContractorSpecialtiesSettings() {
  const { data: specialties, isLoading } = useAllContractorSpecialties();
  const createSpecialty = useCreateContractorSpecialty();
  const toggleSpecialty = useToggleContractorSpecialty();
  const { toast } = useToast();
  const [newName, setNewName] = useState("");

  const activeSpecialties = (specialties ?? []).filter((s) => s.active);
  const inactiveSpecialties = (specialties ?? []).filter((s) => !s.active);

  const handleAdd = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    try {
      await createSpecialty.mutateAsync(trimmed);
      setNewName("");
      toast({ title: "Specialty added", description: `"${trimmed}" is now available for contractors to select.` });
    } catch (err: unknown) {
      toast({
        title: "Failed to add specialty",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  const handleToggle = async (id: number, active: boolean, name: string) => {
    try {
      await toggleSpecialty.mutateAsync({ id, active });
      toast({
        title: active ? "Specialty activated" : "Specialty deactivated",
        description: `"${name}" is now ${active ? "visible" : "hidden"} on the registration form.`,
      });
    } catch (err: unknown) {
      toast({
        title: "Failed to update specialty",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin mr-3" />
        <p>Loading specialties…</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Add New Specialty</h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="e.g. Drywall Installer"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              className="flex-1"
            />
            <Button
              onClick={handleAdd}
              disabled={!newName.trim() || createSpecialty.isPending}
              className="flex-shrink-0"
            >
              {createSpecialty.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <><Plus className="w-4 h-4 mr-1.5" /> Add</>
              )}
            </Button>
          </div>
          <p className="text-xs text-slate-400 mt-2">
            Specialties appear in the contractor registration dropdown.
          </p>
        </CardContent>
      </Card>

      <div>
        <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
          Active Specialties ({activeSpecialties.length})
        </h3>
        <div className="space-y-2">
          {activeSpecialties.map((specialty) => (
            <div
              key={specialty.id}
              className="flex items-center justify-between px-4 py-3 bg-white rounded-lg border border-slate-200 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <HardHat className="w-4 h-4 text-slate-400" />
                <span className="font-medium text-slate-800">{specialty.name}</span>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="text-slate-400 hover:text-red-600 hover:bg-red-50 text-xs h-7"
                onClick={() => handleToggle(specialty.id, false, specialty.name)}
                disabled={toggleSpecialty.isPending}
              >
                Deactivate
              </Button>
            </div>
          ))}
          {activeSpecialties.length === 0 && (
            <p className="text-sm text-slate-400 py-4 text-center">No active specialties.</p>
          )}
        </div>
      </div>

      {inactiveSpecialties.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">
            Deactivated Specialties ({inactiveSpecialties.length})
          </h3>
          <div className="space-y-2">
            {inactiveSpecialties.map((specialty) => (
              <div
                key={specialty.id}
                className="flex items-center justify-between px-4 py-3 bg-slate-50 rounded-lg border border-slate-200"
              >
                <div className="flex items-center gap-3">
                  <HardHat className="w-4 h-4 text-slate-300" />
                  <span className="text-slate-400 line-through">{specialty.name}</span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-slate-400 hover:text-green-700 hover:bg-green-50 text-xs h-7"
                  onClick={() => handleToggle(specialty.id, true, specialty.name)}
                  disabled={toggleSpecialty.isPending}
                >
                  Reactivate
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RenovationTypesSettings() {
  const { data: renovationTypes, isLoading } = useAllRenovationTypes();
  const createRenovationType = useCreateRenovationType();
  const toggleRenovationType = useToggleRenovationType();
  const { toast } = useToast();
  const [newName, setNewName] = useState("");

  const activeTypes = (renovationTypes ?? []).filter((t) => t.active);
  const inactiveTypes = (renovationTypes ?? []).filter((t) => !t.active);

  const handleAdd = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    try {
      await createRenovationType.mutateAsync(trimmed);
      setNewName("");
      toast({ title: "Renovation type added", description: `"${trimmed}" is now available when creating projects.` });
    } catch (err: unknown) {
      toast({
        title: "Failed to add renovation type",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  const handleToggle = async (id: number, active: boolean, name: string) => {
    try {
      await toggleRenovationType.mutateAsync({ id, active });
      toast({
        title: active ? "Renovation type activated" : "Renovation type deactivated",
        description: `"${name}" is now ${active ? "visible" : "hidden"} in the project creation dropdown.`,
      });
    } catch (err: unknown) {
      toast({
        title: "Failed to update renovation type",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin mr-3" />
        <p>Loading renovation types…</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Add New Renovation Type</h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="e.g. Basement Finishing"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              className="flex-1"
            />
            <Button
              onClick={handleAdd}
              disabled={!newName.trim() || createRenovationType.isPending}
              className="flex-shrink-0"
            >
              {createRenovationType.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <><Plus className="w-4 h-4 mr-1.5" /> Add</>
              )}
            </Button>
          </div>
          <p className="text-xs text-slate-400 mt-2">
            Renovation types appear in the project creation dropdown.
          </p>
        </CardContent>
      </Card>

      <div>
        <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
          Active Renovation Types ({activeTypes.length})
        </h3>
        <div className="space-y-2">
          {activeTypes.map((type) => (
            <div
              key={type.id}
              className="flex items-center justify-between px-4 py-3 bg-white rounded-lg border border-slate-200 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <Home className="w-4 h-4 text-slate-400" />
                <span className="font-medium text-slate-800">{type.name}</span>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="text-slate-400 hover:text-red-600 hover:bg-red-50 text-xs h-7"
                onClick={() => handleToggle(type.id, false, type.name)}
                disabled={toggleRenovationType.isPending}
              >
                Deactivate
              </Button>
            </div>
          ))}
          {activeTypes.length === 0 && (
            <p className="text-sm text-slate-400 py-4 text-center">No active renovation types.</p>
          )}
        </div>
      </div>

      {inactiveTypes.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">
            Deactivated Renovation Types ({inactiveTypes.length})
          </h3>
          <div className="space-y-2">
            {inactiveTypes.map((type) => (
              <div
                key={type.id}
                className="flex items-center justify-between px-4 py-3 bg-slate-50 rounded-lg border border-slate-200"
              >
                <div className="flex items-center gap-3">
                  <Home className="w-4 h-4 text-slate-300" />
                  <span className="text-slate-400 line-through">{type.name}</span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-slate-400 hover:text-green-700 hover:bg-green-50 text-xs h-7"
                  onClick={() => handleToggle(type.id, true, type.name)}
                  disabled={toggleRenovationType.isPending}
                >
                  Reactivate
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function JobStatusesSettings() {
  const { data: statuses, isLoading } = useJobStatuses(true);
  const toggleStatus = useToggleJobStatus();
  const { toast } = useToast();

  const activeStatuses = (statuses ?? []).filter((s) => s.active);
  const inactiveStatuses = (statuses ?? []).filter((s) => !s.active);

  const handleToggle = async (id: number, active: boolean, label: string) => {
    try {
      await toggleStatus.mutateAsync({ id, active });
      toast({
        title: active ? "Status activated" : "Status deactivated",
        description: `"${label}" is now ${active ? "visible" : "hidden"} in the status dropdown.`,
      });
    } catch (err: unknown) {
      toast({
        title: "Failed to update status",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin mr-3" />
        <p>Loading job statuses…</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
          Active Statuses ({activeStatuses.length})
        </h3>
        <div className="space-y-2">
          {activeStatuses.map((status) => (
            <div
              key={status.id}
              className="flex items-center justify-between px-4 py-3 bg-white rounded-lg border border-slate-200 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <div className={`w-2.5 h-2.5 rounded-full ${STATUS_CONFIG[status.name as JobStatus]?.color?.match(/bg-\S+/)?.[0] ?? "bg-slate-400"}`} />
                <span className="font-medium text-slate-800">{status.label}</span>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="text-slate-400 hover:text-red-600 hover:bg-red-50 text-xs h-7"
                onClick={() => handleToggle(status.id, false, status.label)}
                disabled={toggleStatus.isPending}
              >
                Deactivate
              </Button>
            </div>
          ))}
          {activeStatuses.length === 0 && (
            <p className="text-sm text-slate-400 py-4 text-center">No active statuses.</p>
          )}
        </div>
      </div>

      {inactiveStatuses.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">
            Deactivated Statuses ({inactiveStatuses.length})
          </h3>
          <div className="space-y-2">
            {inactiveStatuses.map((status) => (
              <div
                key={status.id}
                className="flex items-center justify-between px-4 py-3 bg-slate-50 rounded-lg border border-slate-200"
              >
                <div className="flex items-center gap-3">
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-200" />
                  <span className="text-slate-400 line-through">{status.label}</span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-slate-400 hover:text-green-700 hover:bg-green-50 text-xs h-7"
                  onClick={() => handleToggle(status.id, true, status.label)}
                  disabled={toggleStatus.isPending}
                >
                  Reactivate
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Team() {
  const { user } = useAuth();
  const { data: users, isLoading, error } = useUsers();
  const deleteUser = useDeleteUser();
  const { toast } = useToast();
  const [tab, setTab] = useState<PageTab>("team");
  const [search, setSearch] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: number; name: string } | null>(null);

  const canManageTrades = user?.role === "pm" || user?.role === "owner";
  const canManageSpecialties = user?.role === "pm" || user?.role === "owner" || user?.role === "ops";
  const canManageRenovationTypes = user?.role === "pm" || user?.role === "owner";
  const showAdminTabs = canManageTrades || canManageSpecialties || canManageRenovationTypes;
  const isOwner = user?.role === "owner";

  const filteredUsers = (users ?? []).filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      (u.email ?? "").toLowerCase().includes(q) ||
      (u.companyName ?? "").toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await deleteUser.mutateAsync(deleteConfirm.id);
      toast({ title: "Team member removed", description: `${deleteConfirm.name} has been deleted.` });
      setDeleteConfirm(null);
    } catch (err: unknown) {
      toast({
        title: "Failed to delete",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">
              {tab === "team"
                ? "Team Members"
                : tab === "trades"
                ? "Trade Groups"
                : tab === "specialties"
                ? "Specialties"
                : tab === "jobs"
                ? "Job Statuses"
                : "Project Types"}
            </h1>
            <p className="mt-2 text-slate-600">
              {tab === "team"
                ? "All user accounts in NeumannDraw."
                : tab === "trades"
                ? "Manage available trades for change order requests."
                : tab === "specialties"
                ? "Manage contractor specialty options on the registration form."
                : tab === "jobs"
                ? "Choose which statuses are available in the job status dropdown."
                : "Manage project type options available when creating jobs."}
            </p>
          </div>
        </div>

        {/* Tabs */}
        {showAdminTabs && (
          <div className="overflow-x-auto mb-8 border-b border-slate-200">
            <div className="flex gap-1 min-w-max md:min-w-0">
              <button
                onClick={() => setTab("team")}
                className={`flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors -mb-px whitespace-nowrap ${
                  tab === "team"
                    ? "border-primary text-primary"
                    : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                <Users className="w-4 h-4" />
                <span className="hidden sm:inline">Team Members</span>
                <span className="sm:hidden">Team</span>
              </button>
              {canManageTrades && (
                <button
                  onClick={() => setTab("trades")}
                  className={`flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors -mb-px whitespace-nowrap ${
                    tab === "trades"
                      ? "border-primary text-primary"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <Hammer className="w-4 h-4" />
                  <span className="hidden sm:inline">Trade Groups</span>
                </button>
              )}
              {canManageSpecialties && (
                <button
                  onClick={() => setTab("specialties")}
                  className={`flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors -mb-px whitespace-nowrap ${
                    tab === "specialties"
                      ? "border-primary text-primary"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <HardHat className="w-4 h-4" />
                  <span className="hidden sm:inline">Specialties</span>
                </button>
              )}
              {canManageRenovationTypes && (
                <button
                  onClick={() => setTab("renovation-types")}
                  className={`flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors -mb-px whitespace-nowrap ${
                    tab === "renovation-types"
                      ? "border-primary text-primary"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span className="hidden sm:inline">Project Types</span>
                </button>
              )}
              {(canManageTrades || isOwner) && (
                <button
                  onClick={() => setTab("jobs")}
                  className={`flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors -mb-px whitespace-nowrap ${
                    tab === "jobs"
                      ? "border-primary text-primary"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <Briefcase className="w-4 h-4" />
                  <span className="hidden sm:inline">Job Statuses</span>
                  <span className="sm:hidden">Jobs</span>
                </button>
              )}
            </div>
          </div>
        )}

        {tab === "jobs" ? (
          <JobStatusesSettings />
        ) : tab === "renovation-types" ? (
          <RenovationTypesSettings />
        ) : tab === "specialties" ? (
          <ContractorSpecialtiesSettings />
        ) : tab === "trades" ? (
          <TradesSettings />
        ) : isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
            <p>Loading team...</p>
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-center">
            Failed to load team members. Please try again later.
          </div>
        ) : users?.length === 0 ? (
          <Card className="border-dashed border-2 border-slate-300 bg-transparent shadow-none">
            <CardContent className="flex flex-col items-center justify-center py-20 text-center">
              <Users className="w-12 h-12 text-slate-300 mb-4" />
              <h3 className="text-xl font-bold text-slate-900 mb-2">No team members</h3>
              <p className="text-slate-500 mb-6">Add your first team member to get started.</p>
              <Link href="/team/new">
                <Button>Add Team Member</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Add Team Member button and Search bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div className="relative flex-1 sm:flex-none">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                <Input
                  placeholder="Search by name, email, role…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Link href="/team/new">
                <Button className="w-full sm:w-auto shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Team Member
                </Button>
              </Link>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center text-slate-500">
                <Users className="w-10 h-10 text-slate-300 mb-3" />
                <p className="text-sm">No team members match your search.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredUsers.map((member, index) => (
                  <motion.div
                    key={member.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: index * 0.04 }}
                  >
                    <Card className="border-slate-200 shadow-md h-full">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground font-bold text-lg shadow-sm flex-shrink-0">
                            {member.name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2)}
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className={`${ROLE_COLORS[member.role] ?? "bg-slate-100 text-slate-700"} font-medium border capitalize`}
                            >
                              {member.role}
                            </Badge>
                            {isOwner && member.id !== user?.id && (
                              <button
                                onClick={() => setDeleteConfirm({ id: member.id, name: member.name })}
                                className="p-1.5 rounded-md text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors"
                                title="Remove team member"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <h3 className="text-lg font-bold text-slate-900 mb-1">{member.name}</h3>
                        {member.email && <p className="text-sm text-slate-500 mb-4 truncate">{member.email}</p>}

                        <div className="space-y-2 text-sm text-slate-600">
                          {member.companyName && (
                            <div className="flex items-center gap-2">
                              <Building2 className="w-4 h-4 text-slate-400 flex-shrink-0" />
                              <span className="truncate">{member.companyName}</span>
                            </div>
                          )}
                          {member.email && (
                            <div className="flex items-center gap-2">
                              <Mail className="w-4 h-4 text-slate-400 flex-shrink-0" />
                              <span className="truncate">{member.email}</span>
                            </div>
                          )}
                          {member.phone && (
                            <div className="flex items-center gap-2">
                              <Phone className="w-4 h-4 text-slate-400 flex-shrink-0" />
                              <span>{member.phone}</span>
                            </div>
                          )}
                          {member.role === "contractor" && member.tradeSpecialty && (
                            <div className="flex items-center gap-2">
                              <HardHat className="w-4 h-4 text-slate-400 flex-shrink-0" />
                              <span className="truncate">{member.tradeSpecialty}</span>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </div>
            )}

            {/* Delete confirmation dialog */}
            <Dialog open={!!deleteConfirm} onOpenChange={(open) => { if (!open) setDeleteConfirm(null); }}>
              <DialogContent className="max-w-sm">
                <DialogHeader>
                  <DialogTitle>Remove Team Member</DialogTitle>
                  <DialogDescription>
                    Are you sure you want to permanently delete <strong>{deleteConfirm?.name}</strong>? This action cannot be undone.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setDeleteConfirm(null)} disabled={deleteUser.isPending}>
                    Cancel
                  </Button>
                  <Button variant="destructive" onClick={handleDelete} disabled={deleteUser.isPending}>
                    {deleteUser.isPending ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Deleting…</>
                    ) : (
                      <><Trash2 className="w-4 h-4 mr-2" /> Delete</>
                    )}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </main>
    </div>
  );
}
