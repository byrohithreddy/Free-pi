import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/lib/auth";

// Pages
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
import { useEffect } from "react";

// Merged Worker + Static Assets uses same-origin /api/* routes automatically.

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Protected Route Wrapper
const ProtectedRoute = ({ component: Component }: { component: React.ComponentType }) => {
  const { token, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && !token) {
      setLocation("/login");
    }
  }, [token, isLoading, setLocation]);

  if (isLoading) return null; // Let AppLayout handle the loader
  if (!token) return null;

  return <Component />;
};


// Auth Guard for Login/Register (redirect to dashboard if already logged in)
const AuthRoute = ({ component: Component }: { component: React.ComponentType }) => {
  const { token, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && token) {
      setLocation("/dashboard");
    }
  }, [token, isLoading, setLocation]);

  if (isLoading) return null;
  if (token) return null;

  return <Component />;
};


function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/login" component={() => <AuthRoute component={Login} />} />
      <Route path="/register" component={() => <AuthRoute component={Register} />} />
      
      <Route path="/dashboard" component={() => <ProtectedRoute component={Dashboard} />} />
      <Route path="/transactions" component={() => <ProtectedRoute component={Transactions} />} />
      <Route path="/analytics" component={() => <ProtectedRoute component={Analytics} />} />
      <Route path="/Admingrowth" component={Admingrowth} />
      <Route path="/admingrowth" component={Admingrowth} />
      <Route path="/settings" component={() => <ProtectedRoute component={Settings} />} />
      <Route path="/api-keys" component={() => <ProtectedRoute component={ApiKeys} />} />
      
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
