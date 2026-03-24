import { useUsers } from "@/hooks/use-users";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Users, Loader2, Building2, Mail, Phone } from "lucide-react";
import { Link } from "wouter";
import { motion } from "framer-motion";

const ROLE_COLORS: Record<string, string> = {
  owner: "bg-purple-100 text-purple-800 border-purple-200",
  pm: "bg-blue-100 text-blue-800 border-blue-200",
  ops: "bg-amber-100 text-amber-800 border-amber-200",
  contractor: "bg-green-100 text-green-800 border-green-200",
};

export default function Team() {
  const { data: users, isLoading, error } = useUsers();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Team</h1>
            <p className="mt-2 text-slate-600">All user accounts in NeumannDraw.</p>
          </div>
          <Link href="/team/new">
            <Button className="w-full sm:w-auto shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5">
              <Plus className="w-4 h-4 mr-2" />
              Add Team Member
            </Button>
          </Link>
        </div>

        {isLoading ? (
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {users?.map((user, index) => (
              <motion.div
                key={user.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.04 }}
              >
                <Card className="border-slate-200 shadow-md h-full">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground font-bold text-lg shadow-sm flex-shrink-0">
                        {user.name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)}
                      </div>
                      <Badge
                        variant="outline"
                        className={`${ROLE_COLORS[user.role] ?? "bg-slate-100 text-slate-700"} font-medium border capitalize`}
                      >
                        {user.role}
                      </Badge>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 mb-1">{user.name}</h3>
                    {user.email && <p className="text-sm text-slate-500 mb-4 truncate">{user.email}</p>}

                    <div className="space-y-2 text-sm text-slate-600">
                      {user.companyName && (
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          <span className="truncate">{user.companyName}</span>
                        </div>
                      )}
                      {user.email && (
                        <div className="flex items-center gap-2">
                          <Mail className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          <span className="truncate">{user.email}</span>
                        </div>
                      )}
                      {user.phone && (
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          <span>{user.phone}</span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
