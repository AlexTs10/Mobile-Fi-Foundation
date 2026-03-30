import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { HardHat, LogOut, Menu, Briefcase, Users, ClipboardList, RefreshCw, TrendingUp, FileText, BarChart3, LayoutTemplate, CreditCard, Settings, UserCircle } from "lucide-react";
import { Link, useLocation } from "wouter";

export function Navbar() {
  const { user, logout } = useAuth();
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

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

  // Close user menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    if (userMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [userMenuOpen]);

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-md transition-all shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">

        {/* Logo & Brand */}
        <div className="flex items-center gap-6">
          <Link href={isContractor ? "/contractor-payment-request" : "/jobs"} className="flex items-center gap-2 transition-transform hover:scale-105">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <HardHat className="h-5 w-5" />
            </div>
            <span className="hidden sm:inline-block text-xl font-display font-bold tracking-tight text-foreground">
              NeumannDraw
            </span>
          </Link>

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
