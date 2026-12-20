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
} from "lucide-react";
import { BsQrCode } from "react-icons/bs";

const formatRupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);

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
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { mutate: submitUtr, isPending: loading } = useSubmitCustomerUtr({
    mutation: {
      onSuccess: (_data, variables) => {
        setSubmitted(true);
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

  if (submitted) {
    return (
      <div className="flex items-start gap-3 p-4 rounded-lg bg-success/10 border border-success/25">
        <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-foreground">UTR submitted</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            The merchant will match your reference number and confirm the payment.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Enter UTR reference</h3>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          Copy the 12-digit UPI transaction ID or UTR from your payment app receipt and paste it below.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-1">
          <Input
            type="text"
            value={utr}
            onChange={(e) => setUtr(e.target.value.replace(/[^a-zA-Z0-9]/g, ""))}
            placeholder="408512345678"
            maxLength={22}
            className="h-10 rounded-lg font-mono text-sm uppercase tracking-wider bg-background tabular-nums"
          />
          <div className="flex justify-between items-center text-[11px] text-muted-foreground font-mono">
            <span>Min 6 characters</span>
            <span>{utr.length}/22</span>
          </div>
        </div>

        <Button
          type="submit"
          disabled={loading || utr.trim().length < 6}
          className="w-full h-10 rounded-lg font-medium text-sm"
        >
          {loading ? "Submitting..." : "Submit UTR for verification"}
        </Button>
      </form>

      {error && <p className="text-xs font-medium text-destructive text-center">{error}</p>}
    </div>
  );
}

function StepIndicator({ step }: { step: 1 | 2 | 3 }) {
  const steps = [
    { num: 1, label: "Details" },
    { num: 2, label: "Pay" },
    { num: 3, label: "UTR" },
  ];

  return (
    <div className="flex items-center justify-between gap-2 pb-4 border-b border-border">
      {steps.map((s, idx) => {
        const completed = step > s.num;
        const active = step === s.num;
        return (
          <React.Fragment key={s.num}>
            <div className="flex items-center gap-1.5">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
                  completed
                    ? "bg-success text-success-foreground"
                    : active
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {completed ? "✓" : s.num}
              </span>
              <span
                className={`text-xs font-medium ${
                  active ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {s.label}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div className={`h-px flex-1 ${completed ? "bg-success/60" : "bg-border"}`} />
            )}
          </React.Fragment>
        );
      })}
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
        if (err?.status === 404) {
          setDetailsError(null);
          setStep(2);
          return;
        }
        setDetailsError(err.data?.error ?? "Unable to save your details. Please try again.");
      },
    },
  });

  useEffect(() => {
    const paymentStatus = payment?.status as string | undefined;
    if (paymentStatus === "UTR_SUBMITTED" || payment?.utrNumber) {
      setStep(3);
    }
  }, [payment?.status, payment?.utrNumber]);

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
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-4">
        <div className="w-full max-w-[420px] rounded-xl bg-card border border-border p-6 space-y-4">
          <Skeleton className="h-5 w-1/3 mx-auto" />
          <Skeleton className="h-10 w-1/2 mx-auto" />
          <Skeleton className="h-44 w-full rounded-lg mt-2" />
        </div>
      </div>
    );
  }

  if (isError || !payment) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-4 font-sans">
        <div className="w-full max-w-md rounded-xl bg-card border border-border p-8 text-center space-y-3">
          <div className="h-11 w-11 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">Payment link not found</h1>
          <p className="text-sm text-muted-foreground">
            This payment link is invalid, expired, or no longer available.
          </p>
        </div>
      </div>
    );
  }

  if (payment.status === "CONFIRMED") {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-4 font-sans">
        <div className="w-full max-w-md rounded-xl bg-card border border-border p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="h-12 w-12 rounded-full bg-success/10 text-success flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Payment confirmed</h1>
            <p className="text-sm text-muted-foreground">
              Your payment of{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {formatRupees(payment.amount)}
              </span>{" "}
              to {payment.merchantName} has been verified.
            </p>
          </div>

          <div className="rounded-lg bg-muted/40 p-4 border border-border text-xs space-y-2.5">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Order ID</span>
              <span className="font-mono font-medium text-foreground">{payment.orderId}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Transaction ID</span>
              <span className="font-mono font-medium text-foreground truncate">
                {payment.transactionId}
              </span>
            </div>
            {payment.utrNumber && (
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Bank UTR</span>
                <span className="font-mono font-semibold text-success tabular-nums">
                  {payment.utrNumber}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (payment.status === "REJECTED") {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-4 font-sans">
        <div className="w-full max-w-md rounded-xl bg-card border border-border p-8 text-center space-y-3">
          <div className="h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <XCircle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">Payment declined</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            The merchant did not confirm this transaction. If funds were debited from your account, contact {payment.merchantName} with order ID{" "}
            <span className="font-mono text-foreground">{payment.orderId}</span>.
          </p>
        </div>
      </div>
    );
  }

  const hasSubmitted = !!submittedUtr || !!payment.utrNumber;
  const currentUtr = submittedUtr || payment.utrNumber;

  if (hasSubmitted) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-4 font-sans">
        <div className="w-full max-w-md rounded-xl bg-card border border-border p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <Clock className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Verification in progress
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Your UTR has been sent to {payment.merchantName}. This page updates automatically once verified.
            </p>
          </div>

          <div className="rounded-lg bg-muted/40 p-4 border border-border text-xs space-y-2.5">
            <div className="flex justify-between items-center pb-2.5 border-b border-border">
              <span className="text-muted-foreground">Amount</span>
              <span className="text-base font-bold text-foreground tabular-nums">
                {formatRupees(payment.amount)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Submitted UTR</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {currentUtr}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Order ID</span>
              <span className="font-mono text-foreground">{payment.orderId}</span>
            </div>
          </div>

          <p className="text-xs text-center text-muted-foreground">
            Keep this page open or bookmark the link to check your status.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 font-sans text-foreground">
      <div className="w-full max-w-[420px] space-y-4">
        <div className="rounded-xl bg-card border border-border overflow-hidden">
          {/* Merchant & amount header */}
          <div className="px-6 py-5 border-b border-border bg-muted/25">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground mb-4">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <BsQrCode className="h-3.5 w-3.5 text-primary" />
                Free Pi Checkout
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                Direct UPI
              </span>
            </div>

            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Paying</p>
                <h1 className="text-base font-semibold text-foreground truncate">
                  {payment.merchantName}
                </h1>
              </div>
              <p className="text-3xl font-bold tracking-tight text-foreground tabular-nums shrink-0">
                {formatRupees(payment.amount)}
              </p>
            </div>

            {payment.description && (
              <p className="text-xs text-muted-foreground mt-2">{payment.description}</p>
            )}
          </div>

          {/* Step body */}
          <div className="p-6 space-y-5">
            <StepIndicator step={step} />

            {step === 1 && (
              <form onSubmit={handleStep1Submit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="pay-name" className="text-xs font-medium text-foreground block">
                    Full name
                  </label>
                  <Input
                    id="pay-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your name"
                    disabled={savingDetails}
                    className="h-10 rounded-lg bg-background text-sm"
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
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="name@example.com"
                    disabled={savingDetails}
                    className="h-10 rounded-lg bg-background text-sm"
                  />
                  {emailError && <p className="text-xs text-destructive">{emailError}</p>}
                </div>

                <Button
                  type="submit"
                  disabled={savingDetails}
                  className="w-full h-10 rounded-lg font-medium text-sm gap-1.5"
                >
                  <span>{savingDetails ? "Saving..." : "Continue to payment"}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>

                {detailsError && (
                  <p className="text-xs text-destructive text-center font-medium">{detailsError}</p>
                )}
              </form>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="flex flex-col items-center justify-center p-5 bg-muted/30 rounded-lg border border-border gap-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Scan with any UPI app
                  </p>
                  <div className="relative bg-white p-3 rounded-lg border border-border">
                    <img
                      src={payment.qrCodeDataUrl}
                      alt="UPI Payment QR Code"
                      referrerPolicy="no-referrer"
                      className="w-48 h-48 object-contain"
                    />
                  </div>
                  <a
                    href={payment.qrCodeDataUrl}
                    download={`upi-qr-${payment.orderId}.png`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download QR code
                  </a>
                </div>

                <div className="space-y-2">
                  <Button asChild className="w-full h-10 rounded-lg font-medium text-sm gap-2">
                    <a href={payment.upiIntentUrl}>
                      <Smartphone className="h-4 w-4" />
                      <span>Open in UPI app</span>
                    </a>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep(3)}
                    className="w-full h-10 rounded-lg text-xs font-medium"
                  >
                    I have paid — enter UTR reference
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to QR code</span>
                </button>

                <UtrForm
                  transactionId={payment.transactionId}
                  customerName={customerName}
                  customerEmail={customerEmail}
                  onSuccess={(utr) => setSubmittedUtr(utr)}
                />
              </div>
            )}
          </div>
        </div>

        <div className="px-1 flex items-center justify-between text-[11px] font-mono text-muted-foreground">
          <span>Order {payment.orderId}</span>
          <span>Ref {payment.transactionId.slice(-8)}</span>
        </div>
      </div>
    </div>
  );
}
