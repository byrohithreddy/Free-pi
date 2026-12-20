import { useState, useMemo } from "react";
import { Link } from "wouter";
import {
  useGetMerchantStats,
  getGetMerchantStatsQueryKey,
  useConfirmPaymentByUtr,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { CreatePaymentModal } from "@/components/modals/CreatePaymentModal";
import { TransactionDetailModal } from "@/components/modals/TransactionDetailModal";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { format } from "date-fns";
import {
  Plus,
  Clock,
  CheckCircle2,
  XCircle,
  ChevronRight,
  Search,
  Copy,
  Check,
  RefreshCw,
  ArrowRight,
  Activity,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const formatRupees = (paise: number) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(paise / 100);
};

function statusDisplay(status: string) {
  if (status === "CONFIRMED") {
    return { label: "Confirmed", color: "text-success", Icon: CheckCircle2 };
  }
  if (status === "REJECTED") {
    return { label: "Rejected", color: "text-destructive", Icon: XCircle };
  }
  return { label: "Pending", color: "text-warning", Icon: Clock };
}

export default function Dashboard() {
  const { merchant } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [quickUtr, setQuickUtr] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);

  const confirmByUtrMutation = useConfirmPaymentByUtr();

  const handleQuickConfirm = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!quickUtr.trim()) return;

    confirmByUtrMutation.mutate(
      { data: { utrNumber: quickUtr.trim() } },
      {
        onSuccess: (data) => {
          toast({
            title: "Payment confirmed",
            description: data.message || "UTR verified and payment marked confirmed.",
          });
          setQuickUtr("");
          queryClient.invalidateQueries({ queryKey: getGetMerchantStatsQueryKey() });
        },
        onError: (error: any) => {
          toast({
            title: "Confirmation failed",
            description: error?.message || "UTR not found or does not match a pending payment.",
            variant: "destructive",
          });
        },
      }
    );
  };

  const copyUpiId = () => {
    if (!merchant?.upiId) return;
    navigator.clipboard.writeText(merchant.upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
    toast({ title: "UPI ID copied", description: merchant.upiId });
  };

  const { data: stats, isLoading: statsLoading, isFetching } = useGetMerchantStats({
    query: {
      queryKey: getGetMerchantStatsQueryKey(),
      refetchInterval: 15000,
      refetchIntervalInBackground: false,
    },
  });

  const transactions = stats?.recentTransactions || [];

  const chartData = useMemo(() => {
    const hours = [0, 3, 6, 9, 12, 15, 18, 21];
    return hours.map((h) => {
      const hourTxs = transactions.filter((tx) => new Date(tx.createdAt).getHours() === h);
      return {
        name: `${h}:00`,
        pending: hourTxs.filter((tx) => tx.status === "PENDING").length,
        confirmed: hourTxs.filter((tx) => tx.status === "CONFIRMED").length,
        rejected: hourTxs.filter((tx) => tx.status === "REJECTED").length,
      };
    });
  }, [transactions]);

  const totalTxs = stats?.totalTransactions || 0;
  const pendingCount = stats?.pendingCount || 0;
  const confirmedToday = stats?.confirmedToday || 0;
  const rejectedCount = stats?.rejectedCount || 0;

  const pieData = useMemo(() => {
    const total = pendingCount + confirmedToday + rejectedCount;
    if (total === 0) {
      return [{ name: "No data", value: 1, color: "var(--muted)" }];
    }
    return [
      { name: "Confirmed", value: confirmedToday, color: "var(--success)" },
      { name: "Pending", value: pendingCount, color: "var(--warning)" },
      { name: "Rejected", value: rejectedCount, color: "var(--destructive)" },
    ];
  }, [pendingCount, confirmedToday, rejectedCount]);

  const avgProcessingTime = useMemo(() => {
    const confirmed = transactions.filter((t) => t.status === "CONFIRMED" && t.confirmedAt);
    if (confirmed.length === 0) return null;
    const totalMs = confirmed.reduce((acc, t) => {
      return acc + (new Date(t.confirmedAt!).getTime() - new Date(t.createdAt).getTime());
    }, 0);
    return Math.max(1, Math.round(totalMs / confirmed.length / 60000));
  }, [transactions]);

  return (
    <AppLayout>
      <div className="workspace-page flex-1 space-y-6 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
        {/* Page header */}
        <div className="workspace-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {merchant?.businessName || "Overview"}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-1.5 text-xs text-muted-foreground">
              {merchant?.upiId && (
                <button
                  type="button"
                  onClick={copyUpiId}
                  className="inline-flex items-center gap-1.5 font-mono text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  title="Copy UPI ID"
                >
                  <span>{merchant.upiId}</span>
                  {copiedUpi ? (
                    <Check className="h-3.5 w-3.5 text-success" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
              <span>Updates every 15s</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => queryClient.invalidateQueries({ queryKey: getGetMerchantStatsQueryKey() })}
              className="h-9 px-3 rounded-lg gap-1.5 text-xs font-medium"
              disabled={isFetching}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>

            <Button
              onClick={() => setCreateModalOpen(true)}
              size="sm"
              className="h-9 px-4 rounded-lg text-xs font-medium gap-1.5"
            >
              <Plus className="h-4 w-4" />
              <span>Create payment</span>
            </Button>
          </div>
        </div>

        {/* KPI strip */}
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-card border border-border p-5 flex flex-col justify-between gap-4">
            <span className="text-xs font-medium text-muted-foreground">Total collected</span>
            <div>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {statsLoading ? (
                  <Skeleton className="h-8 w-28" />
                ) : (
                  formatRupees(stats?.totalCollected || 0)
                )}
              </p>
              <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                {typeof stats?.collectionGrowth === "number"
                  ? `${stats.collectionGrowth > 0 ? "+" : ""}${stats.collectionGrowth.toFixed(1)}% vs previous period`
                  : "All confirmed payments"}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-card border border-border p-5 flex flex-col justify-between gap-4">
            <span className="text-xs font-medium text-muted-foreground">Pending review</span>
            <div>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {statsLoading ? <Skeleton className="h-8 w-14" /> : pendingCount}
              </p>
              <p className="text-xs text-warning mt-1">Awaiting UTR confirmation</p>
            </div>
          </div>

          <div className="rounded-xl bg-card border border-border p-5 flex flex-col justify-between gap-4">
            <span className="text-xs font-medium text-muted-foreground">Confirmed today</span>
            <div>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {statsLoading ? <Skeleton className="h-8 w-14" /> : confirmedToday}
              </p>
              <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                {stats?.successRate || 0}% overall confirmation rate
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-card border border-border p-5 flex flex-col justify-between gap-4">
            <span className="text-xs font-medium text-muted-foreground">Rejected</span>
            <div>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {statsLoading ? <Skeleton className="h-8 w-14" /> : rejectedCount}
              </p>
              <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                {avgProcessingTime ? `Avg review time: ${avgProcessingTime}m` : "No confirmed reviews yet"}
              </p>
            </div>
          </div>
        </div>

        {/* Instant UTR verification bar */}
        <div className="rounded-xl bg-card border border-border p-4 sm:p-5">
          <form
            onSubmit={handleQuickConfirm}
            className="flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-foreground">Quick UTR confirmation</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Paste a 12-digit bank UTR reference to match and confirm a pending payment.
              </p>
            </div>

            <div className="flex items-center gap-2 w-full md:max-w-sm">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="408512345678"
                  value={quickUtr}
                  onChange={(e) => setQuickUtr(e.target.value)}
                  className="pl-8 h-9 rounded-lg bg-background text-xs font-mono tabular-nums"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={!quickUtr.trim() || confirmByUtrMutation.isPending}
                className="h-9 px-4 rounded-lg text-xs font-medium shrink-0"
              >
                {confirmByUtrMutation.isPending ? "Checking..." : "Confirm"}
              </Button>
            </div>
          </form>
        </div>

        {/* Charts */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-xl bg-card border border-border p-5 sm:p-6 flex flex-col">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Payment activity</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Recent requests grouped by hour of day
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-success" />
                  Confirmed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-warning" />
                  Pending
                </span>
              </div>
            </div>

            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fpConfirmedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--success)" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="var(--success)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="fpPendingFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--warning)" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="var(--warning)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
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
                  <Area
                    type="monotone"
                    dataKey="confirmed"
                    name="Confirmed"
                    stroke="var(--success)"
                    strokeWidth={2}
                    fill="url(#fpConfirmedFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="pending"
                    name="Pending"
                    stroke="var(--warning)"
                    strokeWidth={1.75}
                    strokeDasharray="4 4"
                    fill="url(#fpPendingFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl bg-card border border-border p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Status breakdown</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Across current workspace counts
                </p>
              </div>
              <span className="text-xs font-mono text-muted-foreground tabular-nums">
                {totalTxs} total
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="relative h-40 w-40 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={68}
                      paddingAngle={3}
                      dataKey="value"
                      stroke="none"
                    >
                      {pieData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xl font-bold text-foreground tabular-nums">
                    {stats?.successRate || 0}%
                  </span>
                  <span className="text-[11px] text-muted-foreground">Confirmed</span>
                </div>
              </div>

              <div className="flex-1 w-full divide-y divide-border text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <span className="inline-flex items-center gap-2 text-foreground">
                    <span className="h-2 w-2 rounded-full bg-success" />
                    Confirmed today
                  </span>
                  <span className="font-mono font-semibold tabular-nums">{confirmedToday}</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="inline-flex items-center gap-2 text-foreground">
                    <span className="h-2 w-2 rounded-full bg-warning" />
                    Pending UTR
                  </span>
                  <span className="font-mono font-semibold tabular-nums">{pendingCount}</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="inline-flex items-center gap-2 text-foreground">
                    <span className="h-2 w-2 rounded-full bg-destructive" />
                    Rejected
                  </span>
                  <span className="font-mono font-semibold tabular-nums">{rejectedCount}</span>
                </div>
              </div>
            </div>

            <Button asChild variant="outline" size="sm" className="w-full h-9 text-xs font-medium">
              <Link href="/analytics" className="inline-flex items-center justify-center gap-1.5">
                <span>View analytics</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>

        {/* Recent transactions */}
        <div className="rounded-xl bg-card border border-border overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-border flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Recent transactions</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Select any row to inspect details or verify a submitted UTR.
              </p>
            </div>
            <Button asChild variant="outline" size="sm" className="h-8 text-xs font-medium gap-1.5">
              <Link href="/transactions">
                <span>View all</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>

          <div className="divide-y divide-border">
            {statsLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between px-5 sm:px-6 py-3.5">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-8 w-8 rounded-lg" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-32" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-4 w-16" />
                </div>
              ))
            ) : transactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
                <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center text-muted-foreground mb-3">
                  <Activity className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-foreground">No payments yet</p>
                <p className="text-xs text-muted-foreground max-w-xs mt-1">
                  Create your first payment link or test a live request from the API Playground.
                </p>
                <Button
                  onClick={() => setCreateModalOpen(true)}
                  size="sm"
                  className="mt-4 h-9 text-xs font-medium"
                >
                  Create payment
                </Button>
              </div>
            ) : (
              transactions.slice(0, 6).map((tx) => {
                const { label, color, Icon } = statusDisplay(tx.status);
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setSelectedTxId(tx.transactionId)}
                    className="w-full text-left flex items-center justify-between px-5 sm:px-6 py-3.5 hover:bg-muted/40 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar className="h-8 w-8 rounded-lg border border-border shrink-0">
                        <AvatarFallback className="rounded-lg text-[11px] font-semibold bg-muted text-foreground">
                          {(tx.customerName || tx.orderId || "P")[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-foreground truncate group-hover:text-primary transition-colors">
                            {tx.customerName || "Customer payment"}
                          </span>
                          <span className="text-[11px] font-mono text-muted-foreground hidden sm:inline">
                            {tx.orderId || tx.id.slice(0, 8)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground mt-0.5">
                          <span>{format(new Date(tx.createdAt), "MMM d, h:mm a")}</span>
                          {tx.utrNumber && (
                            <span className="font-mono text-foreground/80">
                              UTR {tx.utrNumber}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 pl-3">
                      <div className="text-right">
                        <p className="text-sm font-semibold text-foreground tabular-nums">
                          {formatRupees(tx.amount)}
                        </p>
                        <p className={`inline-flex items-center gap-1 text-[11px] font-medium ${color}`}>
                          <Icon className="h-3 w-3" />
                          <span>{label}</span>
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground/60 group-hover:text-foreground transition-colors" />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      <CreatePaymentModal open={createModalOpen} onOpenChange={setCreateModalOpen} />
      <TransactionDetailModal
        transactionId={selectedTxId}
        open={!!selectedTxId}
        onOpenChange={(open) => !open && setSelectedTxId(null)}
      />
    </AppLayout>
  );
}
