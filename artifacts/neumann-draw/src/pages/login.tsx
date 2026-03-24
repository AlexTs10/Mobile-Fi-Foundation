import { useState } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { HardHat, ArrowRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function Login() {
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError("Please enter both username and password.");
      return;
    }

    setIsLoading(true);
    setError(null);
    
    try {
      await login(username, password);
      // Redirect handled by the auth hook or successful execution here
      setLocation("/dashboard");
    } catch (err: any) {
      setError(err.message || "Failed to login. Please check your credentials.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-muted/30">
      
      {/* LEFT: Branding/Image Panel (Hidden on mobile) */}
      <div className="hidden lg:flex w-1/2 relative bg-primary overflow-hidden items-center justify-center">
        <img 
          src={`${import.meta.env.BASE_URL}images/construction-bg.png`}
          alt="Construction Blueprint Background"
          className="absolute inset-0 w-full h-full object-cover opacity-40 mix-blend-overlay"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 to-transparent z-10" />
        
        <div className="relative z-20 flex flex-col items-center text-center px-12 text-primary-foreground">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="mb-8 flex justify-center">
              <div className="h-24 w-24 rounded-3xl bg-white/10 backdrop-blur-xl border border-white/20 shadow-2xl flex items-center justify-center">
                 <img 
                    src={`${import.meta.env.BASE_URL}images/logo-mark.png`} 
                    alt="Logo" 
                    className="w-16 h-16 drop-shadow-lg" 
                  />
              </div>
            </div>
            <h1 className="text-4xl lg:text-5xl font-display font-bold tracking-tight mb-4">
              Build the Future.
            </h1>
            <p className="text-lg text-primary-foreground/80 max-w-md mx-auto">
              The premier platform for managing construction payments, line items, and job financials seamlessly.
            </p>
          </motion.div>
        </div>
      </div>

      {/* RIGHT: Login Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-4 sm:p-8 relative">
        {/* Subtle decorative background on mobile */}
        <div className="absolute top-0 right-0 w-full h-full lg:hidden overflow-hidden pointer-events-none opacity-[0.03]">
          <img 
            src={`${import.meta.env.BASE_URL}images/construction-bg.png`}
            alt="Background"
            className="w-full h-full object-cover"
          />
        </div>

        <motion.div 
          className="w-full max-w-md relative z-10"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <div className="mb-10 text-center lg:hidden">
            <div className="mx-auto h-16 w-16 mb-4 rounded-2xl bg-primary flex items-center justify-center shadow-lg">
              <HardHat className="h-8 w-8 text-primary-foreground" />
            </div>
            <h1 className="text-3xl font-display font-bold text-foreground">NeumannDraw</h1>
          </div>

          <Card className="border-border/50 shadow-2xl shadow-black/5 bg-background/80 backdrop-blur-sm p-2 sm:p-4">
            <CardHeader>
              <CardTitle className="text-2xl text-center">Welcome back</CardTitle>
              <CardDescription className="text-center text-base">
                Sign in to your account to continue
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg text-center"
                  >
                    {error}
                  </motion.div>
                )}

                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium leading-none text-foreground ml-1" htmlFor="username">
                      Username
                    </label>
                    <Input 
                      id="username" 
                      placeholder="Enter your username" 
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      autoFocus
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-sm font-medium leading-none text-foreground ml-1" htmlFor="password">
                      Password
                    </label>
                    <Input 
                      id="password" 
                      type="password" 
                      placeholder="••••••••" 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                    />
                  </div>
                </div>

                <Button 
                  type="submit" 
                  className="w-full group mt-6" 
                  size="lg" 
                  isLoading={isLoading}
                >
                  {!isLoading && (
                    <>
                      Sign in
                      <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Contractor?{" "}
            <a href="/register" className="text-primary font-medium hover:underline">
              Register with your invite
            </a>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
