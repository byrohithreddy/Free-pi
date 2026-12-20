import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckCircle2, Clock, Lock, RefreshCw, XCircle } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type TopMerchant = {
  id: string;
  businessName: string;
  email: string;
  transactionCount: number;
  totalAmount: number;
  confirmedAmount: number;
};

type RecentTransaction = {
  id: string;
  transactionId: string;
  merchantName: string;
  merchantEmail: string | null;
  orderId: string;
  amount: number;
  status: "PENDING" | "CONFIRMED" | "REJECTED";
  customerName: string | null;
  customerEmail: string | null;
  createdAt: string;
};

type DailyGrowth = {
  date: string;
  transactionCount: number;
  totalAmount: number;
  confirmedAmount: number;
};

type AdminGrowthStats = {
  totalMerchants: number;
  totalTransactions: number;
  totalAmount: number;
  confirmedAmount: number;
  pendingTransactions: number;
  confirmedTransactions: number;
  rejectedTransactions: number;
  todayTransactions: number;
  todayAmount: number;
  todayMerchants: number;
  averageTransactionAmount: number;
  successRate: number;
  dailyGrowth: DailyGrowth[];
  topMerchants: TopMerchant[];
  recentTransactions: RecentTransaction[];
};

const adminAuthStorageKey = "fp_admin_growth_auth";

const formatRupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

async function fetchAdminGrowthStats(authHeader: string): Promise<AdminGrowthStats> {
  const response = await fetch(`/api/merchant/admin-growth`, {
    headers: { Authorization: authHeader },
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || "Unable to load system analytics.");
  }

  return response.json();
}

function StatusLabel({ status }: { status: RecentTransaction["status"] }) {
  if (status === "CONFIRMED") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
        <CheckCircle2 className="h-3 w-3" />
        Confirmed
      </span>
    );
  }
  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
        <XCircle className="h-3 w-3" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
      <Clock className="h-3 w-3" />
      Pending
    </span>
  );
}

