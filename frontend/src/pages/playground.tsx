import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { getApiBaseUrl, resolveApiUrl } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { BsQrCode } from "react-icons/bs";

type PlaygroundResult = {
  status: number;
  ok: boolean;
  durationMs: number;
  requestId: string | null;
  body: Record<string, any> | null;
  rawText: string;
};

function generateOrderId() {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `ORD-TEST-${rand}`;
}

function escapeSingleQuotes(value: string) {
  return value.replace(/'/g, "'\\''");
}

export default function ApiPlayground() {
  const { merchant } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  // Keep secret API key strictly in component memory (never stored in browser storage)
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [amountRupees, setAmountRupees] = useState("100");
  const [orderId, setOrderId] = useState(() => generateOrderId());
  const [description, setDescription] = useState("API Playground Test Payment");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [autoRedirect, setAutoRedirect] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<PlaygroundResult | null>(null);
  const [copied, setCopied] = useState<"curl" | "json" | null>(null);

  const amountPaise = useMemo(() => {
    const parsed = Number(amountRupees);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.round(parsed * 100);
  }, [amountRupees]);

  const requestPayload = useMemo(() => {
    const payload: Record<string, string | number> = {
      amount: amountPaise,
      orderId: orderId.trim(),
    };
    if (description.trim()) {
      payload.description = description.trim();
    }
    return payload;
  }, [amountPaise, orderId, description]);

  const maskedKey = useMemo(() => {
    const trimmed = apiKey.trim();
    if (!trimmed) return "sk_live_your_secret_key";
    if (trimmed.length <= 14) return "sk_live_••••••";
    return `${trimmed.slice(0, 10)}••••••${trimmed.slice(-4)}`;
  }, [apiKey]);

  const origin =
    getApiBaseUrl() ||
    (typeof window !== "undefined" ? window.location.origin : "https://your-domain.com");

  const curlPreview = useMemo(() => {
    const lines = [
      `curl -X POST ${origin}/api/payments \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -H "X-API-Key: ${maskedKey}" \\`,
    ];
    if (idempotencyKey.trim()) {
      lines.push(`  -H "Idempotency-Key: ${idempotencyKey.trim()}" \\`);
    }
    lines.push(`  -d '${escapeSingleQuotes(JSON.stringify(requestPayload, null, 2))}'`);
    return lines.join("\n");
  }, [origin, maskedKey, idempotencyKey, requestPayload]);

  const handleCopy = (text: string, type: "curl" | "json") => {
    navigator.clipboard.writeText(text);
    setCopied(type);
    setTimeout(() => setCopied(null), 2000);
    toast({
      title: "Copied",
      description: `${type === "curl" ? "cURL snippet" : "JSON response"} copied.`,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedKey = apiKey.trim();
    if (!trimmedKey || !trimmedKey.startsWith("sk_live_")) {
      setErrorMessage("Enter a valid Secret API Key starting with sk_live_.");
      return;
    }

    if (!Number.isInteger(amountPaise) || amountPaise < 100 || amountPaise > 10000000) {
      setErrorMessage("Amount must be between ₹1.00 and ₹1,00,000.00.");
      return;
    }

    if (!orderId.trim()) {
      setErrorMessage("Order ID is required.");
      return;
    }

    setIsSubmitting(true);
    const startedAt = performance.now();

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-API-Key": trimmedKey,
      };
      if (idempotencyKey.trim()) {
        headers["Idempotency-Key"] = idempotencyKey.trim();
      }

      const response = await fetch(resolveApiUrl("/api/payments"), {
        method: "POST",
        headers,
        body: JSON.stringify(requestPayload),
      });

      const durationMs = Math.round(performance.now() - startedAt);
      const rawText = await response.text();
      let parsed: Record<string, any> | null = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = null;
      }

      setResult({
        status: response.status,
        ok: response.ok,
        durationMs,
        requestId: response.headers.get("x-request-id"),
        body: parsed,
        rawText,
      });

      if (!response.ok) {
        const msg = parsed?.error || `Request failed with status ${response.status}`;
        setErrorMessage(msg);
        toast({
          title: "Payment request failed",
          description: msg,
          variant: "destructive",
        });
        return;
      }

      const transactionId = parsed?.transactionId;
      if (!transactionId || typeof transactionId !== "string") {
        setErrorMessage("Unexpected API response: missing transactionId.");
        return;
      }

      toast({
        title: "Payment created",
        description: `Transaction ${transactionId} ready (${durationMs}ms).`,
      });

      if (autoRedirect) {
        setLocation(`/pay/${encodeURIComponent(transactionId)}`);
      }
    } catch {
      setErrorMessage("Network error while calling /api/payments.");
      toast({
        title: "Network error",
        description: "Unable to reach the payment API.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const content = (
    <div className="workspace-page flex-1 space-y-6 p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
      {/* Header */}
      <div className="workspace-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            API Playground
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Test{" "}
            <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded text-foreground">
              POST /api/payments
            </code>{" "}
            with your secret key and launch the live checkout page.
          </p>
        </div>

        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-9 px-3.5 rounded-lg text-xs font-medium gap-1.5 self-start sm:self-auto"
        >
          <Link href={merchant ? "/api-keys" : "/login"}>
            <KeyRound className="h-3.5 w-3.5" />
            <span>{merchant ? "Manage API keys" : "Sign in"}</span>
          </Link>
        </Button>
      </div>

      {/* Split Workspace */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        {/* Request Form */}
        <div className="lg:col-span-6 rounded-xl bg-card border border-border overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Request parameters</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Calls the live payment creation endpoint directly.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pg-api-key" className="text-xs font-medium text-foreground">
                Secret API Key (<span className="font-mono">X-API-Key</span>)
              </Label>
              <div className="relative">
                <Input
                  id="pg-api-key"
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk_live_..."
                  autoComplete="off"
                  spellCheck={false}
                  className="pr-10 h-10 rounded-lg font-mono text-xs bg-background"
                  disabled={isSubmitting}
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-success shrink-0" />
                Held only in memory for this session — never written to browser storage.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor="pg-amount"
                  className="text-xs font-medium text-foreground flex items-center justify-between"
                >
                  <span>Amount (₹ INR)</span>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {amountPaise > 0 ? `${amountPaise.toLocaleString("en-IN")} p` : "—"}
                  </span>
                </Label>
                <Input
                  id="pg-amount"
                  type="number"
                  min="1"
                  max="100000"
                  step="0.01"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  placeholder="100"
                  className="h-10 rounded-lg font-mono text-sm bg-background tabular-nums"
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pg-order-id" className="text-xs font-medium text-foreground">
                  Order ID
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="pg-order-id"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    placeholder="ORD-TEST-123"
                    className="h-10 rounded-lg font-mono text-xs bg-background"
                    disabled={isSubmitting}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setOrderId(generateOrderId())}
                    className="h-10 w-10 shrink-0 rounded-lg"
                    aria-label="Generate new Order ID"
                    disabled={isSubmitting}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pg-description" className="text-xs font-medium text-foreground">
                Description <span className="text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Input
                id="pg-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Pro Plan Subscription"
                maxLength={250}
                className="h-10 rounded-lg text-xs bg-background"
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pg-idempotency" className="text-xs font-medium text-foreground">
                Idempotency-Key{" "}
                <span className="text-muted-foreground font-normal">(optional header)</span>
              </Label>
              <Input
                id="pg-idempotency"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                placeholder="req-1001"
                maxLength={128}
                className="h-10 rounded-lg font-mono text-xs bg-background"
                disabled={isSubmitting}
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-muted-foreground cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={autoRedirect}
                onChange={(e) => setAutoRedirect(e.target.checked)}
                className="h-4 w-4 rounded accent-primary"
              />
              <span>Open checkout page immediately after creating the payment</span>
            </label>

            {errorMessage && (
              <Alert variant="destructive" className="rounded-lg py-2.5">
                <AlertDescription className="text-xs">{errorMessage}</AlertDescription>
              </Alert>
            )}

            <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creating payment...</span>
                </>
              ) : (
                <>
                  <span>Pay now</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>
        </div>

        {/* Inspector */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl bg-card border border-border overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-foreground">cURL preview</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Secret key is masked in this snippet.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleCopy(curlPreview, "curl")}
                className="h-8 rounded-lg text-xs font-medium gap-1.5 shrink-0"
              >
                {copied === "curl" ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>Copy</span>
              </Button>
            </div>
            <div className="p-5">
              <pre className="p-4 rounded-lg bg-background text-foreground font-mono text-[11.5px] leading-relaxed overflow-x-auto border border-border">
                {curlPreview}
              </pre>
            </div>
          </div>

          <div className="rounded-xl bg-card border border-border overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Response</h2>
                <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                  {result
                    ? `${result.durationMs}ms${result.requestId ? ` · ${result.requestId.slice(0, 12)}` : ""}`
                    : "Send a request to inspect the live API response."}
                </p>
              </div>
              {result && (
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-xs font-mono font-semibold ${
                      result.ok ? "text-success" : "text-destructive"
                    }`}
                  >
                    HTTP {result.status}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      handleCopy(
                        result.body ? JSON.stringify(result.body, null, 2) : result.rawText,
                        "json"
                      )
                    }
                    className="h-8 rounded-lg text-xs font-medium gap-1.5"
                  >
                    {copied === "json" ? (
                      <Check className="h-3.5 w-3.5 text-success" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>Copy</span>
                  </Button>
                </div>
              )}
            </div>

            <div className="p-5 space-y-4">
              {result ? (
                <>
                  <pre className="p-4 rounded-lg bg-background text-foreground font-mono text-[11.5px] leading-relaxed overflow-x-auto max-h-72 border border-border">
                    {result.body
                      ? JSON.stringify(result.body, null, 2)
                      : result.rawText || "(empty body)"}
                  </pre>
                  {result.ok && typeof result.body?.transactionId === "string" && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      onClick={() =>
                        setLocation(`/pay/${encodeURIComponent(result.body!.transactionId)}`)
                      }
                      className="w-full"
                    >
                      <span>Open payment page</span>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                </>
              ) : (
                <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                  No request sent yet. Paste your{" "}
                  <code className="font-mono text-foreground">sk_live_</code> key, enter an amount, and select <strong className="text-foreground">Pay now</strong>.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (merchant) {
    return <AppLayout>{content}</AppLayout>;
  }

  return (
    <div className="min-h-screen w-full bg-background text-foreground font-sans flex flex-col">
      <header className="h-16 border-b border-border bg-background/95 backdrop-blur-sm sticky top-0 z-20 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2.5 text-foreground">
            <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
              <BsQrCode className="h-4 w-4" />
            </div>
            <span className="text-[15px] font-bold tracking-tight">Free Pi</span>
          </Link>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="h-9 text-xs font-medium gap-1.5">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to home</span>
              </Link>
            </Button>
            <Button asChild size="sm" className="h-9 text-xs font-medium">
              <Link href="/register">Get started</Link>
            </Button>
          </div>
        </div>
      </header>
      {content}
    </div>
  );
}
