import { useState } from "react";
import { Link } from "wouter";
import { useAuth } from "@/lib/auth";
import {
  useRegenerateApiKeys,
  getGetCurrentMerchantQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Loader2,
  Copy,
  AlertTriangle,
  KeyRound,
  Check,
  FlaskConical,
} from "lucide-react";

export default function ApiKeys() {
  const { merchant } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const regenerateMutation = useRegenerateApiKeys();

  const [newKeys, setNewKeys] = useState<{ public: string; secret: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleRegenerate = () => {
    regenerateMutation.mutate(undefined, {
      onSuccess: (res) => {
        setNewKeys({ public: res.apiKeyPublic, secret: res.apiKeySecret });
        if (merchant) {
          queryClient.setQueryData(getGetCurrentMerchantQueryKey(), {
            ...merchant,
            apiKeyPublic: res.apiKeyPublic,
          });
        }
        toast({
          title: "API keys rotated",
          description: "Your previous secret key is now invalid.",
        });
      },
      onError: (err: any) => {
        toast({
          title: "Rotation failed",
          description: err?.message || "Could not regenerate API keys.",
          variant: "destructive",
        });
      },
    });
  };

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(type);
    setTimeout(() => setCopiedKey(null), 2000);
    toast({ title: "Copied", description: `${type} copied to clipboard.` });
  };

  if (!merchant) return null;

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";

  const curlExample = `curl -X POST ${origin}/api/payments \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: sk_live_your_secret_key" \\
  -d '{
    "amount": 49900,
    "orderId": "ORD-98214",
    "description": "Pro Subscription"
  }'`;

  const responseExample = `{
  "transactionId": "TXN_20261017_89AB12CD",
  "paymentUrl": "${origin}/pay/TXN_20261017_89AB12CD",
  "amount": 49900,
  "orderId": "ORD-98214",
  "status": "PENDING"
}`;

  return (
    <AppLayout>
      <div className="workspace-page flex-1 space-y-6 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
        {/* Header */}
        <div className="workspace-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              API Keys
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Server-side credentials for creating UPI payment requests.
            </p>
          </div>
          <Button asChild size="sm" className="h-9 px-4 rounded-lg text-xs font-medium gap-1.5 self-start sm:self-auto">
            <Link href="/playground">
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Test API Live</span>
            </Link>
          </Button>
        </div>

        {/* Newly rotated key notice */}
        {newKeys && (
          <Alert className="bg-brand-panel border-brand-panel-border text-brand-panel-foreground rounded-xl p-5">
            <KeyRound className="h-4 w-4 text-brand-panel-accent" />
            <AlertTitle className="text-sm font-semibold text-brand-panel-foreground">
              New secret key generated
            </AlertTitle>
            <AlertDescription className="mt-1.5 text-xs text-brand-panel-muted">
              Copy this secret key now. It is hashed for storage and will not be shown again.
              <div className="mt-3 flex flex-col sm:flex-row gap-2">
                <Input
                  readOnly
                  value={newKeys.secret}
                  className="font-mono text-xs bg-background text-foreground h-9 rounded-lg select-all"
                />
                <Button
                  size="sm"
                  onClick={() => copyToClipboard(newKeys.secret, "New Secret Key")}
                  className="h-9 px-3.5 rounded-lg text-xs font-medium gap-1.5 shrink-0"
                >
                  {copiedKey === "New Secret Key" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === "New Secret Key" ? "Copied" : "Copy secret"}</span>
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {/* Active Credentials */}
        <div className="rounded-xl bg-card border border-border overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Authentication credentials</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Pass your secret key using the{" "}
              <code className="font-mono bg-muted px-1 py-0.5 rounded text-foreground">
                X-API-Key
              </code>{" "}
              header from your backend server.
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-foreground">Public Key</Label>
                <span className="text-[11px] font-mono text-muted-foreground">Identifier</span>
              </div>
              <div className="flex gap-2">
                <Input
                  readOnly
                  value={newKeys?.public || merchant.apiKeyPublic}
                  className="font-mono text-xs bg-muted/40 h-9 rounded-lg select-all"
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() =>
                    copyToClipboard(newKeys?.public || merchant.apiKeyPublic, "Public Key")
                  }
                  className="h-9 w-9 shrink-0 rounded-lg"
                  aria-label="Copy Public Key"
                >
                  {copiedKey === "Public Key" ? (
                    <Check className="h-3.5 w-3.5 text-success" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Safe to use as a merchant identifier in lookups and integrations.
              </p>
            </div>

            <div className="space-y-1.5 pt-4 border-t border-border">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-foreground">Secret Key</Label>
                <span className="text-[11px] font-medium text-destructive">Server only</span>
              </div>
              <div className="flex gap-2">
                <Input
                  readOnly
                  type="password"
                  value="sk_live_••••••••••••••••••••••••••••••••"
                  className="font-mono text-xs bg-muted/40 h-9 rounded-lg text-muted-foreground"
                />
                <Button
                  variant="outline"
                  size="icon"
                  disabled
                  className="h-9 w-9 shrink-0 rounded-lg opacity-50"
                  aria-label="Secret key is hidden"
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Stored as a SHA-256 hash. Never expose this key in client-side code or public repositories.
              </p>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-4 bg-muted/25 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Need to revoke an exposed key? Rotating invalidates the old secret immediately.
            </p>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-lg text-xs font-medium text-destructive border-destructive/30 hover:bg-destructive/10 gap-1.5 shrink-0"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Rotate keys</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="bg-card border-border rounded-xl">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-lg font-semibold">
                    Regenerate API credentials?
                  </AlertDialogTitle>
                  <AlertDialogDescription className="text-xs text-muted-foreground leading-relaxed">
                    Your current secret key will stop working immediately. Any server calling the API with the old key will receive 401 Unauthorized until updated.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-lg text-xs font-medium h-9">
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleRegenerate}
                    className="rounded-lg text-xs font-medium h-9 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {regenerateMutation.isPending && (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    )}
                    Revoke & regenerate
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {/* Integration Guide */}
        <div className="rounded-xl bg-card border border-border overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-border flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Quick cURL example</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Create a hosted UPI payment link in one POST request.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs font-medium gap-1.5 shrink-0"
              onClick={() => copyToClipboard(curlExample, "cURL example")}
            >
              {copiedKey === "cURL example" ? (
                <Check className="h-3.5 w-3.5 text-success" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>Copy</span>
            </Button>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <pre className="p-4 rounded-lg bg-background text-foreground font-mono text-xs leading-relaxed overflow-x-auto border border-border">
              {curlExample}
            </pre>

            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">Example response</p>
              <pre className="p-4 rounded-lg bg-background text-foreground font-mono text-xs leading-relaxed overflow-x-auto border border-border">
                {responseExample}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
