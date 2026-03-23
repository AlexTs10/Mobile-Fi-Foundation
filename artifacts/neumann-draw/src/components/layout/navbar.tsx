import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { HardHat, LogOut, Menu } from "lucide-react";

export function Navbar() {
  const { user, logout } = useAuth();

  // Create initials from user's name
  const initials = user?.name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "U";

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-md transition-all">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        
        {/* Logo & Brand */}
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <HardHat className="h-5 w-5" />
          </div>
          <span className="hidden sm:inline-block text-xl font-display font-bold tracking-tight text-foreground">
            NeumannDraw
          </span>
        </div>

        {/* User Info & Actions */}
        <div className="flex items-center gap-4">
          {user && (
            <div className="hidden md:flex items-center gap-3 mr-2">
              <div className="flex flex-col items-end">
                <span className="text-sm font-semibold leading-none">{user.name}</span>
                <span className="text-xs text-muted-foreground capitalize mt-1 px-2 py-0.5 rounded-full bg-secondary">
                  {user.role}
                </span>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/10 text-accent font-bold ring-2 ring-background shadow-sm">
                {initials}
              </div>
            </div>
          )}

          <Button 
            variant="ghost" 
            size="sm" 
            onClick={logout}
            className="text-muted-foreground hover:text-foreground"
          >
            <LogOut className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline-block">Logout</span>
          </Button>

          {/* Mobile Menu Placeholder - just visual for Phase 1 */}
          <Button variant="ghost" size="icon" className="md:hidden">
            <Menu className="h-5 w-5" />
          </Button>
        </div>
      </div>
    </header>
  );
}
