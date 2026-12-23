import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  Check,
  Copy,
  FlaskConical,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  ArrowRight,
  Lock,
  Globe,
  Code2,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type CodeLang = "curl" | "node" | "python" | "php";
type DocTab = "quickstart" | "endpoints" | "reference" | "errors";

interface ApiDocsSectionProps {
  variant?: "landing" | "dashboard";
  publicKey?: string;
  baseUrl?: string;
}

const INTEGRATION_STEPS = [
  {
    num: "01",
    title: "Save your secret key on your server",
    description:
      "After registering or rotating keys, copy your sk_live_ secret key into a server environment variable like FREE_PI_SECRET_KEY. Never place it in frontend React, HTML, or mobile code.",
  },
  {
    num: "02",
    title: "Create a payment link via API",
    description:
      "When a customer clicks Checkout, your backend sends POST /api/payments with X-API-Key, the amount in paise (₹1 = 100), a unique orderId, and an optional Idempotency-Key.",
  },
  {
    num: "03",
    title: "Redirect the customer to paymentUrl",
    description:
      "Send the browser to the returned paymentUrl. Free Pi hosts the customer details form, scannable UPI QR code, mobile UPI app deep link, and UTR submission screen.",
  },
  {
    num: "04",
    title: "Check status & verify the UTR",
    description:
      "After checking your bank or UPI app, confirm or reject the UTR inside the dashboard. Your backend can poll POST /api/check-status with the order_id to read the latest status.",
  },
];

const PAYMENT_HEADERS = [
  {
    name: "X-API-Key",
    type: "string",
    required: true,
    description:
      "Your sk_live_... secret API key (server-side only). Do not pass the pk_live_ public key here.",
  },
  {
    name: "Content-Type",
    type: "string",
    required: true,
    description: "Must be application/json.",
  },
  {
    name: "Idempotency-Key",
    type: "string",
    required: false,
    description:
      "Optional 1–128 char key (letters, numbers, _, -, :, .). Reusing the same key safely returns the original payment (HTTP 200) instead of creating a duplicate.",
  },
];

const PAYMENT_BODY_FIELDS = [
  {
    name: "amount",
    type: "integer",
    required: true,
    description:
      "Payment amount in paise (₹1.00 = 100). Must be a whole integer between 100 (₹1.00) and 10000000 (₹1,00,000.00).",
  },
  {
    name: "orderId",
    type: "string",
    required: true,
    description:
      "Your unique order ID (1–100 chars: letters, numbers, _, -, .). Also used later with POST /api/check-status.",
  },
  {
    name: "description",
    type: "string",
    required: false,
    description: "Optional memo (up to 250 chars) displayed to the payer on checkout.",
  },
];

const RESPONSE_FIELDS = [
  { name: "transactionId", meaning: "Unique Free Pi transaction ID (e.g. TXN_20261220_89AB12CD)." },
  { name: "paymentUrl", meaning: "Hosted checkout URL. Redirect your customer here to pay." },
  { name: "redirectUrl", meaning: "Alias matching paymentUrl for convenience." },
  { name: "amount", meaning: "Confirmed integer amount in paise echoed back." },
  { name: "orderId", meaning: "Your original orderId reference." },
  { name: "qrCodeDataUrl", meaning: "Direct image URL for the scannable UPI QR code." },
  { name: "upiIntentUrl", meaning: "Raw upi://pay?... link for mobile app deep linking." },
  { name: "receivingUpiId", meaning: "Exact UPI ID selected for this payment (rotates when Dynamic UPI Rotation is enabled)." },
  { name: "status", meaning: "Initial status is always PENDING until you verify the UTR." },
];

const PAISE_EXAMPLES = [
  { rupees: "₹1.00", paise: "100", note: "Minimum allowed" },
  { rupees: "₹49.50", paise: "4950", note: "Use Math.round(49.5 * 100)" },
  { rupees: "₹499.00", paise: "49900", note: "Standard SaaS plan" },
  { rupees: "₹1,00,000.00", paise: "10000000", note: "Maximum allowed" },
];

