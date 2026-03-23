import { motion } from "framer-motion";
import { CheckCircle2, LayoutDashboard, FileText, Settings, Users, Hammer } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";

export default function Dashboard() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="h-full flex flex-col"
        >
          {/* Welcome Banner */}
          <div className="mb-8">
            <h1 className="text-3xl sm:text-4xl font-display font-bold text-slate-900 tracking-tight">
              Welcome back, {user?.name?.split(' ')[0] || 'User'}
            </h1>
            <p className="mt-2 text-lg text-slate-600">
              Here is an overview of your projects and financials.
            </p>
          </div>

          {/* Main Content Area */}
          <div className="flex-1 flex items-center justify-center mt-12 mb-24">
            <Card className="w-full max-w-2xl bg-white border-slate-200/60 shadow-xl shadow-slate-200 overflow-hidden relative">
              
              {/* Decorative top border */}
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-primary via-accent to-primary" />
              
              <CardContent className="p-10 sm:p-16 flex flex-col items-center text-center relative z-10">
                
                <div className="relative mb-8">
                  <div className="absolute inset-0 bg-accent/20 rounded-full animate-ping opacity-75 blur-xl" />
                  <div className="h-24 w-24 rounded-full bg-gradient-to-br from-green-400 to-green-600 flex items-center justify-center shadow-lg relative z-10 border-4 border-white">
                    <CheckCircle2 className="h-12 w-12 text-white" />
                  </div>
                </div>

                <h2 className="text-3xl font-display font-bold text-slate-900 mb-4">
                  NeumannDraw
                </h2>
                
                <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-1.5 text-sm font-medium text-slate-800 mb-8 shadow-sm">
                  Phase 1 Complete
                </div>

                <p className="text-lg text-slate-600 max-w-md mx-auto leading-relaxed">
                  Authentication and user provisioning have been successfully deployed. The foundation is ready for full project management capabilities in the next phase.
                </p>

                {/* Decorative UI elements for the background */}
                <div className="absolute -left-12 -bottom-12 opacity-[0.03] pointer-events-none">
                  <Hammer className="w-64 h-64" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Ghost UI showing future structure */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-auto opacity-40 grayscale pointer-events-none">
            {[
              { icon: LayoutDashboard, label: "Overview" },
              { icon: FileText, label: "Draw Requests" },
              { icon: Users, label: "Contractors" },
              { icon: Settings, label: "Settings" }
            ].map((item, i) => (
              <div key={i} className="flex flex-col items-center justify-center p-6 rounded-2xl border border-dashed border-slate-300 bg-transparent">
                <item.icon className="h-8 w-8 text-slate-400 mb-3" />
                <span className="text-sm font-medium text-slate-500">{item.label}</span>
              </div>
            ))}
          </div>

        </motion.div>
      </main>
    </div>
  );
}
