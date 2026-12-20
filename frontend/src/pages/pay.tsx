import React, { useEffect, useState } from "react";
import { useParams } from "wouter";
import {
  useGetPublicPayment,
  getGetPublicPaymentQueryKey,
  useSaveCustomerDetails,
  useSubmitCustomerUtr,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Download,
  ArrowRight,
  ArrowLeft,
  Smartphone,
  Clock,
  Copy,
  Check,
  Printer,
} from "lucide-react";
import { BsQrCode } from "react-icons/bs";
import { formatRupees } from "@/lib/utils";

const STEPS = [
  { num: 1 as const, title: "Your details", caption: "Name and email for receipt" },
  { num: 2 as const, title: "Scan & pay", caption: "Use any UPI app" },
  { num: 3 as const, title: "Submit UTR", caption: "12-digit reference number" },
];

function CopyButton({
  value,
  label,
  copiedLabel = "Copied",
  variant = "outline",
  size = "sm",
  className = "",
}: {
  value: string;
  label: string;
  copiedLabel?: string;
  variant?: "outline" | "secondary" | "ghost" | "default";
  size?: "sm" | "default";
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleCopy}
      className={className}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      <span>{copied ? copiedLabel : label}</span>
    </Button>
  );
}

function StepRail({ step }: { step: 1 | 2 | 3 }) {
  return (
    <>
      {/* Desktop vertical step rail */}
      <ol className="hidden md:flex flex-col gap-3.5" aria-label="Checkout progress">
        {STEPS.map((s) => {
          const completed = step > s.num;
          const active = step === s.num;
          return (
            <li key={s.num} className="flex items-start gap-3">
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-mono font-semibold tabular-nums transition-colors ${
                  completed || active
                    ? "bg-brand-panel-accent text-[#0A0C09]"
                    : "bg-black/25 text-brand-panel-muted border border-brand-panel-border"
                }`}
              >
                {completed ? <Check className="h-3.5 w-3.5" /> : s.num}
              </span>
              <div className="min-w-0 leading-tight">
                <p
                  className={`text-sm font-semibold ${
                    active || completed
                      ? "text-brand-panel-foreground"
                      : "text-brand-panel-muted"
                  }`}
                >
                  {s.title}
                </p>
                <p className="text-xs text-brand-panel-muted mt-0.5">{s.caption}</p>
              </div>
            </li>
          );
        })}
      </ol>

      {/* Mobile horizontal stepper */}
      <ol className="flex md:hidden items-center justify-between gap-2 pt-3 border-t border-brand-panel-border" aria-label="Checkout progress">
        {STEPS.map((s, idx) => {
          const completed = step > s.num;
          const active = step === s.num;
          return (
            <React.Fragment key={s.num}>
              <li className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-mono font-semibold tabular-nums ${
                    completed || active
                      ? "bg-brand-panel-accent text-[#0A0C09]"
                      : "bg-black/25 text-brand-panel-muted border border-brand-panel-border"
                  }`}
                >
                  {completed ? <Check className="h-3 w-3" /> : s.num}
                </span>
                <span
                  className={`text-xs font-medium ${
                    active ? "text-brand-panel-foreground" : "text-brand-panel-muted"
                  }`}
                >
                  {s.num === 1 ? "Details" : s.num === 2 ? "Pay" : "UTR"}
                </span>
              </li>
              {idx < STEPS.length - 1 && (
                <div
                  className={`h-px flex-1 ${
                    completed ? "bg-brand-panel-accent" : "bg-brand-panel-border"
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </>
  );
}

function UtrForm({
  transactionId,
  customerName,
  customerEmail,
  onSuccess,
}: {
  transactionId: string;
  customerName?: string;
  customerEmail?: string;
  onSuccess: (utr: string) => void;
}) {
  const [utr, setUtr] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { mutate: submitUtr, isPending: loading } = useSubmitCustomerUtr({
    mutation: {
      onSuccess: (_data, variables) => {
        onSuccess(variables.data.utrNumber);
      },
      onError: (err: any) => {
        setError(err.data?.error ?? "Unable to submit. Please try again.");
      },
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = utr.trim();
    if (trimmed.length < 6) {
      setError("UTR reference must be at least 6 characters.");
      return;
    }

    setError(null);
    const payload = {
      utrNumber: trimmed,
      ...(customerName?.trim() ? { customerName: customerName.trim() } : {}),
      ...(customerEmail?.trim() ? { customerEmail: customerEmail.trim() } : {}),
    };

    submitUtr({
      transactionId,
      data: payload,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-1.5">
        <label htmlFor="utr-input" className="text-xs font-medium text-foreground block">
          UPI transaction ID / UTR reference
        </label>
        <Input
          id="utr-input"
          type="text"
          value={utr}
          onChange={(e) => {
            setUtr(e.target.value.replace(/[^a-zA-Z0-9]/g, ""));
            if (error) setError(null);
          }}
          placeholder="408512345678"
          maxLength={22}
          autoComplete="off"
          className="h-12 rounded-lg font-mono text-base uppercase tracking-[0.12em] bg-background border-input tabular-nums"
        />
        <div className="flex justify-between items-center text-[11px] text-muted-foreground font-mono">
          <span>Minimum 6 alphanumeric characters</span>
          <span className="tabular-nums">{utr.length}/22</span>
        </div>
      </div>

      <div className="rounded-lg bg-muted border border-border p-4 space-y-1.5 text-xs text-muted-foreground leading-relaxed">
        <p className="font-semibold text-foreground">Where to find your UTR</p>
        <p>
          Open your UPI app receipt for this transfer and copy the 12-digit <span className="text-foreground font-medium">UPI Ref ID</span> or <span className="text-foreground font-medium">UTR</span> number.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <Button
        type="submit"
        size="lg"
        disabled={loading || utr.trim().length < 6}
        className="w-full"
      >
        <span>{loading ? "Submitting reference..." : "Submit UTR for verification"}</span>
        {!loading && <ArrowRight className="h-4 w-4" />}
      </Button>
    </form>
  );
}

function StatusShell({
  bannerTone,
  icon,
  title,
  subtitle,
  children,
}: {
  bannerTone: "moss" | "confirmed" | "rejected" | "neutral";
  icon: React.ReactNode;
  title: string;
  subtitle: React.ReactNode;
  children: React.ReactNode;
}) {
  const bannerClass =
    bannerTone === "rejected"
      ? "bg-destructive/12 border-b border-destructive/30"
      : bannerTone === "neutral"
      ? "bg-muted border-b border-border"
      : "bg-brand-panel border-b border-brand-panel-border";

  const titleClass =
    bannerTone === "rejected" || bannerTone === "neutral"
      ? "text-foreground"
      : "text-brand-panel-foreground";

  const subtitleClass =
    bannerTone === "rejected" || bannerTone === "neutral"
      ? "text-muted-foreground"
      : "text-brand-panel-muted";

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 sm:p-6 font-sans text-foreground">
      <div className="w-full max-w-lg rounded-2xl bg-card border border-border overflow-hidden">
        <div className={`px-6 py-7 sm:px-8 sm:py-8 ${bannerClass}`}>
          <div className="flex items-center justify-between mb-6 no-print">
            <span
              className={`inline-flex items-center gap-2 text-xs font-semibold ${titleClass}`}
            >
              <span className="h-6 w-6 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
                <BsQrCode className="h-3.5 w-3.5" />
              </span>
              Free Pi
            </span>
            <span className={`inline-flex items-center gap-1.5 text-xs ${subtitleClass}`}>
              <ShieldCheck className="h-3.5 w-3.5 text-brand-panel-accent" />
              Direct UPI
            </span>
          </div>

          <div className="flex items-start gap-4">
            <div className="shrink-0">{icon}</div>
            <div className="min-w-0 space-y-1.5">
              <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${titleClass}`}>
                {title}
              </h1>
              <p className={`text-sm leading-relaxed ${subtitleClass}`}>{subtitle}</p>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">{children}</div>
      </div>
    </div>
  );
}

export default function Pay() {
  const params = useParams<{ transactionId: string }>();
  const [submittedUtr, setSubmittedUtr] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const { data: payment, isLoading, isError } = useGetPublicPayment(params.transactionId || "", {
    query: {
      enabled: !!params.transactionId,
      queryKey: params.transactionId ? getGetPublicPaymentQueryKey(params.transactionId) : ["none"],
      retry: 1,
      refetchInterval: (query) => (query.state.data?.status === "PENDING" ? 6000 : false),
      refetchIntervalInBackground: false,
    },
  });

  const { mutate: saveCustomerDetails, isPending: savingDetails } = useSaveCustomerDetails({
    mutation: {
      onSuccess: (_data, variables) => {
        setCustomerName(variables.data.customerName);
        setCustomerEmail(variables.data.customerEmail);
        setDetailsError(null);
        setStep(2);
      },
      onError: (err: any) => {
        setDetailsError(err.data?.error ?? "Unable to save your details. Please try again.");
      },
    },
  });

  useEffect(() => {
    if (payment?.utrNumber) {
      setStep(3);
    }
  }, [payment?.utrNumber]);

  useEffect(() => {
    if (!payment) return;
    if (payment.customerName && !customerName) setCustomerName(payment.customerName);
    if (payment.customerEmail && !customerEmail) setCustomerEmail(payment.customerEmail);
  }, [payment, customerName, customerEmail]);

  const validateEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customerName.trim();
    const trimmedEmail = customerEmail.trim();
    const nameValidationError =
      trimmedName.length < 2 ? "Enter at least 2 characters for your full name." : null;
    const emailValidationError = !validateEmail(trimmedEmail)
      ? "Enter a valid email address."
      : null;

    setNameError(nameValidationError);
    setEmailError(emailValidationError);

    if (nameValidationError || emailValidationError) return;

    if (!payment?.transactionId) {
      setDetailsError("Payment details are still loading. Please retry.");
      return;
    }

    saveCustomerDetails({
      transactionId: payment.transactionId,
      data: {
        customerName: trimmedName,
        customerEmail: trimmedEmail,
      },
    });
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-4 sm:p-6">
        <div className="w-full max-w-4xl rounded-2xl border border-border bg-card overflow-hidden grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-5 bg-brand-panel p-6 sm:p-8 space-y-6">
            <Skeleton className="h-6 w-28 bg-white/15" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-24 bg-white/15" />
              <Skeleton className="h-11 w-40 bg-white/15" />
            </div>
            <div className="space-y-3 pt-4">
              <Skeleton className="h-10 w-full bg-white/10" />
              <Skeleton className="h-10 w-full bg-white/10" />
              <Skeleton className="h-10 w-full bg-white/10" />
            </div>
          </div>
          <div className="md:col-span-7 p-6 sm:p-8 space-y-5">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-11 w-full rounded-lg" />
            <Skeleton className="h-11 w-full rounded-lg" />
            <Skeleton className="h-12 w-full rounded-lg mt-2" />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !payment) {
    return (
      <StatusShell
        bannerTone="neutral"
        icon={
          <div className="h-12 w-12 rounded-xl bg-destructive/15 border border-destructive/30 text-destructive flex items-center justify-center">
            <AlertCircle className="h-6 w-6" />
          </div>
        }
        title="Payment link not found"
        subtitle="This payment link is invalid, expired, or no longer available. Ask the merchant for a new link."
      >
        <p className="text-xs text-muted-foreground leading-relaxed">
          If you already transferred funds, keep your UPI receipt or 12-digit UTR reference handy when contacting the merchant.
        </p>
      </StatusShell>
    );
  }

  const pageUrl = typeof window !== "undefined" ? window.location.href : "";

  if (payment.status === "CONFIRMED") {
    return (
      <StatusShell
        bannerTone="confirmed"
        icon={
          <div className="h-12 w-12 rounded-xl bg-brand-panel-accent text-[#0A0C09] flex items-center justify-center">
            <CheckCircle2 className="h-6 w-6" />
          </div>
        }
        title="Payment confirmed"
        subtitle={
          <>
            Verified by <span className="font-semibold text-brand-panel-foreground">{payment.merchantName}</span>.
          </>
        }
      >
        <div className="flex items-end justify-between gap-4 pb-5 border-b border-border">
          <div>
            <p className="text-xs text-muted-foreground">Amount paid</p>
            <p className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground tabular-nums mt-1">
              {formatRupees(payment.amount, 2)}
            </p>
          </div>
          <span className="text-xs font-semibold text-success inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Verified
          </span>
        </div>

        <dl className="divide-y divide-border text-sm">
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-muted-foreground text-xs">Order ID</dt>
            <dd className="font-mono font-medium text-foreground text-xs">{payment.orderId}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-muted-foreground text-xs">Transaction ID</dt>
            <dd className="font-mono font-medium text-foreground text-xs truncate">
              {payment.transactionId}
            </dd>
          </div>
          {payment.utrNumber && (
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted-foreground text-xs">Bank UTR</dt>
              <dd className="font-mono font-semibold text-success text-xs tabular-nums">
                {payment.utrNumber}
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-muted-foreground text-xs">Merchant</dt>
            <dd className="font-medium text-foreground text-xs truncate">{payment.merchantName}</dd>
          </div>
        </dl>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 no-print">
          <CopyButton
            value={payment.utrNumber || payment.transactionId}
            label="Copy reference"
            variant="secondary"
            size="default"
            className="w-full"
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
            className="w-full"
          >
            <Printer className="h-4 w-4" />
            <span>Print receipt</span>
          </Button>
        </div>
      </StatusShell>
    );
  }

  if (payment.status === "REJECTED") {
    return (
      <StatusShell
        bannerTone="rejected"
        icon={
          <div className="h-12 w-12 rounded-xl bg-destructive text-destructive-foreground flex items-center justify-center">
            <XCircle className="h-6 w-6" />
          </div>
        }
        title="Payment declined"
        subtitle={
          <>
            {payment.merchantName} could not confirm this transaction. If funds left your account, share your order ID and UTR with the merchant.
          </>
        }
      >
        <dl className="divide-y divide-border text-xs">
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-muted-foreground">Amount</dt>
            <dd className="font-semibold text-foreground text-sm tabular-nums">
              {formatRupees(payment.amount, 2)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-muted-foreground">Order ID</dt>
            <dd className="font-mono font-medium text-foreground">{payment.orderId}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-muted-foreground">Transaction ID</dt>
            <dd className="font-mono text-foreground truncate">{payment.transactionId}</dd>
          </div>
          {payment.utrNumber && (
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Submitted UTR</dt>
              <dd className="font-mono text-foreground tabular-nums">{payment.utrNumber}</dd>
            </div>
          )}
        </dl>

        <CopyButton
          value={payment.orderId}
          label="Copy order ID"
          variant="outline"
          size="default"
          className="w-full"
        />
      </StatusShell>
    );
  }

  const hasSubmitted = !!submittedUtr || !!payment.utrNumber;
  const currentUtr = submittedUtr || payment.utrNumber || "";

  if (hasSubmitted) {
    return (
      <StatusShell
        bannerTone="moss"
        icon={
          <div className="h-12 w-12 rounded-xl bg-brand-panel-accent text-[#0A0C09] flex items-center justify-center">
            <Clock className="h-6 w-6" />
          </div>
        }
        title="Verification in progress"
        subtitle={
          <>
            Your UTR has been sent to <span className="font-semibold text-brand-panel-foreground">{payment.merchantName}</span>. This page updates automatically once verified.
          </>
        }
      >
        <div className="flex items-end justify-between gap-4 pb-5 border-b border-border">
          <div>
            <p className="text-xs text-muted-foreground">Amount submitted</p>
            <p className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground tabular-nums mt-1">
              {formatRupees(payment.amount, 2)}
            </p>
          </div>
          <span className="text-xs font-medium text-warning">Pending review</span>
        </div>

        <dl className="divide-y divide-border text-xs">
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-muted-foreground">Submitted UTR</dt>
            <dd className="font-mono font-semibold text-primary text-sm tabular-nums">
              {currentUtr}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-muted-foreground">Order ID</dt>
            <dd className="font-mono font-medium text-foreground">{payment.orderId}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-muted-foreground">Transaction ID</dt>
            <dd className="font-mono text-foreground truncate">{payment.transactionId}</dd>
          </div>
          {(customerName || payment.customerName) && (
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Customer</dt>
              <dd className="font-medium text-foreground truncate">
                {customerName || payment.customerName}
              </dd>
            </div>
          )}
        </dl>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <CopyButton
            value={currentUtr}
            label="Copy UTR"
            variant="secondary"
            size="default"
            className="w-full"
          />
          <CopyButton
            value={pageUrl}
            label="Copy status link"
            variant="outline"
            size="default"
            className="w-full"
          />
        </div>

        <p className="text-xs text-center text-muted-foreground">
          Bookmark this link or keep the tab open to check confirmation automatically.
        </p>
      </StatusShell>
    );
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background p-4 sm:p-6 lg:p-8 font-sans text-foreground">
      <div className="w-full max-w-4xl space-y-4">
        <div className="rounded-2xl bg-card border border-border overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left summary panel (#2D3F0E deep moss in dark mode) */}
          <aside className="md:col-span-5 bg-brand-panel text-brand-panel-foreground p-6 sm:p-8 flex flex-col justify-between gap-8 border-b md:border-b-0 md:border-r border-brand-panel-border">
            <div className="space-y-7">
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2.5">
                  <span className="h-8 w-8 rounded-lg bg-brand-panel-accent text-[#0A0C09] flex items-center justify-center shrink-0">
                    <BsQrCode className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-bold tracking-tight">Free Pi</span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-brand-panel-muted">
                  <ShieldCheck className="h-3.5 w-3.5 text-brand-panel-accent" />
                  Direct UPI
                </span>
              </div>

              <div>
                <p className="text-xs text-brand-panel-muted">Paying</p>
                <p className="text-base font-semibold text-brand-panel-foreground mt-0.5 truncate">
                  {payment.merchantName}
                </p>
                <p className="text-4xl font-bold tracking-tight text-brand-panel-foreground tabular-nums mt-3">
                  {formatRupees(payment.amount, 2)}
                </p>
                {payment.description && (
                  <p className="text-xs text-brand-panel-muted mt-2 leading-relaxed">
                    {payment.description}
                  </p>
                )}
              </div>

              <StepRail step={step} />
            </div>

            <div className="hidden md:block pt-5 border-t border-brand-panel-border space-y-2 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-brand-panel-muted">Order ID</span>
                <span className="font-mono text-brand-panel-foreground truncate">
                  {payment.orderId}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-brand-panel-muted">Reference</span>
                <span className="font-mono text-brand-panel-foreground tabular-nums">
                  {payment.transactionId.slice(-8)}
                </span>
              </div>
              {customerName.trim() && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-brand-panel-muted">Payer</span>
                  <span className="text-brand-panel-foreground truncate">
                    {customerName.trim()}
                  </span>
                </div>
              )}
              <p className="text-[11px] text-brand-panel-muted pt-2">
                Settles directly to the merchant&apos;s UPI ID with zero platform fees.
              </p>
            </div>
          </aside>

          {/* Right interactive checkout panel (#1B1F1A surface) */}
          <section className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <p className="text-xs font-mono font-medium text-primary mb-1.5">Step 1 of 3</p>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                    Enter your details
                  </h1>
                  <p className="text-sm text-muted-foreground mt-1">
                    So {payment.merchantName} can match your transfer and send confirmation.
                  </p>
                </div>

                <form onSubmit={handleStep1Submit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="pay-name" className="text-xs font-medium text-foreground block">
                      Full name
                    </label>
                    <Input
                      id="pay-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        if (nameError) setNameError(null);
                      }}
                      placeholder="Aarav Sharma"
                      disabled={savingDetails}
                      className="h-11 rounded-lg bg-background text-sm"
                    />
                    {nameError && <p className="text-xs text-destructive">{nameError}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pay-email" className="text-xs font-medium text-foreground block">
                      Email address
                    </label>
                    <Input
                      id="pay-email"
                      type="email"
                      value={customerEmail}
                      onChange={(e) => {
                        setCustomerEmail(e.target.value);
                        if (emailError) setEmailError(null);
                      }}
                      placeholder="name@example.com"
                      disabled={savingDetails}
                      className="h-11 rounded-lg bg-background text-sm"
                    />
                    {emailError && <p className="text-xs text-destructive">{emailError}</p>}
                  </div>

                  {detailsError && (
                    <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{detailsError}</span>
                    </div>
                  )}

                  <Button type="submit" size="lg" disabled={savingDetails} className="w-full mt-2">
                    <span>{savingDetails ? "Saving details..." : "Continue to payment"}</span>
                    {!savingDetails && <ArrowRight className="h-4 w-4" />}
                  </Button>
                </form>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono font-medium text-primary mb-1.5">Step 2 of 3</p>
                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                      Scan and pay
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1">
                      Open Google Pay, PhonePe, Paytm, or any UPI app to complete payment.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer pt-1"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                </div>

                {/* High-contrast QR mat */}
                <div className="rounded-xl bg-background border border-border p-5 flex flex-col items-center gap-4">
                  <div className="bg-white p-3.5 rounded-xl">
                    <img
                      src={payment.qrCodeDataUrl}
                      alt="UPI Payment QR Code"
                      referrerPolicy="no-referrer"
                      className="w-48 h-48 sm:w-52 sm:h-52 object-contain"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 w-full max-w-xs">
                    <Button asChild variant="outline" size="sm" className="w-full">
                      <a
                        href={payment.qrCodeDataUrl}
                        download={`upi-qr-${payment.orderId}.png`}
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download QR</span>
                      </a>
                    </Button>
                    <CopyButton
                      value={(payment.amount / 100).toFixed(2)}
                      label="Copy amount"
                      variant="outline"
                      size="sm"
                      className="w-full"
                    />
                  </div>
                </div>

                {/* Action button layout */}
                <div className="space-y-2.5">
                  <Button asChild size="lg" className="w-full">
                    <a href={payment.upiIntentUrl}>
                      <Smartphone className="h-4 w-4" />
                      <span>Open in UPI app</span>
                    </a>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => setStep(3)}
                    className="w-full"
                  >
                    <span>I have paid — enter UTR reference</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono font-medium text-primary mb-1.5">Step 3 of 3</p>
                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                      Enter UTR reference
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1">
                      Submit your transaction reference so {payment.merchantName} can confirm your order.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer pt-1"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>QR</span>
                  </button>
                </div>

                <UtrForm
                  transactionId={payment.transactionId}
                  customerName={customerName}
                  customerEmail={customerEmail}
                  onSuccess={(utr) => setSubmittedUtr(utr)}
                />
              </div>
            )}
          </section>
        </div>

        {/* Mobile footer reference metadata */}
        <div className="md:hidden px-1 flex items-center justify-between text-[11px] font-mono text-muted-foreground">
          <span>Order {payment.orderId}</span>
          <span>Ref {payment.transactionId.slice(-8)}</span>
        </div>
      </div>
    </div>
  );
}