const ENDPOINT_GROUPS = [
  {
    title: "Payment Creation (Server-side)",
    auth: "X-API-Key: sk_live_...",
    authTone: "primary" as const,
    endpoints: [
      {
        method: "POST",
        path: "/api/payments",
        summary: "Create a hosted UPI payment link. Supports Idempotency-Key. Also accepts merchant JWT Bearer auth.",
      },
    ],
  },
  {
    title: "Public Status & Checkout",
    auth: "No key required",
    authTone: "muted" as const,
    endpoints: [
      {
        method: "POST",
        path: "/api/check-status",
        summary: 'Check order status using { "order_id": "ORD-1042" }. Returns { status, created_at } (cached 3s).',
      },
      {
        method: "GET",
        path: "/api/public/payment/:transactionId",
        summary: "Read checkout metadata, QR URL, UPI intent link, and status (cached 3s).",
      },
      {
        method: "POST",
        path: "/api/public/payment/:transactionId/customer",
        summary: "Save payer customerName (2–100 letters/spaces) and customerEmail before payment.",
      },
      {
        method: "POST",
        path: "/api/public/payment/:transactionId/utr",
        summary: "Submit utrNumber (6–22 alphanumeric), customerName, and customerEmail for merchant review.",
      },
    ],
  },
  {
    title: "Merchant Dashboard Operations",
    auth: "Authorization: Bearer <jwt>",
    authTone: "secondary" as const,
    endpoints: [
      {
        method: "GET",
        path: "/api/payments",
        summary: "List merchant payments. Query params: status (PENDING|CONFIRMED|REJECTED), search, page, limit (max 500).",
      },
      {
        method: "GET",
        path: "/api/payments/:transactionId",
        summary: "Fetch full details for a single transaction owned by the signed-in merchant.",
      },
      {
        method: "POST",
        path: "/api/payments/:transactionId/confirm",
        summary: "Atomically mark a pending payment CONFIRMED. Optional body: { utrNumber, notes }.",
      },
      {
        method: "POST",
        path: "/api/payments/confirm-by-utr",
        summary: 'Find and confirm a pending payment matching { "utrNumber": "408512345678" }.',
      },
      {
        method: "POST",
        path: "/api/payments/:transactionId/reject",
        summary: "Atomically mark a pending payment REJECTED. Optional body: { notes }.",
      },
      {
        method: "GET",
        path: "/api/merchant/rotation",
        summary: "Read Dynamic UPI Rotation settings, active pool (up to 3 UPI IDs), and per-UPI usage stats.",
      },
      {
        method: "PUT",
        path: "/api/merchant/rotation",
        summary: "Update rotation toggle, mode (RANDOM|ROUND_ROBIN), and up to 2 backup UPI IDs.",
      },
    ],
  },
];

const ERROR_ROWS = [
  {
    code: "400",
    label: "VALIDATION_ERROR",
    cause: "Invalid JSON, amount not an integer between 100 and 10000000, bad orderId, or invalid Idempotency-Key.",
    fix: "Convert rupees to integer paise with Math.round(amount * 100) and restrict orderId to letters, numbers, _, -, and dots.",
  },
  {
    code: "400",
    label: "MERCHANT_PROFILE_INCOMPLETE",
    cause: "Your business name or UPI ID is missing.",
    fix: "Open Settings and save both Business name and Recipient UPI ID.",
  },
  {
    code: "401",
    label: "Unauthorized",
    cause: "Missing key, rotated/revoked secret key, or using pk_live_ instead of sk_live_.",
    fix: "Send your active sk_live_ secret key in the X-API-Key header.",
  },
  {
    code: "404",
    label: "NOT_FOUND",
    cause: "Unknown transactionId or order_id.",
    fix: "Double-check the exact ID returned when the payment was created.",
  },
  {
    code: "409",
    label: "ALREADY_PROCESSED",
    cause: "The payment was already confirmed or rejected in another request.",
    fix: "Fetch the latest payment status before retrying state changes.",
  },
  {
    code: "429",
    label: "Rate Limited",
    cause: "Too many requests from the same IP within one minute.",
    fix: "Respect the Retry-After header and apply short exponential backoff.",
  },
];

