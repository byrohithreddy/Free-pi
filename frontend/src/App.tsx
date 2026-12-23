import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/lib/auth";

import Login from "@/pages/login";
import Register from "@/pages/register";
import Dashboard from "@/pages/dashboard";
import Transactions from "@/pages/transactions";
import Settings from "@/pages/settings";
import ApiKeys from "@/pages/api-keys";
import Analytics from "@/pages/analytics";
import Admingrowth from "@/pages/Admingrowth";
import Pay from "@/pages/pay";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/Landing";
import Donate from "@/pages/Donate";
import ApiPlayground from "@/pages/playground";
import UpiRotation from "@/pages/upi-rotation";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function SessionLoading() {
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center bg-background gap-3 p-4">
      <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
        <div className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
      <p className="text-sm text-muted-foreground">Checking session...</p>
    </div>
  );
}

function SessionError({
  message,
  onRetry,
  onSignOut,
}: {
  message: string;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-background p-4 font-sans">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 space-y-4 text-center">
        <h1 className="text-lg font-semibold text-foreground">Session check failed</h1>
        <p className="text-xs text-muted-foreground leading-relaxed">{message}</p>
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            onClick={onRetry}
            className="flex-1 h-10 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:brightness-110 transition cursor-pointer"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex-1 h-10 rounded-lg border border-border bg-background text-foreground text-sm font-medium hover:bg-muted transition cursor-pointer"
          >
            Go to sign in
          </button>
        </div>
      </div>
    </div>
  );
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { token, merchant, isLoading, authError, retryAuth, logout } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && (!token || (!merchant && !authError))) {
      setLocation("/login");
    }
  }, [token, merchant, isLoading, authError, setLocation]);

  if (isLoading) return <SessionLoading />;
  if (authError) {
    return <SessionError message={authError} onRetry={retryAuth} onSignOut={logout} />;
  }
  if (!token || !merchant) return null;
  return <Component />;
}

function AuthRoute({ component: Component }: { component: React.ComponentType }) {
  const { merchant, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && merchant) {
      setLocation("/dashboard");
    }
  }, [merchant, isLoading, setLocation]);

  if (isLoading) return <SessionLoading />;
  if (merchant) return null;
  return <Component />;
}

const LoginRoute = () => <AuthRoute component={Login} />;
const RegisterRoute = () => <AuthRoute component={Register} />;
const DashboardRoute = () => <ProtectedRoute component={Dashboard} />;
const TransactionsRoute = () => <ProtectedRoute component={Transactions} />;
const AnalyticsRoute = () => <ProtectedRoute component={Analytics} />;
const SettingsRoute = () => <ProtectedRoute component={Settings} />;
const ApiKeysRoute = () => <ProtectedRoute component={ApiKeys} />;
const UpiRotationRoute = () => <ProtectedRoute component={UpiRotation} />;

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/login" component={LoginRoute} />
      <Route path="/register" component={RegisterRoute} />

      <Route path="/dashboard" component={DashboardRoute} />
      <Route path="/transactions" component={TransactionsRoute} />
      <Route path="/analytics" component={AnalyticsRoute} />
      <Route path="/upi-rotation" component={UpiRotationRoute} />
      <Route path="/settings" component={SettingsRoute} />
      <Route path="/api-keys" component={ApiKeysRoute} />

      <Route path="/Admingrowth" component={Admingrowth} />
      <Route path="/admingrowth" component={Admingrowth} />

      <Route path="/pay/:transactionId" component={Pay} />
      <Route path="/playground" component={ApiPlayground} />
      <Route path="/donate" component={Donate} />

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
