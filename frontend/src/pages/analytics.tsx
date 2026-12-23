import { useMemo, useState } from "react";
import {
  useGetMerchantStats,
  getGetMerchantStatsQueryKey,
  useListPayments,
  getListPaymentsQueryKey,
} from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { formatRupees } from "@/lib/utils";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import { format, subDays, isSameDay } from "date-fns";

export default function Analytics() {
  const [timeRange, setTimeRange] = useState<"7" | "15" | "30">("7");

  const { data: stats } = useGetMerchantStats({
    query: {
      queryKey: getGetMerchantStatsQueryKey(),
      refetchInterval: 30000,
      refetchIntervalInBackground: false,
    },
  });

  const { data: paymentsData } = useListPayments(
    { limit: 500 },
    {
      query: {
        queryKey: getListPaymentsQueryKey({ limit: 500 }),
      },
    }
  );

  const transactions = paymentsData?.transactions || [];

  const volumeData = useMemo(() => {
    const daysCount = parseInt(timeRange, 10);
    const days = Array.from({ length: daysCount })
      .map((_, i) => subDays(new Date(), i))
      .reverse();
    return days.map((day) => {
      const dayTxs = transactions.filter((tx) => isSameDay(new Date(tx.createdAt), day));
      return {
        date: format(day, "MMM dd"),
        count: dayTxs.length,
        revenue:
          dayTxs.reduce((sum, tx) => sum + (tx.status === "CONFIRMED" ? tx.amount : 0), 0) / 100,
      };
    });
  }, [transactions, timeRange]);

  const statusData = useMemo(
    () => [
      { name: "Confirmed", value: stats?.confirmedToday || 0, color: "var(--success)" },
      { name: "Pending", value: stats?.pendingCount || 0, color: "var(--warning)" },
      { name: "Rejected", value: stats?.rejectedCount || 0, color: "var(--destructive)" },
    ],
    [stats]
  );

  const hourlyData = useMemo(() => {
    const daysCount = parseInt(timeRange, 10);
    const rangeStart = subDays(new Date(), daysCount);
    const rangeTxs = transactions.filter((tx) => new Date(tx.createdAt) > rangeStart);

    const hours = Array.from({ length: 8 }).map((_, i) => i * 3);
    return hours.map((h) => {
      const hourTxs = rangeTxs.filter((tx) => new Date(tx.createdAt).getHours() === h);
      return {
        hour: `${h}:00`,
        volume: Number((hourTxs.length / Math.max(1, daysCount)).toFixed(1)),
      };
    });
  }, [transactions, timeRange]);

  const periodTxs = useMemo(() => {
    const daysCount = parseInt(timeRange, 10);
    const rangeStart = subDays(new Date(), daysCount);
    return transactions.filter((tx) => new Date(tx.createdAt) > rangeStart);
  }, [transactions, timeRange]);

  const periodRevenue = useMemo(() => {
    return periodTxs.reduce((sum, tx) => sum + (tx.status === "CONFIRMED" ? tx.amount : 0), 0);
  }, [periodTxs]);

  const uniqueCustomersCount = useMemo(() => {
    return new Set(periodTxs.map((t) => t.customerName || t.customerPhone || t.id)).size;
  }, [periodTxs]);

  const avgTicketSize = useMemo(() => {
    const confirmed = periodTxs.filter((t) => t.status === "CONFIRMED");
    if (confirmed.length === 0) return 0;
    return Math.round(confirmed.reduce((s, t) => s + t.amount, 0) / confirmed.length / 100);
  }, [periodTxs]);

  return (
    <AppLayout>
      <div className="workspace-page flex-1 space-y-6 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
        <div className="workspace-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Analytics
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Confirmed revenue, order volume, and peak hourly traffic across your workspace.
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-muted border border-border self-start sm:self-auto">
            {(["7", "15", "30"] as const).map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => setTimeRange(range)}
                aria-pressed={timeRange === range}
                className={`px-3 h-7 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  timeRange === range
                    ? "bg-accent text-accent-foreground border border-primary/30 font-semibold"
                    : "text-muted-foreground border border-transparent hover:text-foreground"
                }`}
              >
                {range} days
              </button>
            ))}
          </div>
        </div>

        {/* KPI row */}
        <div className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-brand-panel text-brand-panel-foreground border border-brand-panel-border p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-brand-panel-muted">Period revenue</span>
            <div className="min-w-0">
              <p className="text-xl sm:text-3xl font-bold tracking-tight text-brand-panel-foreground tabular-nums truncate">
                {formatRupees(periodRevenue)}
              </p>
              <p className="text-[11px] sm:text-xs text-brand-panel-accent font-medium mt-1">
                Last {timeRange}d
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-card border border-border p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground">Confirm rate</span>
            <div>
              <p className="text-xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {stats?.successRate || 0}%
              </p>
              <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">Settled share</p>
            </div>
          </div>

          <div className="rounded-xl bg-card border border-border p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground">Unique payers</span>
            <div>
              <p className="text-xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {uniqueCustomersCount}
              </p>
              <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 tabular-nums">
                {periodTxs.length} requests
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-card border border-border p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground">Avg order</span>
            <div>
              <p className="text-xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                ₹{avgTicketSize}
              </p>
              <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">Confirmed avg</p>
            </div>
          </div>
        </div>

        {/* Main Charts */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8 rounded-xl bg-card border border-border p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Daily revenue and volume
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Confirmed value (₹) compared against total daily requests
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-primary" />
                  Revenue (₹)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-border" />
                  Requests
                </span>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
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
                    formatter={(value: any, name: any) => [
                      name === "revenue" ? `₹${value}` : value,
                      name === "revenue" ? "Confirmed revenue" : "Requests",
                    ]}
                  />
                  <Bar
                    dataKey="revenue"
                    name="revenue"
                    fill="var(--chart-1)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="count"
                    name="count"
                    fill="var(--border)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={12}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl bg-card border border-border p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Verification status</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Confirmed today, pending, and rejected
              </p>
            </div>

            <div className="h-44 w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={70}
                    paddingAngle={4}
                    dataKey="value"
                    stroke="none"
                  >
                    {statusData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-bold text-foreground tabular-nums">
                  {stats?.totalTransactions || 0}
                </span>
                <span className="text-[11px] text-muted-foreground">Total</span>
              </div>
            </div>

            <div className="divide-y divide-border text-xs">
              {statusData.map((item) => (
                <div key={item.name} className="flex items-center justify-between py-2.5">
                  <span className="inline-flex items-center gap-2 text-foreground">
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

        {/* Hourly Activity */}
        <div className="rounded-xl bg-card border border-border p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Hourly distribution</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Average payment requests per day by 3-hour window
              </p>
            </div>
            <span className="text-xs font-mono text-muted-foreground">Avg / day</span>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hourlyData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="hour"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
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
                  formatter={(val: any) => [`${val} req/day`, "Average"]}
                />
                <Line
                  type="monotone"
                  dataKey="volume"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: "var(--chart-1)", strokeWidth: 2, stroke: "var(--card)" }}
                  activeDot={{ r: 5, fill: "var(--chart-1)" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