function StatCard({
  title,
  value,
  detail,
}: {
  title: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="rounded-xl bg-card border border-border p-5 flex flex-col justify-between gap-3">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <div>
        <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
          {value}
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

function AdminLogin({
  onLogin,
  error,
}: {
  onLogin: (authHeader: string) => void;
  error?: string;
}) {
  const [adminId, setAdminId] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const credentials = btoa(`${adminId}:${password}`);
    onLogin(`Basic ${credentials}`);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-sm rounded-xl bg-card border border-border p-6 sm:p-7">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-foreground">System Analytics</h1>
            <p className="text-xs text-muted-foreground">Administrator access required</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Admin ID</label>
            <Input
              value={adminId}
              onChange={(e) => setAdminId(e.target.value)}
              autoComplete="username"
              className="h-10 rounded-lg bg-background"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Password</label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="h-10 rounded-lg bg-background"
            />
          </div>
          {error && <p className="text-xs font-medium text-destructive">{error}</p>}
          <Button
            type="submit"
            className="w-full h-10 rounded-lg text-sm font-medium"
            disabled={!adminId || !password}
          >
            Unlock dashboard
          </Button>
        </form>
      </div>
    </div>
  );
}

export default function Admingrowth() {
  const [authHeader, setAuthHeader] = useState(
    () => sessionStorage.getItem(adminAuthStorageKey) || ""
  );
  const [loginError, setLoginError] = useState("");

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["admin-growth", authHeader],
    queryFn: () => fetchAdminGrowthStats(authHeader),
    enabled: !!authHeader,
    retry: false,
    refetchInterval: authHeader ? 30000 : false,
    refetchIntervalInBackground: false,
  });

  const statusData = useMemo(() => {
    if (!data) return [];
    return [
      { name: "Confirmed", value: data.confirmedTransactions, color: "var(--success)" },
      { name: "Pending", value: data.pendingTransactions, color: "var(--warning)" },
      { name: "Rejected", value: data.rejectedTransactions, color: "var(--destructive)" },
    ];
  }, [data]);

  const dailyData = useMemo(() => {
    if (!data) return [];
    return data.dailyGrowth.map((day) => ({
      date: new Date(day.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
      transactions: day.transactionCount,
      amount: Math.round(day.totalAmount / 100),
      confirmed: Math.round(day.confirmedAmount / 100),
    }));
  }, [data]);

  const topMerchantChartData = useMemo(() => {
    if (!data) return [];
    return data.topMerchants.map((merchant) => ({
      name:
        merchant.businessName.length > 14
          ? `${merchant.businessName.slice(0, 14)}...`
          : merchant.businessName,
      amount: Math.round(merchant.totalAmount / 100),
      transactions: merchant.transactionCount,
    }));
  }, [data]);

  const handleLogin = (nextAuthHeader: string) => {
    sessionStorage.setItem(adminAuthStorageKey, nextAuthHeader);
    setAuthHeader(nextAuthHeader);
    setLoginError("");
  };

  const handleLogout = () => {
    sessionStorage.removeItem(adminAuthStorageKey);
    setAuthHeader("");
  };

  useEffect(() => {
    if (!error) return;
    sessionStorage.removeItem(adminAuthStorageKey);
    setAuthHeader("");
    setLoginError((error as Error).message);
  }, [error]);

  if (!authHeader || error) {
    return <AdminLogin onLogin={handleLogin} error={error ? (error as Error).message : loginError} />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <div className="space-y-6 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
        <div className="workspace-page-header flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              System Analytics
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Aggregate metrics across all merchants and payment requests.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 text-xs font-medium"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs font-medium text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={handleLogout}
            >
              Lock
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="h-28 rounded-xl" />
            ))}
          </div>
        ) : data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="Total merchants"
                value={data.totalMerchants}
                detail={`${data.todayMerchants} joined today`}
              />
              <StatCard
                title="Total transactions"
                value={data.totalTransactions}
                detail={`${data.todayTransactions} created today`}
              />
              <StatCard
                title="Total volume"
                value={formatRupees(data.totalAmount)}
                detail="All merchants and statuses"
              />
              <StatCard
                title="Confirmed volume"
                value={formatRupees(data.confirmedAmount)}
                detail="Confirmed collections"
              />
              <StatCard
                title="Pending"
                value={data.pendingTransactions}
                detail="Awaiting review"
              />
              <StatCard
                title="Confirmed"
                value={data.confirmedTransactions}
                detail={`${data.successRate}% confirmation rate`}
              />
              <StatCard
                title="Rejected"
                value={data.rejectedTransactions}
                detail="Declined requests"
              />
              <StatCard
                title="Average ticket"
                value={formatRupees(data.averageTransactionAmount)}
                detail={`${formatRupees(data.todayAmount)} today`}
              />
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-8 rounded-xl bg-card border border-border p-5 sm:p-6">
                <h2 className="text-sm font-semibold text-foreground mb-5">14-day growth</h2>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                      <XAxis
                        dataKey="date"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--popover)",
                          borderColor: "var(--border)",
                          borderRadius: "0.5rem",
                          fontSize: "12px",
                          color: "var(--popover-foreground)",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="amount"
                        name="Amount (₹)"
                        stroke="var(--chart-1)"
                        strokeWidth={2}
                        dot={{ r: 3, fill: "var(--chart-1)" }}
                      />
                      <Line
                        type="monotone"
                        dataKey="transactions"
                        name="Transactions"
                        stroke="var(--success)"
                        strokeWidth={2}
                        dot={{ r: 2.5, fill: "var(--success)" }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-4 rounded-xl bg-card border border-border p-5 sm:p-6 flex flex-col justify-between">
                <h2 className="text-sm font-semibold text-foreground mb-4">Status mix</h2>
                <div className="h-[210px] relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData}
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={78}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {statusData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} stroke="none" />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-bold tabular-nums">{data.totalTransactions}</span>
                    <span className="text-[11px] text-muted-foreground">Total</span>
                  </div>
                </div>
                <div className="mt-4 divide-y divide-border text-xs">
                  {statusData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between py-2.5">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.name}
                      </span>
                      <span className="font-mono font-semibold tabular-nums">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-5 rounded-xl bg-card border border-border p-5 sm:p-6">
                <h2 className="text-sm font-semibold text-foreground mb-5">Top merchants</h2>
                <div className="h-[240px] mb-5">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={topMerchantChartData}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                      <XAxis
                        dataKey="name"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--popover)",
                          borderColor: "var(--border)",
                          borderRadius: "0.5rem",
                          fontSize: "12px",
                          color: "var(--popover-foreground)",
                        }}
                      />
                      <Bar
                        dataKey="amount"
                        name="Amount (₹)"
                        fill="var(--chart-1)"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="divide-y divide-border">
                  {data.topMerchants.map((merchant) => (
                    <div
                      key={merchant.id}
                      className="flex items-start justify-between gap-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {merchant.businessName}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {merchant.email}
                        </p>
                      </div>
                      <p className="text-xs font-semibold text-foreground tabular-nums shrink-0">
                        {formatRupees(merchant.totalAmount)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl bg-card border border-border overflow-hidden">
                <div className="px-5 sm:px-6 py-4 border-b border-border">
                  <h2 className="text-sm font-semibold text-foreground">
                    Recent system transactions
                  </h2>
                </div>
                <div className="divide-y divide-border">
                  {data.recentTransactions.map((transaction) => (
                    <div
                      key={transaction.id}
                      className="flex items-center justify-between gap-4 px-5 sm:px-6 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {transaction.merchantName}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          <span className="font-mono">{transaction.orderId}</span> ·{" "}
                          {transaction.customerName || transaction.customerEmail || "Anonymous"}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-semibold text-foreground tabular-nums">
                          {formatRupees(transaction.amount)}
                        </p>
                        <StatusLabel status={transaction.status} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
