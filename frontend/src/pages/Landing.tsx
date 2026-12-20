import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  FlaskConical,
  KeyRound,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  LayoutDashboard,
  RefreshCw,
} from "lucide-react";
import { BsQrCode } from "react-icons/bs";
import { Button } from "@/components/ui/button";

const REQUEST_SNIPPET = `curl -X POST https://your-domain.com/api/payments \\
  -H "X-API-Key: sk_live_your_secret_key" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: order_1042" \\
  -d '{
    "amount": 49900,
    "orderId": "ORD-1042",
    "description": "Pro Plan — Monthly"
  }'`;

const RESPONSE_SNIPPET = `{
  "transactionId": "TXN_20261017_89AB12CD",
  "orderId": "ORD-1042",
  "amount": 49900,
  "status": "PENDING",
  "paymentUrl": "https://your-domain.com/pay/TXN_20261017_89AB12CD"
}`;

const FLOW_STEPS = [
  {
    number: "01",
    title: "Create a payment link",
    description:
      "Call POST /api/payments with an amount in paise and an order ID — or create a link directly from the merchant console.",
  },
  {
    number: "02",
    title: "Customer pays with any UPI app",
    description:
      "Free Pi renders a hosted checkout page with a high-contrast QR code and deep links for Google Pay, PhonePe, Paytm, and BHIM.",
  },
  {
    number: "03",
    title: "UTR submitted and verified",
    description:
      "Customers enter their 12-digit UTR after paying. Review and confirm or decline each request straight from your dashboard.",
  },
];

const ROADMAP_ITEMS = [
  {
    title: "Hosted checkout & dynamic UPI QR",
    note: "Available",
    description: "Generate scannable QR codes and mobile UPI deep links directly to your VPA.",
  },
  {
    title: "API Playground & live checkout tester",
    note: "Available",
    description: "Test live payment creation with your secret key and inspect cURL and JSON responses.",
  },
  {
    title: "Automated bank statement matching",
    note: "Planned",
    description: "Optional helpers to assist merchants reconciling submitted UTR numbers faster.",
  },
  {
    title: "Signed payment webhooks",
    note: "Planned",
    description: "HTTP callbacks when a merchant confirms or rejects a submitted UTR.",
  },
];

const FAQS = [
  {
    question: "Does Free Pi hold my money or charge transaction fees?",
    answer:
      "No. Every payment link encodes your own UPI ID (VPA), so funds move directly between your customer's bank account and yours with zero platform commission.",
  },
  {
    question: "Are payments automatically verified by a bank?",
    answer:
      "No. Free Pi is an open-source self-verification tool. Customers submit their 12-digit UTR after paying, and you confirm or reject it from your dashboard after checking your bank app.",
  },
  {
    question: "Can I test the API before wiring it into my backend?",
    answer:
      "Yes. Open the API Playground, enter your secret key and amount, and inspect the exact cURL request and JSON response before launching checkout.",
  },
];

const UPI_APPS = ["Google Pay", "PhonePe", "Paytm", "BHIM", "Amazon Pay", "Cred UPI"];

