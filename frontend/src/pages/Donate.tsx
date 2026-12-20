import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import {
  ArrowLeft,
  Copy,
  Check,
  Heart,
  Share2,
  Star,
  Smartphone,
} from "lucide-react";
import { BsQrCode } from "react-icons/bs";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

const UPI_ID = "mushkerohithreddy@upi";

const PRESET_TIERS = [
  { amount: "49", label: "Coffee" },
  { amount: "99", label: "Hosting" },
  { amount: "199", label: "Supporter" },
  { amount: "499", label: "Sponsor" },
];

export default function Donate() {
  const { toast } = useToast();
  const [amount, setAmount] = useState<string>("99");
  const [customAmount, setCustomAmount] = useState<string>("");
  const [isCustom, setIsCustom] = useState<boolean>(false);
  const [qrUrl, setQrUrl] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const finalAmount = isCustom ? customAmount || "0" : amount;

    const updateQR = () => {
      const upiUrl = `upi://pay?pa=${UPI_ID}&pn=Rohith&am=${finalAmount}&cu=INR&tn=Free+Pi+Contribution`;
      setQrUrl(
        `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
          upiUrl
        )}&margin=1`
      );
    };

    if (isCustom) {
      timeoutId = setTimeout(updateQR, 300);
    } else {
      updateQR();
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [amount, customAmount, isCustom]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({ title: "UPI ID copied", description: UPI_ID });
    } catch (error) {
      toast({
        title: "Could not copy UPI ID",
        description: error instanceof Error ? error.message : "Copy it manually from the screen.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const handleShare = useCallback(async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Free Pi — Open-source UPI payments",
          text: "Open-source UPI payment pages with no transaction fees.",
          url: window.location.origin,
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        toast({
          title: "Could not share Free Pi",
          description: error instanceof Error ? error.message : "Please try again.",
          variant: "destructive",
        });
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(window.location.origin);
      toast({ title: "Project link copied", description: window.location.origin });
    } catch (error) {
      toast({
        title: "Could not copy project link",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const currentDisplayAmount = isCustom ? customAmount || "0" : amount;
  const upiIntentUrl = `upi://pay?pa=${UPI_ID}&pn=Rohith&am=${currentDisplayAmount}&cu=INR&tn=Free+Pi+Contribution`;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      <header className="h-16 border-b border-border px-4 sm:px-6 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2.5 text-foreground">
          <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
            <BsQrCode className="h-4 w-4" />
          </div>
          <span className="text-[15px] font-bold tracking-tight">Free Pi</span>
        </Link>

        <Button asChild variant="ghost" size="sm">
          <Link href="/dashboard">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to app</span>
          </Link>
        </Button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl rounded-2xl bg-card border border-border overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left: Amount Selection (#2D3F0E moss) */}
          <div className="md:col-span-7 bg-brand-panel text-brand-panel-foreground p-6 sm:p-8 flex flex-col justify-between gap-6 border-b md:border-b-0 md:border-r border-brand-panel-border">
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-brand-panel-accent mb-2">
                  <Heart className="h-3.5 w-3.5" />
                  <span>Open-source project</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  Support Free Pi
                </h1>
                <p className="text-sm text-brand-panel-muted mt-2 leading-relaxed max-w-md">
                  Peer-to-peer contribution with zero platform commissions. Helps cover hosting, domain, and ongoing maintenance.
                </p>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-medium text-brand-panel-muted">Choose an amount</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PRESET_TIERS.map((tier) => {
                    const isSelected = !isCustom && amount === tier.amount;
                    return (
                      <button
                        key={tier.amount}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setIsCustom(false);
                          setAmount(tier.amount);
                        }}
                        className={`px-3 py-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-brand-panel-accent text-[#0A0C09] border-brand-panel-accent"
                            : "bg-black/25 border-brand-panel-border hover:border-brand-panel-accent/60 text-brand-panel-foreground"
                        }`}
                      >
                        <span className="block text-base font-bold tabular-nums">
                          ₹{tier.amount}
                        </span>
                        <span
                          className={`block text-[11px] mt-0.5 ${
                            isSelected ? "text-[#0A0C09]/80 font-medium" : "text-brand-panel-muted"
                          }`}
                        >
                          {tier.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!isCustom ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustom(true);
                      if (!customAmount) setCustomAmount("250");
                    }}
                    className="w-full h-10 rounded-lg border border-dashed border-brand-panel-border hover:border-brand-panel-accent text-xs font-medium text-brand-panel-muted hover:text-brand-panel-foreground transition-colors cursor-pointer"
                  >
                    Enter custom amount
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-brand-panel-muted">
                        ₹
                      </span>
                      <input
                        type="number"
                        aria-label="Custom donation amount in rupees"
                        min="1"
                        max="100000"
                        step="1"
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        placeholder="Enter amount"
                        autoFocus
                        className="w-full h-10 pl-7 pr-3 rounded-lg bg-black/30 border border-brand-panel-accent text-sm font-medium text-brand-panel-foreground tabular-nums focus:outline-none"
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setIsCustom(false);
                        setAmount("99");
                      }}
                      className="h-10 bg-black/25 border-brand-panel-border text-brand-panel-foreground hover:bg-black/40"
                    >
                      Presets
                    </Button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-black/25 border border-brand-panel-border">
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-brand-panel-muted block">
                    Recipient UPI ID
                  </span>
                  <span className="font-mono text-sm text-brand-panel-foreground truncate block mt-0.5">
                    {UPI_ID}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleCopy}
                  className="bg-black/25 border-brand-panel-border text-brand-panel-foreground hover:bg-black/45 h-8 px-3 shrink-0"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-brand-panel-accent" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-brand-panel-border">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="bg-black/25 border-brand-panel-border text-brand-panel-foreground hover:bg-black/45"
              >
                <a
                  href="https://github.com/byrohithreddy/Free-pi"
                  target="_blank"
                  rel="noreferrer"
                >
                  <Star className="h-3.5 w-3.5" />
                  <span>Star on GitHub</span>
                </a>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleShare}
                className="bg-black/25 border-brand-panel-border text-brand-panel-foreground hover:bg-black/45"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share project</span>
              </Button>
            </div>
          </div>

          {/* Right: QR Code */}
          <div className="md:col-span-5 p-6 sm:p-8 bg-card flex flex-col items-center justify-center text-center gap-5">
            <div className="p-4 rounded-2xl bg-background border border-border">
              <div className="p-3 bg-white rounded-xl">
                {qrUrl ? (
                  <img
                    src={qrUrl}
                    alt={`UPI payment QR code for ₹${currentDisplayAmount}`}
                    referrerPolicy="no-referrer"
                    className="w-48 h-48 object-contain"
                  />
                ) : (
                  <div className="w-48 h-48 bg-muted rounded-lg animate-pulse" />
                )}
              </div>
            </div>

            <div>
              <p className="text-3xl font-bold tracking-tight text-foreground tabular-nums">
                ₹{currentDisplayAmount}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Scan with GPay, PhonePe, Paytm, or BHIM
              </p>
            </div>

            <Button asChild size="lg" className="w-full">
              <a href={upiIntentUrl}>
                <Smartphone className="h-4 w-4" />
                <span>Open in UPI app</span>
              </a>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
