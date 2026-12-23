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

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { token, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && !token) {
      setLocation("/login");
    }
  }, [token, isLoading, setLocation]);

  if (isLoading || !token) return null;
  return <Component />;
}

function AuthRoute({ component: Component }: { component: React.ComponentType }) {
  const { token, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && token) {
      setLocation("/dashboard");
    }
  }, [token, isLoading, setLocation]);

  if (isLoading || token) return null;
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