const RATE_LIMITS = [
  { group: "POST /api/auth/login & register", limit: "25 / min per IP" },
  { group: "POST /api/public/payment/*", limit: "30 / min per IP" },
  { group: "POST /api/payments*", limit: "120 / min per IP" },
  { group: "All other API routes", limit: "180 / min per IP" },
];

const BEST_PRACTICES = [
  "Keep sk_live_ keys only in server environment variables (.env) — never in frontend JS, React, or mobile binaries.",
  "Always send an Idempotency-Key (for example, order_1042_v1) so network retries never create duplicate payment links.",
  "Always verify the actual credit in your bank or UPI app before confirming a customer-submitted UTR.",
  "Rotate your secret key immediately from API Keys if it is ever pasted into a public repo, chat, or browser script.",
];

function CopyInlineButton({
  value,
  label = "Copy",
  id,
  copiedId,
  onCopy,
}: {
  value: string;
  label?: string;
  id: string;
  copiedId: string | null;
  onCopy: (id: string, value: string) => void;
}) {
  const active = copiedId === id;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => onCopy(id, value)}
      className="h-8 px-3 shrink-0"
    >
      {active ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
      <span>{active ? "Copied" : label}</span>
    </Button>
  );
}

function MethodTag({ method }: { method: string }) {
  const isPost = method === "POST";
  return (
    <span
      className={`font-mono text-[11px] font-semibold shrink-0 w-11 ${
        isPost ? "text-primary" : "text-muted-foreground"
      }`}
    >
      {method}
    </span>
  );
}