export default function Landing() {
  const [copiedBlock, setCopiedBlock] = useState<"request" | "response" | null>(null);
  const [activeTab, setActiveTab] = useState<"request" | "response">("request");
  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem("fp_theme") !== "light";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("fp_theme", isDark ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const handleCopy = (kind: "request" | "response") => {
    const text = kind === "request" ? REQUEST_SNIPPET : RESPONSE_SNIPPET;
    navigator.clipboard.writeText(text);
    setCopiedBlock(kind);
    setTimeout(() => setCopiedBlock(null), 1800);
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      {/* Top Bar Contract: Brand | Nav links | Primary action */}
      <header className="sticky top-0 z-30 h-16 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          <Link href="/" className="inline-flex items-center gap-2.5 shrink-0">
            <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
              <BsQrCode className="h-4 w-4" />
            </div>
            <span className="text-[15px] font-bold tracking-tight text-foreground whitespace-nowrap">
              Free Pi
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-muted-foreground">
            <a href="#how-it-works" className="hover:text-foreground transition-colors whitespace-nowrap">
              How it works
            </a>
            <a href="#api" className="hover:text-foreground transition-colors whitespace-nowrap">
              API
            </a>
            <a href="#features" className="hover:text-foreground transition-colors whitespace-nowrap">
              Features
            </a>
            <a href="#faq" className="hover:text-foreground transition-colors whitespace-nowrap">
              FAQ
            </a>
            <Link href="/playground" className="hover:text-foreground transition-colors whitespace-nowrap">
              Playground
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="h-9 w-9"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/register">Get started</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-semibold tracking-wide text-primary">
                Open-source UPI payment infrastructure
              </p>
              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-[-0.035em] leading-[1.06] text-foreground [text-wrap:balance]">
                Direct UPI checkout, built for developers.
              </h1>
              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl">
                Generate hosted UPI payment pages with one API call. Funds settle straight to your own VPA with zero transaction fees, while you verify UTR references in a clean dashboard.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button asChild size="lg">
                  <Link href="/register">
                    <span>Create free account</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="lg">
                  <Link href="/playground">
                    <FlaskConical className="h-4 w-4" />
                    <span>Open API Playground</span>
                  </Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-primary" />
                  Zero platform commission
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-primary" />
                  Direct to your UPI ID
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-primary" />
                  Manual UTR verification
                </span>
              </div>
            </div>

            {/* Hosted Checkout Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-card border border-border overflow-hidden">
                <div className="px-5 py-4 bg-brand-panel border-b border-brand-panel-border flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[11px] text-brand-panel-muted">Pay to</p>
                    <p className="text-sm font-semibold text-brand-panel-foreground truncate">
                      Acme Studio
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-brand-panel-muted">Amount</p>
                    <p className="text-2xl font-bold tracking-tight text-brand-panel-foreground tabular-nums">
                      ₹499.00
                    </p>
                  </div>
                </div>

                <div className="p-6 space-y-5">
                  <div className="rounded-xl border border-border bg-background p-5 flex items-center justify-center">
                    <div className="p-3 bg-white rounded-xl text-[#0A0C09]">
                      <BsQrCode className="h-28 w-28" />
                    </div>
                  </div>

                  <dl className="divide-y divide-border text-xs">
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-muted-foreground">Order ID</dt>
                      <dd className="font-mono font-medium text-foreground">ORD-1042</dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-muted-foreground">UPI ID</dt>
                      <dd className="font-mono text-foreground">acme@okhdfcbank</dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-muted-foreground">Status</dt>
                      <dd className="font-mono font-semibold text-primary">Awaiting UTR</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Supported UPI apps strip */}
        <section className="border-b border-border bg-muted/60">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs font-medium text-muted-foreground">
              Compatible with any standard UPI app
            </span>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-foreground/85">
              {UPI_APPS.map((app) => (
                <span key={app}>{app}</span>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
            <div className="max-w-xl mb-12">
              <p className="text-xs font-semibold text-primary mb-2">How it works</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Three steps from API call to verified payment.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {FLOW_STEPS.map((step) => (
                <div
                  key={step.number}
                  className="rounded-xl bg-card border border-border p-6 flex flex-col gap-3"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent border border-primary/25 font-mono text-xs font-semibold text-primary tabular-nums">
                    {step.number}
                  </span>
                  <h3 className="text-base font-semibold text-foreground">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* API Section */}
        <section id="api" className="border-b border-border bg-muted/40">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-semibold text-primary">Developer API</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                One endpoint. Predictable responses.
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Send an amount in paise and an order reference. Free Pi returns a hosted checkout URL, supports idempotency keys, and lets customers submit their UTR straight from checkout.
              </p>

              <ul className="space-y-2.5 pt-2 text-sm text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <span>O(1) SHA-256 hashed secret API keys</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <span>Optional Idempotency-Key header prevents duplicate orders</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <span>Built-in API Playground for live testing</span>
                </li>
              </ul>

              <div className="pt-2">
                <Button asChild variant="secondary" size="sm">
                  <Link href="/playground">
                    <FlaskConical className="h-3.5 w-3.5" />
                    <span>Try it in API Playground</span>
                  </Link>
                </Button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-xl bg-card border border-border overflow-hidden">
                <div className="px-4 h-12 border-b border-border bg-background/60 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-muted border border-border">
                    <button
                      type="button"
                      onClick={() => setActiveTab("request")}
                      className={`px-3 h-7 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        activeTab === "request"
                          ? "bg-accent text-accent-foreground border border-primary/30"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      POST /api/payments
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("response")}
                      className={`px-3 h-7 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        activeTab === "response"
                          ? "bg-accent text-accent-foreground border border-primary/30"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      201 Response
                    </button>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopy(activeTab)}
                    className="h-8"
                  >
                    {copiedBlock === activeTab ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-primary" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </Button>
                </div>

                <pre className="p-5 text-[12.5px] leading-relaxed font-mono text-foreground overflow-x-auto bg-card">
                  <code>{activeTab === "request" ? REQUEST_SNIPPET : RESPONSE_SNIPPET}</code>
                </pre>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Features Bento */}
        <section id="features" className="border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
            <div className="max-w-xl mb-12">
              <p className="text-xs font-semibold text-primary mb-2">Features</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Everything needed to collect and reconcile UPI payments.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-7 rounded-xl bg-brand-panel text-brand-panel-foreground border border-brand-panel-border p-6 space-y-3">
                <div className="h-9 w-9 rounded-lg bg-brand-panel-accent text-[#0A0C09] flex items-center justify-center">
                  <LayoutDashboard className="h-4.5 w-4.5" />
                </div>
                <h3 className="text-base font-semibold">Clean merchant console</h3>
                <p className="text-sm text-brand-panel-muted leading-relaxed max-w-lg">
                  Track confirmed revenue, pending UTR reviews, and daily volume trends in one place. Filter transactions by status, search by order ID or UTR, and confirm or reject in one click.
                </p>
              </div>

              <div className="md:col-span-5 rounded-xl bg-card border border-border p-6 space-y-3">
                <div className="h-9 w-9 rounded-lg bg-accent border border-primary/25 text-primary flex items-center justify-center">
                  <RefreshCw className="h-4.5 w-4.5" />
                </div>
                <h3 className="text-base font-semibold text-foreground">
                  Built-in API playground
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Paste your secret key in memory, generate a test payment link, and inspect the live cURL request and JSON response immediately.
                </p>
              </div>

              <div className="md:col-span-4 rounded-xl bg-card border border-border p-6 space-y-3">
                <div className="h-9 w-9 rounded-lg bg-accent border border-primary/25 text-primary flex items-center justify-center">
                  <Smartphone className="h-4.5 w-4.5" />
                </div>
                <h3 className="text-base font-semibold text-foreground">Mobile UPI deep links</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  One tap launches the customer&apos;s installed UPI app with the exact amount and recipient VPA pre-filled.
                </p>
              </div>

              <div className="md:col-span-4 rounded-xl bg-card border border-border p-6 space-y-3">
                <div className="h-9 w-9 rounded-lg bg-accent border border-primary/25 text-primary flex items-center justify-center">
                  <KeyRound className="h-4.5 w-4.5" />
                </div>
                <h3 className="text-base font-semibold text-foreground">Secure API keys</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Secret keys are shown once on creation, hashed in storage, and rotatable anytime without losing history.
                </p>
              </div>

              <div className="md:col-span-4 rounded-xl bg-card border border-border p-6 space-y-3">
                <div className="h-9 w-9 rounded-lg bg-accent border border-primary/25 text-primary flex items-center justify-center">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </div>
                <h3 className="text-base font-semibold text-foreground">Honest manual control</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  You stay in full control of settlement verification. No third-party custody and no hidden fees.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Roadmap */}
        <section className="border-b border-border bg-muted/40">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
            <div className="max-w-xl mb-10">
              <p className="text-xs font-semibold text-primary mb-2">Status & Roadmap</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                What is shipped today and what comes next.
              </h2>
            </div>

            <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
              {ROADMAP_ITEMS.map((item) => (
                <div
                  key={item.title}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      item.note === "Available" ? "text-primary" : "text-muted-foreground"
                    }`}
                  >
                    {item.note}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
            <div className="max-w-xl mb-10">
              <p className="text-xs font-semibold text-primary mb-2">FAQ</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Common questions
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {FAQS.map((faq) => (
                <details
                  key={faq.question}
                  className="group rounded-xl bg-card border border-border px-5 py-4"
                >
                  <summary className="flex items-center justify-between gap-4 cursor-pointer text-sm font-semibold text-foreground">
                    <span>{faq.question}</span>
                    <ChevronDown className="h-4 w-4 text-primary shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="text-sm text-muted-foreground leading-relaxed mt-3 pt-3 border-t border-border">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA Band */}
        <section className="py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="rounded-2xl bg-brand-panel border border-brand-panel-border p-8 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2 max-w-lg">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand-panel-foreground">
                  Ready to accept direct UPI payments?
                </h2>
                <p className="text-sm text-brand-panel-muted">
                  Create a merchant account in under a minute and test your integration inside the API Playground.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Button asChild size="lg" className="bg-brand-panel-accent text-[#0A0C09] border-brand-panel-accent hover:brightness-110">
                  <Link href="/register">
                    <span>Get started free</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="bg-black/20 border-brand-panel-border text-brand-panel-foreground hover:bg-black/35 hover:border-brand-panel-accent/60"
                >
                  <Link href="/login">Sign in</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-border bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <div className="h-6 w-6 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
              <BsQrCode className="h-3.5 w-3.5" />
            </div>
            <span className="font-semibold text-foreground">Free Pi</span>
            <span>·</span>
            <span>Open-source UPI payment pages. Manual UTR verification.</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <Link href="/playground" className="hover:text-foreground transition-colors">
              Playground
            </Link>
            <Link href="/donate" className="hover:text-foreground transition-colors">
              Support
            </Link>
            <a
              href="https://github.com/byrohithreddy/Free-pi"
              target="_blank"
              rel="noreferrer"
              className="hover:text-foreground transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
