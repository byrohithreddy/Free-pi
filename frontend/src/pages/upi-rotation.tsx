import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetUpiRotation,
  useUpdateUpiRotation,
  getUpiRotationQueryKey,
  getGetCurrentMerchantQueryKey,
  type RotationMode,
  type RotationUpiEntry,
} from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { formatRupees } from "@/lib/utils";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  AlertCircle,
  ArrowRight,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Shuffle,
  Trash2,
} from "lucide-react";

const UPI_REGEX = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/;

type DraftEntry = {
  id: string;
  upiId: string;
  label: string;
};

let draftCounter = 0;
function makeDraft(entry?: RotationUpiEntry): DraftEntry {
  draftCounter += 1;
  return {
    id: `slot-${draftCounter}`,
    upiId: entry?.upiId || "",
    label: entry?.label || "",
  };
}

export default function UpiRotationPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, isFetching, error, refetch } = useGetUpiRotation();
  const updateMutation = useUpdateUpiRotation();

  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<RotationMode>("RANDOM");
  const [extras, setExtras] = useState<DraftEntry[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!data) return;
    setEnabled(data.enabled);
    setMode(data.mode);
    setExtras(data.extraUpiIds.map((entry) => makeDraft(entry)));
    setFormError(null);
    setSlotErrors({});
  }, [data]);

  const primaryUpiId = data?.primaryUpiId || "";

  const isDirty = useMemo(() => {
    if (!data) return false;
    if (enabled !== data.enabled || mode !== data.mode) return true;
    if (extras.length !== data.extraUpiIds.length) return true;
    return extras.some((item, idx) => {
      const orig = data.extraUpiIds[idx];
      return (
        item.upiId.trim() !== (orig?.upiId || "").trim() ||
        item.label.trim() !== (orig?.label || "").trim()
      );
    });
  }, [data, enabled, mode, extras]);

  const activePoolCount = useMemo(() => {
    const seen = new Set<string>();
    if (primaryUpiId.trim()) seen.add(primaryUpiId.trim().toLowerCase());
    if (enabled) {
      for (const item of extras) {
        const clean = item.upiId.trim().toLowerCase();
        if (clean && UPI_REGEX.test(item.upiId.trim())) {
          seen.add(clean);
        }
      }
    }
    return Math.min(seen.size, 3);
  }, [primaryUpiId, enabled, extras]);

  const handleAddSlot = () => {
    if (extras.length >= 2) return;
    setExtras((prev) => [...prev, makeDraft()]);
    setFormError(null);
  };

  const handleRemoveSlot = (id: string) => {
    setExtras((prev) => prev.filter((item) => item.id !== id));
    setSlotErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setFormError(null);
  };

  const handleChangeSlot = (id: string, field: "upiId" | "label", value: string) => {
    setExtras((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
    if (field === "upiId") {
      setSlotErrors((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
    setFormError(null);
  };

  const handleDiscard = () => {
    if (!data) return;
    setEnabled(data.enabled);
    setMode(data.mode);
    setExtras(data.extraUpiIds.map((entry) => makeDraft(entry)));
    setFormError(null);
    setSlotErrors({});
  };

  const validateAndSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const nextErrors: Record<string, string> = {};
    const seen = new Set<string>([primaryUpiId.trim().toLowerCase()]);

    const payloadExtras: RotationUpiEntry[] = [];
    for (const item of extras) {
      const cleanUpi = item.upiId.trim();
      const cleanLabel = item.label.trim().slice(0, 40);

      if (!cleanUpi) {
        nextErrors[item.id] = "Enter a UPI ID or remove this slot.";
        continue;
      }
      if (!UPI_REGEX.test(cleanUpi)) {
        nextErrors[item.id] = "Use a valid UPI format like name@okhdfcbank.";
        continue;
      }
      const lower = cleanUpi.toLowerCase();
      if (seen.has(lower)) {
        nextErrors[item.id] =
          lower === primaryUpiId.trim().toLowerCase()
            ? "Matches your primary UPI ID. Enter a different handle."
            : "Duplicate UPI ID. Each slot must be unique.";
        continue;
      }
      seen.add(lower);
      payloadExtras.push({ upiId: cleanUpi, label: cleanLabel });
    }

    if (Object.keys(nextErrors).length > 0) {
      setSlotErrors(nextErrors);
      setFormError("Please fix the highlighted backup UPI fields before saving.");
      return;
    }

    updateMutation.mutate(
      {
        enabled,
        mode,
        extraUpiIds: payloadExtras,
      },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(getUpiRotationQueryKey(), updated);
          queryClient.invalidateQueries({ queryKey: getGetCurrentMerchantQueryKey() });
          setSlotErrors({});
          setFormError(null);
          toast({
            title: "Rotation settings saved",
            description: updated.enabled
              ? updated.extraUpiIds.length > 0
                ? `Active across ${updated.activeCount} UPI IDs (${
                    updated.mode === "ROUND_ROBIN" ? "Round-robin" : "Random"
                  }).`
                : "Rotation is enabled. Add at least one backup UPI ID to start splitting payments."
              : "Rotation is off. All new payments use your primary UPI ID.",
          });
        },
        onError: (err: any) => {
          const message = err?.data?.error || err?.message || "Could not save rotation settings.";
          setFormError(message);
          toast({
            title: "Save failed",
            description: message,
            variant: "destructive",
          });
        },
      }
    );
  };

  return (
    <AppLayout>
      <div className="workspace-page flex-1 space-y-6 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
        {/* Header */}
        <div className="workspace-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              UPI Rotation
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Optionally split payment intent URLs and QR codes across up to 3 UPI IDs to reduce single-VPA failure rates.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 self-start sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span>Refresh stats</span>
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="rounded-xl border border-border bg-card p-5 space-y-2">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-7 w-28" />
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-border bg-card p-6 space-y-4">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-destructive/40 bg-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Could not load UPI rotation settings
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Check your connection or sign in again, then retry.
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            {/* Summary metrics strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs font-medium text-muted-foreground">Rotation status</p>
                <p
                  className={`text-2xl font-bold tracking-tight mt-1 ${
                    enabled && extras.length > 0 ? "text-primary" : "text-foreground"
                  }`}
                >
                  {enabled ? (extras.length > 0 ? "Active" : "Waiting for backup") : "Off"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {enabled
                    ? "Optional pool applied to new payments"
                    : "All payments route to your primary UPI ID"}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs font-medium text-muted-foreground">Active UPI pool</p>
                <p className="text-2xl font-bold tracking-tight mt-1 tabular-nums text-foreground">
                  {activePoolCount} <span className="text-base font-medium text-muted-foreground">of 3</span>
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Primary UPI ID plus up to 2 backup slots
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs font-medium text-muted-foreground">Selection mode</p>
                <p className="text-2xl font-bold tracking-tight mt-1 text-foreground">
                  {mode === "ROUND_ROBIN" ? "Round-robin" : "Random"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {mode === "ROUND_ROBIN"
                    ? "Cycles through each UPI ID in equal order"
                    : "Picks an active UPI ID randomly per payment"}
                </p>
              </div>
            </div>

            {/* Configuration form */}
            <form onSubmit={validateAndSave} className="rounded-xl border border-border bg-card overflow-hidden">
              {/* Toggle row */}
              <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border">
                <div className="space-y-1 max-w-xl">
                  <h2 className="text-base font-semibold text-foreground">
                    Enable dynamic UPI rotation
                  </h2>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Completely optional. When turned on with 1 or 2 backup UPI IDs, every new API call, payment link, and QR code selects a receiving UPI ID from your pool automatically.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label="Enable dynamic UPI rotation"
                  onClick={() => {
                    setEnabled((prev) => !prev);
                    setFormError(null);
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 ${
                    enabled
                      ? "bg-primary border-primary"
                      : "bg-muted border-input"
                  }`}
                >
                  <span
                    className={`pointer-events-none block h-5 w-5 rounded-full bg-background shadow-sm transition-transform ${
                      enabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Selection strategy */}
              <div className="p-6 border-b border-border space-y-3">
                <div className="space-y-0.5">
                  <Label className="text-sm font-semibold text-foreground">
                    Distribution strategy
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Choose how each new payment selects from your active UPI IDs.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setMode("RANDOM")}
                    className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                      mode === "RANDOM"
                        ? "bg-accent border-primary/50 text-foreground"
                        : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Shuffle className={`h-4 w-4 shrink-0 ${mode === "RANDOM" ? "text-primary" : ""}`} />
                      <span className="text-sm font-semibold text-foreground whitespace-nowrap">
                        Random
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                      Randomly selects one active UPI ID for every generated payment URL and QR code.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode("ROUND_ROBIN")}
                    className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                      mode === "ROUND_ROBIN"
                        ? "bg-accent border-primary/50 text-foreground"
                        : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <RefreshCw className={`h-4 w-4 shrink-0 ${mode === "ROUND_ROBIN" ? "text-primary" : ""}`} />
                      <span className="text-sm font-semibold text-foreground whitespace-nowrap">
                        Round-robin
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                      Rotates through Slot 1, Slot 2, and Slot 3 in strict alternating order across requests.
                    </p>
                  </button>
                </div>
              </div>

              {/* UPI ID slots */}
              <div className="p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      UPI ID pool ({1 + extras.length} of 3 slots used)
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Slot 1 stays synced with your primary UPI ID. Add up to 2 backup UPI IDs owned by you.
                    </p>
                  </div>

                  {extras.length < 2 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddSlot}
                      className="h-9 self-start sm:self-auto"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add backup UPI</span>
                    </Button>
                  )}
                </div>

                {/* Slot 1 — Primary */}
                <div className="py-4 border-y border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">Slot 1</span>
                      <span aria-hidden="true">·</span>
                      <span>Primary UPI ID</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-primary font-medium">Always included</span>
                    </div>
                    <p className="font-mono text-sm font-medium text-foreground truncate">
                      {primaryUpiId}
                    </p>
                  </div>

                  <Button asChild variant="ghost" size="sm" className="h-8 self-start sm:self-auto text-xs">
                    <Link href="/settings">
                      <span>Edit in Settings</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>

                {/* Backup slots (max 2) */}
                {extras.length === 0 ? (
                  <div className="py-6 text-center space-y-2 border-b border-border">
                    <p className="text-sm font-medium text-foreground">No backup UPI IDs added yet</p>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      Payments stay on your primary UPI ID until you add 1 or 2 backup addresses and enable rotation.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border border-b border-border">
                    {extras.map((item, idx) => (
                      <div key={item.id} className="py-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground">
                            <span className="font-semibold text-foreground">Slot {idx + 2}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>Backup UPI ID</span>
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveSlot(item.id)}
                            className="h-8 px-2.5 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="sm:col-span-7 space-y-1">
                            <Label htmlFor={`upi-${item.id}`} className="text-xs text-muted-foreground">
                              UPI ID
                            </Label>
                            <Input
                              id={`upi-${item.id}`}
                              value={item.upiId}
                              onChange={(e) => handleChangeSlot(item.id, "upiId", e.target.value)}
                              placeholder="backup@okicici"
                              className={`h-10 font-mono text-sm bg-background ${
                                slotErrors[item.id] ? "border-destructive" : ""
                              }`}
                            />
                            {slotErrors[item.id] && (
                              <p className="text-xs text-destructive">{slotErrors[item.id]}</p>
                            )}
                          </div>

                          <div className="sm:col-span-5 space-y-1">
                            <Label htmlFor={`label-${item.id}`} className="text-xs text-muted-foreground">
                              Label (optional)
                            </Label>
                            <Input
                              id={`label-${item.id}`}
                              value={item.label}
                              maxLength={40}
                              onChange={(e) => handleChangeSlot(item.id, "label", e.target.value)}
                              placeholder="e.g. ICICI Current Account"
                              className="h-10 text-sm bg-background"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {formError && (
                  <p className="text-xs text-destructive flex items-center gap-1.5 pt-1">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{formError}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <p className="text-xs text-muted-foreground">
                    {isDirty
                      ? "You have unsaved changes."
                      : "Changes apply immediately to new API calls and payment links."}
                  </p>

                  <div className="flex items-center gap-2">
                    {isDirty && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleDiscard}
                        disabled={updateMutation.isPending}
                      >
                        Discard
                      </Button>
                    )}
                    <Button
                      type="submit"
                      size="sm"
                      disabled={updateMutation.isPending || !isDirty}
                    >
                      {updateMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>Save changes</span>
                    </Button>
                  </div>
                </div>
              </div>
            </form>

            {/* Per-UPI Usage Breakdown */}
            <section className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Usage breakdown by UPI ID
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                    {data?.totalRoutedTransactions || 0} tracked payment
                    {data?.totalRoutedTransactions === 1 ? "" : "s"} recorded with a receiving UPI ID.
                  </p>
                </div>

                <Button asChild variant="outline" size="sm" className="h-9 sm:h-8 self-start sm:self-auto text-xs">
                  <Link href="/transactions">
                    <span>View transactions</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>

              {/* Mobile card view */}
              <div className="md:hidden divide-y divide-border">
                {!data?.stats || data.stats.length === 0 ? (
                  <p className="py-10 px-4 text-center text-xs text-muted-foreground">
                    Create a payment link or API request to see per-UPI usage stats here.
                  </p>
                ) : (
                  data.stats.map((row) => (
                    <div key={row.upiId} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-semibold text-foreground truncate">
                            {row.upiId}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {row.isPrimary ? "Primary" : "Backup"} ·{" "}
                            <span className={row.isActive ? "text-primary font-medium" : ""}>
                              {row.isActive
                                ? "Active"
                                : data.extraUpiIds.some(
                                    (e) => e.upiId.toLowerCase() === row.upiId.toLowerCase()
                                  )
                                ? "Paused"
                                : "Previous"}
                            </span>
                            {row.label ? ` · ${row.label}` : ""}
                          </p>
                        </div>
                        <p className="font-mono text-xs font-semibold text-foreground tabular-nums shrink-0">
                          {formatRupees(row.confirmedAmount, 2)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${Math.min(Math.max(row.sharePercent, 0), 100)}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-foreground tabular-nums shrink-0">
                          {row.sharePercent.toFixed(1)}%
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px] text-muted-foreground tabular-nums">
                        <span>Total: <strong className="text-foreground">{row.totalCount}</strong></span>
                        <span>Confirmed: <strong className="text-foreground">{row.confirmedCount}</strong></span>
                        <span className="text-right">Pending: <strong className="text-foreground">{row.pendingCount}</strong></span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="text-[11px] font-medium text-muted-foreground h-10">
                        UPI ID
                      </TableHead>
                      <TableHead className="text-[11px] font-medium text-muted-foreground h-10">
                        Role & status
                      </TableHead>
                      <TableHead className="text-right text-[11px] font-medium text-muted-foreground h-10">
                        Payments
                      </TableHead>
                      <TableHead className="text-right text-[11px] font-medium text-muted-foreground h-10">
                        Confirmed
                      </TableHead>
                      <TableHead className="text-right text-[11px] font-medium text-muted-foreground h-10">
                        Pending
                      </TableHead>
                      <TableHead className="text-[11px] font-medium text-muted-foreground h-10 min-w-[140px]">
                        Traffic share
                      </TableHead>
                      <TableHead className="text-right text-[11px] font-medium text-muted-foreground h-10">
                        Confirmed value
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!data?.stats || data.stats.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                          Create a payment link or API request to see per-UPI usage stats here.
                        </TableCell>
                      </TableRow>
                    ) : (
                      data.stats.map((row) => (
                        <TableRow key={row.upiId} className="border-border hover:bg-muted/30">
                          <TableCell className="py-3">
                            <p className="font-mono text-xs font-medium text-foreground">
                              {row.upiId}
                            </p>
                            {row.label && (
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                {row.label}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="py-3 text-xs text-muted-foreground whitespace-nowrap">
                            <span>{row.isPrimary ? "Primary" : "Backup"}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className={row.isActive ? "text-primary font-medium" : ""}>
                              {row.isActive
                                ? "Active"
                                : data.extraUpiIds.some(
                                    (e) => e.upiId.toLowerCase() === row.upiId.toLowerCase()
                                  )
                                ? "Paused"
                                : "Previous"}
                            </span>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-foreground tabular-nums py-3">
                            {row.totalCount}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-foreground tabular-nums py-3">
                            {row.confirmedCount}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums py-3">
                            {row.pendingCount}
                          </TableCell>
                          <TableCell className="py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden min-w-[64px]">
                                <div
                                  className="h-full rounded-full bg-primary transition-all"
                                  style={{ width: `${Math.min(Math.max(row.sharePercent, 0), 100)}%` }}
                                />
                              </div>
                              <span className="font-mono text-xs text-foreground tabular-nums w-12 text-right">
                                {row.sharePercent.toFixed(1)}%
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold text-foreground tabular-nums py-3">
                            {formatRupees(row.confirmedAmount, 2)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </section>
          </>
        )}
      </div>
    </AppLayout>
  );
}