export function ApiDocsSection({
  variant = "landing",
  publicKey,
  baseUrl,
}: ApiDocsSectionProps) {
  const [activeTab, setActiveTab] = useState<DocTab>("quickstart");
  const [codeLang, setCodeLang] = useState<CodeLang>("curl");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const origin = useMemo(() => {
    if (baseUrl) return baseUrl.replace(/\/+$/, "");
    if (typeof window !== "undefined") return window.location.origin;
    return "https://your-domain.com";
  }, [baseUrl]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard may be unavailable in restricted frames
    }
  };

  const envSnippet = `FREE_PI_API_URL=${origin}\nFREE_PI_SECRET_KEY=sk_live_your_secret_key${
    publicKey ? `\nFREE_PI_PUBLIC_KEY=${publicKey}` : ""
  }`;

  const createSnippets: Record<CodeLang, string> = useMemo(
    () => ({
      curl: `curl -X POST ${origin}/api/payments \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: $FREE_PI_SECRET_KEY" \\
  -H "Idempotency-Key: order_1042" \\
  -d '{
    "amount": 49900,
    "orderId": "ORD-1042",
    "description": "Pro Plan — Monthly"
  }'`,
      node: `// Node.js / Express backend route (never run this in the browser)
app.post("/checkout", async (req, res) => {
  const orderId = "ORD-1042";
  const amountRupees = 499;

  const response = await fetch("${origin}/api/payments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": process.env.FREE_PI_SECRET_KEY,
      "Idempotency-Key": orderId,
    },
    body: JSON.stringify({
      amount: Math.round(amountRupees * 100), // ₹499 -> 49900 paise
      orderId,
      description: "Pro Plan — Monthly",
    }),
  });

  const payment = await response.json();
  if (!response.ok) {
    return res.status(response.status).json({ error: payment.error });
  }

  // Redirect your customer to Free Pi's hosted checkout page
  return res.json({ paymentUrl: payment.paymentUrl, transactionId: payment.transactionId });
});`,
      python: `# Python (requests) — server-side checkout creation
import os
import requests

def create_payment(order_id: str, amount_rupees: float, description: str = ""):
    response = requests.post(
        "${origin}/api/payments",
        headers={
            "Content-Type": "application/json",
            "X-API-Key": os.environ["FREE_PI_SECRET_KEY"],
            "Idempotency-Key": order_id,
        },
        json={
            "amount": int(round(amount_rupees * 100)),  # ₹499 -> 49900 paise
            "orderId": order_id,
            "description": description,
        },
        timeout=15,
    )
    response.raise_for_status()
    data = response.json()
    return data["paymentUrl"]  # Redirect the user here`,
      php: `<?php
// PHP (cURL) — server-side checkout creation
$payload = json_encode([
    "amount" => 49900, // ₹499.00 in paise
    "orderId" => "ORD-1042",
    "description" => "Pro Plan — Monthly",
]);

$ch = curl_init("${origin}/api/payments");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Content-Type: application/json",
        "X-API-Key: " . getenv("FREE_PI_SECRET_KEY"),
        "Idempotency-Key: ORD-1042",
    ],
    CURLOPT_POSTFIELDS => $payload,
]);

$response = curl_exec($ch);
curl_close($ch);
$data = json_decode($response, true);

// Redirect customer to $data["paymentUrl"]
header("Location: " . $data["paymentUrl"]);
exit;`,
    }),
    [origin]
  );

  const statusSnippets: Record<CodeLang, string> = useMemo(
    () => ({
      curl: `curl -X POST ${origin}/api/check-status \\
  -H "Content-Type: application/json" \\
  -d '{ "order_id": "ORD-1042" }'`,
      node: `const res = await fetch("${origin}/api/check-status", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ order_id: "ORD-1042" }),
});
const { status, created_at } = await res.json();
// status is "PENDING", "CONFIRMED", or "REJECTED"`,
      python: `res = requests.post(
    "${origin}/api/check-status",
    json={"order_id": "ORD-1042"},
    timeout=10,
)
data = res.json()
# data["status"] is "PENDING", "CONFIRMED", or "REJECTED"`,
      php: `$ch = curl_init("${origin}/api/check-status");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => ["Content-Type: application/json"],
    CURLOPT_POSTFIELDS => json_encode(["order_id" => "ORD-1042"]),
]);
$data = json_decode(curl_exec($ch), true);
curl_close($ch);
// $data["status"] is "PENDING", "CONFIRMED", or "REJECTED"`,
    }),
    [origin]
  );

  const responseExample = useMemo(
    () => `{
  "transactionId": "TXN_20261220_89AB12CD",
  "paymentUrl": "${origin}/pay/TXN_20261220_89AB12CD",
  "redirectUrl": "${origin}/pay/TXN_20261220_89AB12CD",
  "amount": 49900,
  "orderId": "ORD-1042",
  "description": "Pro Plan — Monthly",
  "qrCodeDataUrl": "https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=upi%3A%2F%2F...",
  "upiIntentUrl": "upi://pay?pa=merchant@bank&pn=AcmeStudio&am=499.00&cu=INR&...",
  "status": "PENDING"
}`,
    [origin]
  );

  const statusResponseExample = `{
  "status": "CONFIRMED",
  "created_at": "2026-12-20 11:30:00"
}`;

  const docTabs: ReadonlyArray<{ id: DocTab; label: string }> = [
    { id: "quickstart", label: "Quickstart" },
    { id: "reference", label: "Parameters" },
    { id: "endpoints", label: "All endpoints" },
    { id: "errors", label: "Errors & limits" },
  ];

  const langTabs: ReadonlyArray<{ id: CodeLang; label: string }> = [
    { id: "curl", label: "cURL" },
    { id: "node", label: "Node.js" },
    { id: "python", label: "Python" },
    { id: "php", label: "PHP" },
  ];

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-primary">
            {variant === "dashboard" ? "Integration Guide" : "API Documentation"}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {variant === "dashboard"
              ? "How to use your API keys"
              : "Everything you need to integrate UPI checkout."}
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Follow these steps to create payment links from your backend, send customers to hosted checkout, and verify order status reliably.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button asChild variant="secondary" size="sm">
            <Link href="/playground">
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Test in Playground</span>
            </Link>
          </Button>
          {variant === "landing" && (
            <Button asChild size="sm">
              <Link href="/register">
                <span>Get API keys</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Understanding Your Two Keys */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-card border border-border p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
              <Globe className="h-4 w-4 text-primary" />
              Public Key
            </span>
            <code className="font-mono text-xs text-muted-foreground">pk_live_...</code>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Your merchant identifier. Safe to reference in logs or support requests.{" "}
            <strong className="text-foreground">Do not pass this key in X-API-Key</strong> — it will return HTTP 401.
          </p>
          {publicKey && (
            <div className="pt-1 flex items-center gap-2">
              <code className="flex-1 min-w-0 truncate rounded-md bg-background border border-border px-2.5 py-1.5 font-mono text-[11px] text-foreground">
                {publicKey}
              </code>
              <CopyInlineButton
                id="docs-pk"
                value={publicKey}
                copiedId={copiedId}
                onCopy={handleCopy}
              />
            </div>
          )}
        </div>

        <div className="rounded-xl bg-brand-panel border border-brand-panel-border p-5 space-y-2.5 text-brand-panel-foreground">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="h-4 w-4 text-brand-panel-accent" />
              Secret Key
            </span>
            <code className="font-mono text-xs text-brand-panel-accent">sk_live_...</code>
          </div>
          <p className="text-xs text-brand-panel-muted leading-relaxed">
            Required in the <code className="font-mono text-brand-panel-foreground">X-API-Key</code> header when creating payments from your server. Shown once on creation, stored as a SHA-256 hash, and{" "}
            <strong className="text-brand-panel-foreground">never safe in browser JS</strong>.
          </p>
        </div>
      </div>

      {/* Doc Tabs Navigation */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-muted border border-border overflow-x-auto max-w-full">
            {docTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-pressed={active}
                  className={`px-3.5 h-8 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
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

          <span className="text-xs font-mono text-muted-foreground">
            Base URL: <span className="text-foreground">{origin}</span>
          </span>
        </div>

        {/* TAB 1: Quickstart */}
        {activeTab === "quickstart" && (
          <div className="space-y-6">
            {/* 4-Step Flow */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {INTEGRATION_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="rounded-xl bg-card border border-border p-5 flex flex-col gap-2.5"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-accent border border-primary/25 font-mono text-[11px] font-semibold text-primary tabular-nums">
                    {step.num}
                  </span>
                  <h3 className="text-sm font-semibold text-foreground leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>

            {/* Step 1: .env Setup */}
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Lock className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-sm font-semibold text-foreground truncate">
                    1. Add credentials to your server environment (.env)
                  </span>
                </div>
                <CopyInlineButton
                  id="docs-env"
                  value={envSnippet}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              </div>
              <pre className="p-5 text-xs leading-relaxed font-mono text-foreground bg-background overflow-x-auto">
                <code>{envSnippet}</code>
              </pre>
            </div>

            {/* Step 2: Multi-language Create Payment */}
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 py-3 border-b border-border flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-sm font-semibold text-foreground">
                    2. Create a payment link (POST /api/payments)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-muted border border-border">
                    {langTabs.map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setCodeLang(lang.id)}
                        className={`px-2.5 h-7 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          codeLang === lang.id
                            ? "bg-accent text-accent-foreground border border-primary/30"
                            : "text-muted-foreground border border-transparent hover:text-foreground"
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                  <CopyInlineButton
                    id={`docs-create-${codeLang}`}
                    value={createSnippets[codeLang]}
                    copiedId={copiedId}
                    onCopy={handleCopy}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border">
                <div className="lg:col-span-7 bg-background">
                  <pre className="p-5 text-[12px] leading-relaxed font-mono text-foreground overflow-x-auto">
                    <code>{createSnippets[codeLang]}</code>
                  </pre>
                </div>
                <div className="lg:col-span-5 bg-card flex flex-col">
                  <div className="px-5 py-2.5 border-b border-border flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-primary">201 Created</span>
                    <span className="text-muted-foreground">200 on Idempotency replay</span>
                  </div>
                  <pre className="p-5 text-[11.5px] leading-relaxed font-mono text-foreground overflow-x-auto flex-1">
                    <code>{responseExample}</code>
                  </pre>
                </div>
              </div>
            </div>

            {/* Step 3: Check Payment Status */}
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 py-3 border-b border-border flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-sm font-semibold text-foreground">
                    3. Check order status (POST /api/check-status)
                  </span>
                </div>
                <CopyInlineButton
                  id={`docs-status-${codeLang}`}
                  value={statusSnippets[codeLang]}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border">
                <div className="lg:col-span-7 bg-background">
                  <pre className="p-5 text-[12px] leading-relaxed font-mono text-foreground overflow-x-auto">
                    <code>{statusSnippets[codeLang]}</code>
                  </pre>
                </div>
                <div className="lg:col-span-5 bg-card flex flex-col">
                  <div className="px-5 py-2.5 border-b border-border flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-primary">200 OK</span>
                    <span className="text-muted-foreground">No API key needed</span>
                  </div>
                  <pre className="p-5 text-[12px] leading-relaxed font-mono text-foreground overflow-x-auto flex-1">
                    <code>{statusResponseExample}</code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Parameters & Response Reference */}
        {activeTab === "reference" && (
          <div className="space-y-6">
            {/* Headers */}
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 py-4 border-b border-border">
                <h3 className="text-sm font-semibold text-foreground">
                  Request headers for POST /api/payments
                </h3>
              </div>
              <div className="divide-y divide-border">
                {PAYMENT_HEADERS.map((item) => (
                  <div
                    key={item.name}
                    className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 text-xs"
                  >
                    <div className="md:col-span-4 flex items-center gap-2">
                      <code className="font-mono font-semibold text-foreground">{item.name}</code>
                      <span className="text-muted-foreground">·</span>
                      <span className={item.required ? "text-primary font-medium" : "text-muted-foreground"}>
                        {item.required ? "Required" : "Optional"}
                      </span>
                    </div>
                    <p className="md:col-span-8 text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Body Fields */}
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 py-4 border-b border-border">
                <h3 className="text-sm font-semibold text-foreground">
                  JSON body parameters
                </h3>
              </div>
              <div className="divide-y divide-border">
                {PAYMENT_BODY_FIELDS.map((item) => (
                  <div
                    key={item.name}
                    className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 text-xs"
                  >
                    <div className="md:col-span-4 flex items-center gap-2 flex-wrap">
                      <code className="font-mono font-semibold text-foreground">{item.name}</code>
                      <span className="font-mono text-muted-foreground">{item.type}</span>
                      <span className="text-muted-foreground">·</span>
                      <span className={item.required ? "text-primary font-medium" : "text-muted-foreground"}>
                        {item.required ? "Required" : "Optional"}
                      </span>
                    </div>
                    <p className="md:col-span-8 text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Paise Conversion Cheat Sheet */}
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 py-4 border-b border-border">
                <h3 className="text-sm font-semibold text-foreground">
                  Rupees to paise conversion
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Amounts are always passed as whole integers in paise to avoid floating-point rounding bugs.
                </p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">
                {PAISE_EXAMPLES.map((ex) => (
                  <div key={ex.paise} className="p-4 space-y-1">
                    <p className="text-sm font-semibold text-foreground tabular-nums">{ex.rupees}</p>
                    <p className="font-mono text-xs text-primary font-semibold tabular-nums">
                      amount: {ex.paise}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{ex.note}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Response Fields */}
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 py-4 border-b border-border">
                <h3 className="text-sm font-semibold text-foreground">Response fields</h3>
              </div>
              <div className="divide-y divide-border">
                {RESPONSE_FIELDS.map((field) => (
                  <div
                    key={field.name}
                    className="px-5 py-3 grid grid-cols-1 md:grid-cols-12 gap-1.5 md:gap-4 text-xs"
                  >
                    <code className="md:col-span-4 font-mono font-semibold text-foreground">
                      {field.name}
                    </code>
                    <p className="md:col-span-8 text-muted-foreground">{field.meaning}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: All Endpoints */}
        {activeTab === "endpoints" && (
          <div className="space-y-5">
            {ENDPOINT_GROUPS.map((group) => (
              <div key={group.title} className="rounded-xl bg-card border border-border overflow-hidden">
                <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/40">
                  <h3 className="text-sm font-semibold text-foreground">{group.title}</h3>
                  <code
                    className={`font-mono text-[11px] ${
                      group.authTone === "primary"
                        ? "text-primary font-semibold"
                        : "text-muted-foreground"
                    }`}
                  >
                    {group.auth}
                  </code>
                </div>
                <div className="divide-y divide-border">
                  {group.endpoints.map((ep) => (
                    <div
                      key={`${ep.method}-${ep.path}`}
                      className="px-5 py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-2 lg:gap-4 items-baseline text-xs"
                    >
                      <div className="lg:col-span-5 flex items-baseline gap-2.5 min-w-0">
                        <MethodTag method={ep.method} />
                        <code className="font-mono text-foreground break-all">{ep.path}</code>
                      </div>
                      <p className="lg:col-span-7 text-muted-foreground leading-relaxed">
                        {ep.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: Errors, Rate Limits & Best Practices */}
        {activeTab === "errors" && (
          <div className="space-y-6">
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 py-4 border-b border-border">
                <h3 className="text-sm font-semibold text-foreground">Common error responses</h3>
              </div>
              <div className="divide-y divide-border">
                {ERROR_ROWS.map((row) => (
                  <div
                    key={`${row.code}-${row.label}`}
                    className="px-5 py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-2 lg:gap-4 text-xs"
                  >
                    <div className="lg:col-span-3 flex items-center gap-2 font-mono">
                      <span className="font-semibold text-destructive tabular-nums">{row.code}</span>
                      <span className="text-muted-foreground">{row.label}</span>
                    </div>
                    <p className="lg:col-span-4 text-foreground leading-relaxed">{row.cause}</p>
                    <p className="lg:col-span-5 text-muted-foreground leading-relaxed">{row.fix}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 rounded-xl bg-card border border-border overflow-hidden">
                <div className="px-5 py-4 border-b border-border">
                  <h3 className="text-sm font-semibold text-foreground">Rate limits</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Responses exceeding limits return HTTP 429 with a Retry-After header.
                  </p>
                </div>
                <div className="divide-y divide-border text-xs">
                  {RATE_LIMITS.map((rl) => (
                    <div key={rl.group} className="px-5 py-3 flex items-center justify-between gap-3">
                      <code className="font-mono text-foreground">{rl.group}</code>
                      <span className="font-mono font-semibold text-primary shrink-0 tabular-nums">
                        {rl.limit}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl bg-card border border-border p-5 space-y-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <ShieldAlert className="h-4 w-4 text-primary" />
                  <span>Security &amp; reliability checklist</span>
                </div>
                <ul className="space-y-2.5 text-xs text-muted-foreground leading-relaxed">
                  {BEST_PRACTICES.map((tip) => (
                    <li key={tip} className="flex items-start gap-2.5">
                      <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
