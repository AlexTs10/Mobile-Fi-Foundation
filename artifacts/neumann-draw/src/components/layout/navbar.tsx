import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import {
  HardHat, LogOut, Menu, Briefcase, Users, ClipboardList, RefreshCw, TrendingUp,
  FileText, BarChart3, LayoutTemplate, CreditCard, Settings, UserCircle,
  ClipboardCheck, Home, Check, ChevronDown,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";

const APPS = [
  {
    id: "neumann-draw",
    name: "NeumannDraw",
    description: "Construction payment management",
    icon: HardHat,
    color: "bg-primary",
    active: true,
  },
  {
    id: "neumann-sop",
    name: "NeumannSOP",
    description: "Standard operating procedures",
    icon: ClipboardCheck,
    color: "bg-emerald-600",
    active: false,
  },
  {
    id: "flipify",
    name: "Flipify",
    description: "Property flip tracking & analysis",
    icon: Home,
    color: "bg-violet-600",
    active: false,
  },
];

export function Navbar() {
  const { user, logout } = useAuth();
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [appSwitcherOpen, setAppSwitcherOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const appSwitcherRef = useRef<HTMLDivElement>(null);

  const initials = user?.name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "U";

  const isContractor = user?.role === "contractor";
  const isOwner = user?.role === "owner";
  const isManager = !isContractor;

  const navLinkClass = (active: boolean) =>
    `w-full justify-start ${active ? "bg-secondary text-secondary-foreground" : ""}`;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
      if (appSwitcherRef.current && !appSwitcherRef.current.contains(event.target as Node)) {
        setAppSwitcherOpen(false);
      }
    }
    if (userMenuOpen || appSwitcherOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [userMenuOpen, appSwitcherOpen]);

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-md transition-all shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">

        {/* Logo & App Switcher */}
        <div className="flex items-center gap-6">
          <div className="relative" ref={appSwitcherRef}>
            <button
              onClick={() => setAppSwitcherOpen((v) => !v)}
              className="flex items-center gap-2 transition-transform hover:scale-105 focus:outline-none group"
            >
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm transition-shadow ${appSwitcherOpen ? "shadow-md ring-2 ring-primary/30" : ""}`}>
                <HardHat className="h-5 w-5" />
              </div>
              <span className="hidden sm:inline-block text-xl font-display font-bold tracking-tight text-foreground">
                NeumannDraw
              </span>
              <ChevronDown className={`hidden sm:block w-3.5 h-3.5 text-muted-foreground transition-transform duration-200 ${appSwitcherOpen ? "rotate-180" : ""}`} />
            </button>

            <AnimatePresence>
              {appSwitcherOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: -8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: -8 }}
                  transition={{ type: "spring", stiffness: 380, damping: 28 }}
                  style={{ transformOrigin: "top left" }}
                  className="absolute left-0 top-full mt-3 w-72 rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60 z-50 overflow-hidden"
                >
                  {/* Header */}
                  <div className="px-4 pt-4 pb-2">
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Neumann Suite</p>
                  </div>

                  {/* App Grid */}
                  <div className="px-3 pb-3 grid grid-cols-1 gap-1">
                    {APPS.map((app) => {
                      const Icon = app.icon;
                      return (
                        <button
                          key={app.id}
                          onClick={() => setAppSwitcherOpen(false)}
                          className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left transition-all
                            ${app.active
                              ? "bg-slate-900 text-white"
                              : "hover:bg-slate-50 text-slate-800"
                            }`}
                        >
                          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${app.active ? "bg-white/15" : app.color} text-white flex-shrink-0 shadow-sm`}>
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`text-sm font-semibold leading-none ${app.active ? "text-white" : "text-slate-900"}`}>
                                {app.name}
                              </span>
                              {app.active && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-white/20 text-white/90">
                                  <Check className="w-2.5 h-2.5" />
                                  Current
                                </span>
                              )}
                            </div>
                            <p className={`text-xs mt-0.5 truncate ${app.active ? "text-white/60" : "text-slate-500"}`}>
                              {app.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Main Navigation */}
          {user && (
            <nav className="hidden md:flex gap-1 ml-4">
              {!isContractor && (
                <Link href="/jobs">
                  <Button variant={location.startsWith("/jobs") ? "secondary" : "ghost"} size="sm" className="font-medium">
                    <Briefcase className="w-4 h-4 mr-2" />
                    Jobs
                  </Button>
                </Link>
              )}

              {isContractor && (
                <>
                  <Link href="/contractor-payment-request">
                    <Button variant={location.startsWith("/contractor-payment-request") ? "secondary" : "ghost"} size="sm" className="font-medium">
                      <CreditCard className="w-4 h-4 mr-2" />
                      Request Payment
                    </Button>
                  </Link>
                  <Link href="/draw-requests">
                    <Button variant={location.startsWith("/draw-requests") ? "secondary" : "ghost"} size="sm" className="font-medium">
                      <ClipboardList className="w-4 h-4 mr-2" />
                      My Requests
                    </Button>
                  </Link>
                  <Link href="/contractor-profile">
                    <Button variant={location.startsWith("/contractor-profile") ? "secondary" : "ghost"} size="sm" className="font-medium">
                      <UserCircle className="w-4 h-4 mr-2" />
                      Profile
                    </Button>
                  </Link>
                </>
              )}

              {isManager && (
                <>
                  <Link href="/draw-requests">
                    <Button variant={location.startsWith("/draw-requests") ? "secondary" : "ghost"} size="sm" className="font-medium">
                      <FileText className="w-4 h-4 mr-2" />
                      Payment Requests
                    </Button>
                  </Link>
                  <Link href="/change-orders">
                    <Button variant={location.startsWith("/change-orders") ? "secondary" : "ghost"} size="sm" className="font-medium">
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Change Orders
                    </Button>
                  </Link>
                  <Link href="/budget-tracker">
                    <Button variant={location.startsWith("/budget-tracker") ? "secondary" : "ghost"} size="sm" className="font-medium">
                      <TrendingUp className="w-4 h-4 mr-2" />
                      Budget
                    </Button>
                  </Link>
                  <Link href="/analytics">
                    <Button variant={location.startsWith("/analytics") ? "secondary" : "ghost"} size="sm" className="font-medium">
                      <BarChart3 className="w-4 h-4 mr-2" />
                      Analytics
                    </Button>
                  </Link>
                  <Link href="/templates">
                    <Button variant={location.startsWith("/templates") ? "secondary" : "ghost"} size="sm" className="font-medium">
                      <LayoutTemplate className="w-4 h-4 mr-2" />
                      Templates
                    </Button>
                  </Link>
                </>
              )}

              {isOwner && (
                <Link href="/team">
                  <Button variant={location.startsWith("/team") ? "secondary" : "ghost"} size="sm" className="font-medium">
                    <Users className="w-4 h-4 mr-2" />
                    Team
                  </Button>
                </Link>
              )}
            </nav>
          )}
        </div>

        {/* User Info & Actions */}
        <div className="flex items-center gap-4">
          {user && (
            <div className="hidden md:flex items-center gap-3 mr-2 relative" ref={userMenuRef}>
              <button
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-3 hover:opacity-80 transition-opacity cursor-pointer"
              >
                <div className="flex flex-col items-end">
                  <span className="text-sm font-semibold leading-none text-foreground">{user.name}</span>
                  <span className="text-xs text-muted-foreground capitalize mt-1 px-2 py-0.5 rounded-full bg-secondary font-medium">
                    {user.role}
                  </span>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-foreground font-bold shadow-md">
                  {initials}
                </div>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-48 bg-background border border-slate-200 rounded-lg shadow-lg z-50">
                  <Button
                    variant="ghost"
                    className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    Logout
                  </Button>
                </div>
              )}
            </div>
          )}

          {user && (
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileOpen((v) => !v)}
            >
              <Menu className="h-5 w-5" />
            </Button>
          )}
        </div>
      </div>

      {user && mobileOpen && (
        <div className="md:hidden border-t bg-background px-4 py-3 space-y-2">
          {/* Logged-in user info */}
          <div className="flex items-center gap-3 px-2 py-3 mb-1 border-b border-slate-100">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-foreground font-bold shadow-md shrink-0">
              {initials}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-foreground truncate">{user.name}</span>
              <span className="text-xs text-muted-foreground capitalize mt-0.5 inline-block px-2 py-0.5 rounded-full bg-secondary font-medium w-fit">
                {user.role}
              </span>
            </div>
          </div>

          {!isContractor && (
            <Link href="/jobs" onClick={() => setMobileOpen(false)}>
              <Button variant="ghost" className={navLinkClass(location.startsWith("/jobs"))}>
                <Briefcase className="w-4 h-4 mr-2" />
                Jobs
              </Button>
            </Link>
          )}

          {isContractor && (
            <>
              <Link href="/contractor-payment-request" onClick={() => setMobileOpen(false)}>
                <Button variant="ghost" className={navLinkClass(location.startsWith("/contractor-payment-request"))}>
                  <CreditCard className="w-4 h-4 mr-2" />
                  Request Payment
                </Button>
              </Link>
              <Link href="/draw-requests" onClick={() => setMobileOpen(false)}>
                <Button variant="ghost" className={navLinkClass(location.startsWith("/draw-requests"))}>
                  <ClipboardList className="w-4 h-4 mr-2" />
                  My Requests
                </Button>
              </Link>
              <Link href="/contractor-profile" onClick={() => setMobileOpen(false)}>
                <Button variant="ghost" className={navLinkClass(location.startsWith("/contractor-profile"))}>
                  <UserCircle className="w-4 h-4 mr-2" />
                  Profile
                </Button>
              </Link>
            </>
          )}

          {isManager && (
            <>
              <Link href="/draw-requests" onClick={() => setMobileOpen(false)}>
                <Button variant="ghost" className={navLinkClass(location.startsWith("/draw-requests"))}>
                  <FileText className="w-4 h-4 mr-2" />
                  Payment Requests
                </Button>
              </Link>
              <Link href="/change-orders" onClick={() => setMobileOpen(false)}>
                <Button variant="ghost" className={navLinkClass(location.startsWith("/change-orders"))}>
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Change Orders
                </Button>
              </Link>
              <Link href="/budget-tracker" onClick={() => setMobileOpen(false)}>
                <Button variant="ghost" className={navLinkClass(location.startsWith("/budget-tracker"))}>
                  <TrendingUp className="w-4 h-4 mr-2" />
                  Budget
                </Button>
              </Link>
              <Link href="/analytics" onClick={() => setMobileOpen(false)}>
                <Button variant="ghost" className={navLinkClass(location.startsWith("/analytics"))}>
                  <BarChart3 className="w-4 h-4 mr-2" />
                  Analytics
                </Button>
              </Link>
              <Link href="/templates" onClick={() => setMobileOpen(false)}>
                <Button variant="ghost" className={navLinkClass(location.startsWith("/templates"))}>
                  <LayoutTemplate className="w-4 h-4 mr-2" />
                  Templates
                </Button>
              </Link>
            </>
          )}

          {isOwner && (
            <Link href="/team" onClick={() => setMobileOpen(false)}>
              <Button variant="ghost" className={navLinkClass(location.startsWith("/team"))}>
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </Button>
            </Link>
          )}

          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => {
              setMobileOpen(false);
              logout();
            }}
          >
            <LogOut className="h-4 w-4 mr-2" />
            Logout
          </Button>
        </div>
      )}
    </header>
  );
}
