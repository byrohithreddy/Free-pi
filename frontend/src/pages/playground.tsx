import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Zap,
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

  const origin = typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";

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
    toast({ title: "Copied", description: `${type === "curl" ? "cURL snippet" : "JSON response"} copied.` });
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

      const response = await fetch("/api/payments", {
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
          title: "Payment Request Failed",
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
        title: "Payment Created",
        description: `Transaction ${transactionId} ready (${durationMs}ms).`,
      });

      if (autoRedirect) {
        setLocation(`/pay/${encodeURIComponent(transactionId)}`);
      }
    } catch {
      setErrorMessage("Network error while calling /api/payments.");
      toast({
        title: "Network Error",
        description: "Unable to reach the payment API.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const content = (
    <div className="workspace-page playground-page flex-1 space-y-6 sm:space-y-8 p-4 sm:p-8 max-w-6xl mx-auto w-full">
      {/* Header */}
      <div className="workspace-page-header pb-3 border-b border-border/60 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="page-kicker text-[11px] font-bold uppercase tracking-wider text-primary px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20">
              Live API Tester
            </span>
            <span className="text-xs text-muted-foreground">• Real-time checkout simulation</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            API Playground
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Enter your Secret API Key and payment details to call <code className="font-mono text-foreground">POST /api/payments</code> and jump straight to the live UPI payment page.
          </p>
        </div>

        <Link href={merchant ? "/api-keys" : "/login"}>
          <Button variant="outline" size="sm" className="rounded-xl text-xs font-bold gap-2">
            <KeyRound className="h-3.5 w-3.5" />
            <span>{merchant ? "Manage API Keys" : "Sign In"}</span>
          </Button>
        </Link>
      </div>

      {/* Main Split Grid */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Request Form */}
        <Card className="lg:col-span-6 glass-card rounded-3xl border-border/80 overflow-hidden shadow-sm">
          <CardHeader className="pb-3 border-b border-border/60">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
              <FlaskConical className="h-4 w-4 text-primary" />
              <span>Payment Request</span>
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Runs the exact same endpoint your server will call in production.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 sm:p-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Secret Key */}
              <div className="space-y-1.5">
                <Label htmlFor="pg-api-key" className="text-xs font-bold text-foreground">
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
                    className="pr-10 h-11 rounded-xl font-mono text-xs bg-muted/40"
                    disabled={isSubmitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={showKey ? "Hide API key" : "Show API key"}
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  Kept only in memory for this test — never saved in browser storage.
                </p>
              </div>

              {/* Amount & Order ID */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pg-amount" className="text-xs font-bold text-foreground flex items-center justify-between">
                    <span>Amount (₹ INR)</span>
                    <span className="font-mono text-[10px] text-primary">
                      {amountPaise > 0 ? `${amountPaise.toLocaleString("en-IN")} paise` : "—"}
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
                    className="h-11 rounded-xl font-mono text-sm font-bold bg-muted/40"
                    disabled={isSubmitting}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pg-order-id" className="text-xs font-bold text-foreground">
                    Order ID
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="pg-order-id"
                      value={orderId}
                      onChange={(e) => setOrderId(e.target.value)}
                      placeholder="ORD-TEST-123"
                      className="h-11 rounded-xl font-mono text-xs bg-muted/40"
                      disabled={isSubmitting}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setOrderId(generateOrderId())}
                      className="h-11 w-11 shrink-0 rounded-xl"
                      title="Generate new Order ID"
                      disabled={isSubmitting}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <Label htmlFor="pg-description" className="text-xs font-bold text-foreground">
                  Description <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  id="pg-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Pro Plan Subscription"
                  maxLength={250}
                  className="h-11 rounded-xl text-xs bg-muted/40"
                  disabled={isSubmitting}
                />
              </div>

              {/* Optional Idempotency Key */}
              <div className="space-y-1.5">
                <Label htmlFor="pg-idempotency" className="text-xs font-bold text-foreground">
                  Idempotency-Key <span className="text-muted-foreground font-normal">(optional header)</span>
                </Label>
                <Input
                  id="pg-idempotency"
                  value={idempotencyKey}
                  onChange={(e) => setIdempotencyKey(e.target.value)}
                  placeholder="e.g. req-1001 (prevents duplicate retries)"
                  maxLength={128}
                  className="h-10 rounded-xl font-mono text-xs bg-muted/40"
                  disabled={isSubmitting}
                />
              </div>

              {/* Redirect toggle */}
              <label className="flex items-center gap-2.5 text-xs text-muted-foreground cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={autoRedirect}
                  onChange={(e) => setAutoRedirect(e.target.checked)}
                  className="h-4 w-4 rounded accent-primary"
                />
                <span>Open the live payment page immediately after creating the request</span>
              </label>

              {errorMessage && (
                <Alert variant="destructive" className="rounded-xl py-2.5">
                  <AlertDescription className="text-xs font-medium">{errorMessage}</AlertDescription>
                </Alert>
              )}

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-sm gap-2 shadow-lg shadow-primary/20"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating Payment...</span>
                  </>
                ) : (
                  <>
                    <Zap className="h-4 w-4" />
                    <span>Pay Now</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Live Code & Response Inspector */}
        <div className="lg:col-span-6 space-y-6">
          <Card className="glass-card rounded-3xl border-border/80 overflow-hidden shadow-sm">
            <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
                  <Terminal className="h-4 w-4 text-primary" />
                  <span>Live cURL Request</span>
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Updates live as you edit the fields. Secret key is masked here.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleCopy(curlPreview, "curl")}
                className="rounded-xl text-xs font-bold gap-1.5 shrink-0"
              >
                {copied === "curl" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>Copy</span>
              </Button>
            </CardHeader>
            <CardContent className="p-5">
              <pre className="p-4 rounded-xl bg-muted/50 text-foreground font-mono text-[11px] leading-relaxed overflow-x-auto border border-border">
                {curlPreview}
              </pre>
            </CardContent>
          </Card>

          <Card className="glass-card rounded-3xl border-border/80 overflow-hidden shadow-sm">
            <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="text-base font-bold text-foreground">API Response</CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  {result
                    ? `Completed in ${result.durationMs}ms${result.requestId ? ` • ID ${result.requestId.slice(0, 12)}` : ""}`
                    : "Click Pay Now to inspect the live response or redirect to checkout."}
                </CardDescription>
              </div>
              {result && (
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg border ${
                      result.ok
                        ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                        : "bg-rose-500/10 text-rose-500 border-rose-500/30"
                    }`}
                  >
                    HTTP {result.status}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopy(result.body ? JSON.stringify(result.body, null, 2) : result.rawText, "json")}
                    className="rounded-xl text-xs font-bold gap-1.5"
                  >
                    {copied === "json" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>Copy</span>
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              {result ? (
                <>
                  <pre className="p-4 rounded-xl bg-muted/50 text-foreground font-mono text-[11px] leading-relaxed overflow-x-auto max-h-72 border border-border">
                    {result.body ? JSON.stringify(result.body, null, 2) : result.rawText || "(empty body)"}
                  </pre>
                  {result.ok && typeof result.body?.transactionId === "string" && (
                    <Button
                      type="button"
                      onClick={() => setLocation(`/pay/${encodeURIComponent(result.body!.transactionId)}`)}
                      className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs gap-2"
                    >
                      <span>Open Live Payment Page</span>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                  No request sent yet. Paste your <code className="font-mono text-foreground">sk_live_</code> key, set an amount, and click <strong className="text-foreground">Pay Now</strong>.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );

  if (merchant) {
    return <AppLayout>{content}</AppLayout>;
  }

  return (
    <div className="min-h-screen w-full bg-background text-foreground font-sans flex flex-col">
      <header className="h-16 border-b border-border/60 bg-background/80 backdrop-blur-md sticky top-0 z-20 px-4 sm:px-8 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-primary to-emerald-400 flex items-center justify-center shadow-md shadow-primary/20">
            <BsQrCode className="h-5 w-5 text-slate-950" />
          </div>
          <span className="text-lg font-extrabold tracking-tight text-foreground">Free Pi</span>
        </Link>
        <Link href="/">
          <Button variant="ghost" size="sm" className="rounded-xl text-xs font-semibold gap-1.5">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Button>
        </Link>
      </header>
      {content}
    </div>
  );
}
