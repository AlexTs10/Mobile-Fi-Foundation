import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";

// Pages
import Login from "@/pages/login";
import Dashboard from "@/pages/dashboard";
import JobsList from "@/pages/jobs-list";
import CreateJob from "@/pages/create-job";
import JobDetail from "@/pages/job-detail";
import AddLineItem from "@/pages/add-line-item";
import EditLineItem from "@/pages/edit-line-item";
import CsvImport from "@/pages/csv-import";
import SendInvite from "@/pages/send-invite";
import ContractorRegister from "@/pages/contractor-register";
import Team from "@/pages/team";
import CreateUser from "@/pages/create-user";
import DrawRequestBuilder from "@/pages/draw-request-builder";
import DrawRequestReview from "@/pages/draw-request-review";
import DrawRequestsPage from "@/pages/draw-requests";
import ChangeOrdersList from "@/pages/change-orders";
import ChangeOrderForm from "@/pages/change-order-form";
import BudgetTracker from "@/pages/budget-tracker";
import MissingLineItemRequest from "@/pages/missing-line-item-request";
import MissingLineItemRequests from "@/pages/missing-line-item-requests";
import SowReport from "@/pages/sow-report";
import Analytics from "@/pages/analytics";
import Templates from "@/pages/templates";
import ContractorPortal from "@/pages/contractor-portal";
import ContractorPaymentRequest from "@/pages/contractor-payment-request";
import ContractorPaymentRequestForm from "@/pages/contractor-payment-request-form";
import ContractorRequestsPage from "@/pages/contractor-requests";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function RedirectTo({ href }: { href: string }) {
  const [, navigate] = useLocation();
  useEffect(() => { navigate(href); }, [href]);
  return null;
}

// Protected Route Wrapper
const ProtectedRoute = ({ component: Component }: { component: React.ComponentType }) => {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && !user) {
      setLocation("/");
    }
  }, [user, isLoading, setLocation]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50">
        <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground font-medium animate-pulse">Authenticating session...</p>
      </div>
    );
  }

  if (!user) return null;

  return <Component />;
};

// Contractor-only Route Wrapper
const ContractorRoute = ({ component: Component }: { component: React.ComponentType }) => {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        setLocation("/");
      } else if (user.role !== "contractor") {
        setLocation("/jobs");
      }
    }
  }, [user, isLoading, setLocation]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50">
        <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground font-medium animate-pulse">Authenticating session...</p>
      </div>
    );
  }

  if (!user || user.role !== "contractor") return null;

  return <Component />;
};

// Manager-only Route Wrapper (pm/ops/owner)
const ManagerRoute = ({ component: Component }: { component: React.ComponentType }) => {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        setLocation("/");
      } else if (user.role === "contractor") {
        setLocation("/contractor-payment-request");
      }
    }
  }, [user, isLoading, setLocation]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50">
        <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground font-medium animate-pulse">Authenticating session...</p>
      </div>
    );
  }

  if (!user || user.role === "contractor") return null;

  return <Component />;
};

function Router() {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && user && window.location.pathname === "/") {
      setLocation("/dashboard");
    }
  }, [user, isLoading, setLocation]);

  return (
    <Switch>
      <Route path="/" component={Login} />
      <Route path="/register" component={ContractorRegister} />
      <Route path="/register/:token" component={ContractorRegister} />

      {/* Protected Routes */}
      <Route path="/dashboard">{() => <ProtectedRoute component={Dashboard} />}</Route>
      <Route path="/jobs">{() => <ProtectedRoute component={JobsList} />}</Route>
      <Route path="/jobs/new">{() => <ProtectedRoute component={CreateJob} />}</Route>
      <Route path="/jobs/:jobId/line-items/new">{() => <ProtectedRoute component={AddLineItem} />}</Route>
      <Route path="/jobs/:jobId/line-items/:lineItemId/edit">{() => <ProtectedRoute component={EditLineItem} />}</Route>
      <Route path="/jobs/:id/import">{() => <ProtectedRoute component={CsvImport} />}</Route>
      <Route path="/jobs/:id/invite">{() => <ProtectedRoute component={SendInvite} />}</Route>
      <Route path="/jobs/:id/draw-request/review">{() => <ContractorRoute component={DrawRequestReview} />}</Route>
      <Route path="/jobs/:id/draw-request/new">{() => <ContractorRoute component={DrawRequestBuilder} />}</Route>
      <Route path="/jobs/:id">{() => <ProtectedRoute component={JobDetail} />}</Route>
      <Route path="/team/new">{() => <ProtectedRoute component={CreateUser} />}</Route>
      <Route path="/team">{() => <ProtectedRoute component={Team} />}</Route>
      <Route path="/draw-requests">{() => <ProtectedRoute component={DrawRequestsPage} />}</Route>
      <Route path="/change-orders/new">{() => <ContractorRoute component={ChangeOrderForm} />}</Route>
      <Route path="/change-orders">{() => <ProtectedRoute component={ChangeOrdersList} />}</Route>
      <Route path="/budget-tracker">{() => <ManagerRoute component={BudgetTracker} />}</Route>
      <Route path="/missing-line-item-request/new">{() => <ContractorRoute component={MissingLineItemRequest} />}</Route>
      <Route path="/missing-line-item-requests">{() => <ManagerRoute component={MissingLineItemRequests} />}</Route>
      <Route path="/sow-report">{() => <ManagerRoute component={SowReport} />}</Route>
      <Route path="/analytics">{() => <ManagerRoute component={Analytics} />}</Route>
      <Route path="/templates">{() => <ManagerRoute component={Templates} />}</Route>
      <Route path="/contractor-requests">{() => <ContractorRoute component={ContractorRequestsPage} />}</Route>
      <Route path="/contractor-payment-request/unlisted">{() => <ContractorRoute component={ContractorPaymentRequestForm} />}</Route>
      <Route path="/contractor-payment-request">{() => <ContractorRoute component={ContractorPaymentRequest} />}</Route>
      <Route path="/contractor-portal" component={ContractorPortal} />
      <Route path="/vendor/pay">{() => <RedirectTo href="/contractor-portal" />}</Route>
      <Route path="/vendor-pay">{() => <RedirectTo href="/contractor-portal" />}</Route>
      <Route path="/vendor-payments">{() => <RedirectTo href="/draw-requests" />}</Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <Router />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
