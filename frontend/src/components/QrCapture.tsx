import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  decodeQrImage,
  parseUpiQrPayloadClient,
  PERSONAL_QR_DISCLAIMER,
} from "@/lib/upiQr";

interface QrCaptureProps {
  value: string;
  onChange: (payload: string) => void;
  disabled?: boolean;
  compact?: boolean;
  id?: string;
}

export function QrCapture({
  value,
  onChange,
  disabled = false,
  compact = false,
  id = "merchant-qr-payload",
}: QrCaptureProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const parsed = useMemo(() => {
    if (!value.trim()) return null;
    return parseUpiQrPayloadClient(value);
  }, [value]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setDecodeError(null);
    setIsDecoding(true);
    try {
      const payload = await decodeQrImage(file);
      onChange(payload);
    } catch (err) {
      setDecodeError(
        err instanceof Error ? err.message : "Could not read a QR code from that image."
      );
    } finally {
      setIsDecoding(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Input
            id={id}
            value={value}
            onChange={(e) => {
              setDecodeError(null);
              onChange(e.target.value);
            }}
            disabled={disabled || isDecoding}
            placeholder="upi://pay?pa=store@okhdfcbank&pn=Acme%20Studio&mc=5411"
            className="h-10 rounded-lg bg-background font-mono text-xs pr-8"
          />
          {value && !disabled && (
            <button
              type="button"
              aria-label="Clear QR payload"
              onClick={() => {
                setDecodeError(null);
                onChange("");
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
          disabled={disabled || isDecoding}
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || isDecoding}
          onClick={() => fileInputRef.current?.click()}
          className="h-10 px-3.5 shrink-0 whitespace-nowrap"
        >
          {isDecoding ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          <span>{isDecoding ? "Reading..." : "Upload QR"}</span>
        </Button>
      </div>

      {decodeError && (
        <Alert className="bg-destructive/10 border-destructive/30 text-foreground py-2.5 rounded-lg">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <AlertDescription className="text-xs text-foreground leading-relaxed">
            {decodeError}
          </AlertDescription>
        </Alert>
      )}

      {parsed && !parsed.ok && (
        <Alert className="bg-destructive/10 border-destructive/30 text-foreground py-2.5 rounded-lg">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <AlertDescription className="text-xs text-foreground leading-relaxed">
            {parsed.error}
          </AlertDescription>
        </Alert>
      )}

      {parsed && parsed.ok && !parsed.data.isMerchantQr && (
        <Alert className="bg-warning/10 border-warning/35 text-foreground py-3 rounded-lg">
          <AlertTriangle className="h-4 w-4 text-warning" />
          <AlertDescription className="text-xs text-foreground leading-relaxed">
            {PERSONAL_QR_DISCLAIMER}
          </AlertDescription>
        </Alert>
      )}

      {parsed && parsed.ok && parsed.data.isMerchantQr && (
        <div className="rounded-lg border border-primary/35 bg-accent/60 px-4 py-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-primary">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Merchant QR verified</span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
            <div className="min-w-0">
              <dt className="text-muted-foreground">Payee UPI ID</dt>
              <dd className="font-mono font-medium text-foreground truncate">{parsed.data.pa}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">Name payers see</dt>
              <dd className="font-medium text-foreground truncate">
                {parsed.data.pn || "Uses business name"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Category (MCC)</dt>
              <dd className="font-mono font-medium text-foreground tabular-nums">
                {parsed.data.mc}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {!compact && (
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Upload a screenshot or photo of your bank/PSP-issued merchant QR, or paste its{" "}
          <code className="font-mono text-foreground">upi://pay?...</code> text. Decoding runs
          locally in your browser — scanning verifies the address, payee name, and category code
          on the sticker, not whether the bank account is active.
        </p>
      )}
    </div>
  );
}
