import { useState, useMemo } from "react";
import { format } from "date-fns";
import { keepPreviousData } from "@tanstack/react-query";
import {
  useListPayments,
  getListPaymentsQueryKey,
  ListPaymentsStatus,
} from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { formatRupees } from "@/lib/utils";
import { CreatePaymentModal } from "@/components/modals/CreatePaymentModal";
import { TransactionDetailModal } from "@/components/modals/TransactionDetailModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Plus,
  Search,
  Clock,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { useDebounce } from "@/hooks/use-debounce";

const STATUS_TABS: ReadonlyArray<{ id: ListPaymentsStatus | "ALL"; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "PENDING", label: "Pending" },
  { id: "CONFIRMED", label: "Confirmed" },
  { id: "REJECTED", label: "Rejected" },
];

function StatusCell({ status }: { status: string }) {
  if (status === "CONFIRMED") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Confirmed
      </span>
    );
  }
  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-destructive">
        <XCircle className="h-3.5 w-3.5" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warning">
      <Clock className="h-3.5 w-3.5" />
      Pending
    </span>
  );
}

export default function Transactions() {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  const [status, setStatus] = useState<ListPaymentsStatus | "ALL">("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebounce(searchTerm, 400);
  const [page, setPage] = useState(1);
  const limit = 15;

  const queryParams = useMemo(() => {
    const params: any = { page, limit };
    if (status !== "ALL") params.status = status;
    if (debouncedSearch) params.search = debouncedSearch;
    return params;
  }, [status, debouncedSearch, page]);

  const { data, isLoading, isFetching } = useListPayments(queryParams, {
    query: {
      queryKey: getListPaymentsQueryKey(queryParams),
      placeholderData: keepPreviousData,
    },
  });

  const handleStatusChange = (val: ListPaymentsStatus | "ALL") => {
    setStatus(val);
    setPage(1);
  };

  return (
    <AppLayout>
      <div className="workspace-page flex-1 space-y-5 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto flex flex-col min-h-full">
        {/* Header */}
        <div className="workspace-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Transactions
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Search, filter, and review all payment requests and submitted UTR references.
            </p>
          </div>

          <Button
            onClick={() => setCreateModalOpen(true)}
            size="sm"
            className="h-10 sm:h-9 px-4 rounded-lg text-xs font-medium gap-1.5 shrink-0 w-full sm:w-auto justify-center"
          >
            <Plus className="h-4 w-4" />
            <span>New payment</span>
          </Button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="flex items-center p-1 rounded-lg bg-muted border border-border overflow-x-auto max-w-full">
            {STATUS_TABS.map((tab) => {
              const active = status === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleStatusChange(tab.id)}
                  aria-pressed={active}
                  className={`flex-1 sm:flex-none px-3 h-8 sm:h-7 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-accent text-accent-foreground border border-primary/30 font-semibold"
                      : "text-muted-foreground border border-transparent hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              aria-label="Search payments by order ID, customer, UTR, or receiving UPI ID"
              placeholder="Search order, customer, UTR, UPI..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              className="pl-8 pr-8 h-9 text-xs rounded-lg bg-card border-border"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchTerm("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Ledger List (mobile cards + desktop table) */}
        <div className="rounded-xl border border-border bg-card overflow-hidden flex-1 flex flex-col">
          {/* Mobile card view */}
          <div className="md:hidden divide-y divide-border flex-1">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-16" />
                  </div>
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-32" />
                </div>
              ))
            ) : data?.transactions.length === 0 ? (
              <div className="py-16 px-6 text-center">
                <p className="text-sm font-medium text-foreground">No transactions found</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Try clearing your search query or switching the status filter.
                </p>
              </div>
            ) : (
              data?.transactions.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelectedTxId(tx.transactionId)}
                  className={`w-full text-left p-4 space-y-2 hover:bg-muted/40 active:bg-muted/60 transition-colors cursor-pointer ${
                    isFetching ? "opacity-75" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-foreground truncate">
                        {tx.orderId || tx.id.slice(0, 8)}
                      </p>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {tx.customerName || "Direct checkout"}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold text-foreground tabular-nums">
                        {formatRupees(tx.amount, 2)}
                      </p>
                      <div className="mt-0.5">
                        <StatusCell status={tx.status} />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="font-mono truncate max-w-[65%]">
                      {tx.receivingUpiId || "—"}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {format(new Date(tx.createdAt), "MMM d · h:mm a")}
                    </span>
                  </div>
                  {tx.utrNumber && (
                    <p className="text-[11px] font-mono text-foreground/80 tabular-nums">
                      UTR: {tx.utrNumber}
                    </p>
                  )}
                </button>
              ))
            )}
          </div>

          {/* Desktop table view */}
          <div className="hidden md:block overflow-x-auto flex-1">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-[11px] font-medium text-muted-foreground h-10">
                    Order ID
                  </TableHead>
                  <TableHead className="text-[11px] font-medium text-muted-foreground h-10">
                    Date
                  </TableHead>
                  <TableHead className="text-[11px] font-medium text-muted-foreground h-10">
                    Customer
                  </TableHead>
                  <TableHead className="text-[11px] font-medium text-muted-foreground h-10">
                    Receiving UPI
                  </TableHead>
                  <TableHead className="text-[11px] font-medium text-muted-foreground h-10">
                    UTR
                  </TableHead>
                  <TableHead className="text-[11px] font-medium text-muted-foreground h-10">
                    Status
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-medium text-muted-foreground h-10">
                    Amount
                  </TableHead>
                  <TableHead className="w-10 h-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <TableRow key={i} className="border-border">
                      <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-16 ml-auto" /></TableCell>
                      <TableCell />
                    </TableRow>
                  ))
                ) : data?.transactions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-64 text-center">
                      <p className="text-sm font-medium text-foreground">No transactions found</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Try clearing your search query or switching the status filter.
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  data?.transactions.map((tx) => (
                    <TableRow
                      key={tx.id}
                      onClick={() => setSelectedTxId(tx.transactionId)}
                      className={`border-border cursor-pointer transition-colors hover:bg-muted/40 ${
                        isFetching ? "opacity-75" : ""
                      }`}
                    >
                      <TableCell className="font-mono text-xs font-medium text-foreground py-3">
                        {tx.orderId || tx.id.slice(0, 8)}
                      </TableCell>

                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap py-3 tabular-nums">
                        {format(new Date(tx.createdAt), "MMM d, yyyy · h:mm a")}
                      </TableCell>

                      <TableCell className="py-3">
                        <div className="min-w-0 max-w-[200px]">
                          <p className="text-xs font-medium text-foreground truncate">
                            {tx.customerName || "Direct checkout"}
                          </p>
                          {tx.customerEmail && (
                            <p className="text-[11px] text-muted-foreground truncate">
                              {tx.customerEmail}
                            </p>
                          )}
                        </div>
                      </TableCell>

                      <TableCell
                        className="font-mono text-xs text-foreground py-3 max-w-[200px] truncate"
                        title={tx.receivingUpiId || undefined}
                      >
                        {tx.receivingUpiId || (
                          <span className="text-muted-foreground/50">—</span>
                        )}
                      </TableCell>

                      <TableCell className="font-mono text-xs text-foreground py-3 tabular-nums">
                        {tx.utrNumber || (
                          <span className="text-muted-foreground/50">—</span>
                        )}
                      </TableCell>

                      <TableCell className="py-3">
                        <StatusCell status={tx.status} />
                      </TableCell>

                      <TableCell className="text-right font-semibold text-xs text-foreground tabular-nums py-3">
                        {formatRupees(tx.amount, 2)}
                      </TableCell>

                      <TableCell className="text-right py-3">
                        <ChevronRight className="h-4 w-4 text-muted-foreground inline-block" />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {data && data.totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3 border-t border-border bg-muted/20">
              <p className="text-xs text-muted-foreground tabular-nums">
                Showing{" "}
                <span className="font-medium text-foreground">
                  {(page - 1) * limit + 1}
                </span>
                –
                <span className="font-medium text-foreground">
                  {Math.min(page * limit, data.total)}
                </span>{" "}
                of <span className="font-medium text-foreground">{data.total}</span>
              </p>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1 || isLoading}
                  className="h-8 px-2.5 rounded-lg text-xs font-medium gap-1"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </Button>
                <span className="text-xs font-mono text-muted-foreground px-1 tabular-nums">
                  {page} / {data.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  disabled={page === data.totalPages || isLoading}
                  className="h-8 px-2.5 rounded-lg text-xs font-medium gap-1"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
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
