import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation } from "wouter";
import { useRegisterMerchant } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { QrCapture } from "@/components/QrCapture";
import { parseUpiQrPayloadClient, PERSONAL_QR_DISCLAIMER } from "@/lib/upiQr";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Loader2,
  Copy,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Check,
} from "lucide-react";
import { BsQrCode } from "react-icons/bs";

const registerSchema = z.object({
  businessName: z.string().min(2, { message: "Business name must be at least 2 characters" }),
  phone: z
    .string()
    .regex(/^[6-9]\d{9}$/, { message: "Enter a valid 10-digit Indian mobile number" }),
  email: z.string().email({ message: "Enter a valid email address" }),
  password: z.string().min(8, { message: "Password must be at least 8 characters" }),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function Register() {
  const [, setLocation] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();
  const registerMutation = useRegisterMerchant();
  const [apiKeys, setApiKeys] = useState<{ public: string; secret: string } | null>(null);
  const [pendingAuth, setPendingAuth] = useState<{ token: string; merchant: any } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState("");
  const [qrError, setQrError] = useState<string | null>(null);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: "",
      password: "",
      businessName: "",
      phone: "",
    },
  });

  const onSubmit = (data: RegisterFormValues) => {
    const trimmedQr = qrPayload.trim();
    if (!trimmedQr) {
      setQrError("Upload or paste your bank/PSP merchant UPI QR code to continue.");
      return;
    }

    const parsed = parseUpiQrPayloadClient(trimmedQr);
    if (!parsed.ok) {
      setQrError(parsed.error);
      return;
    }
    if (!parsed.data.isMerchantQr) {
      setQrError(PERSONAL_QR_DISCLAIMER);
      return;
    }

    setQrError(null);
    registerMutation.mutate(
      { data: { ...data, qrPayload: trimmedQr } },
      {
        onSuccess: (res) => {
          setApiKeys({ public: res.apiKeyPublic, secret: res.apiKeySecret });
          setPendingAuth({ token: res.token, merchant: res.merchant });
          toast({
            title: "Account created",
            description: "Save your Secret API Key before entering the dashboard.",
          });
        },
        onError: (err: any) => {
          toast({
            title: "Registration failed",
            description:
              err?.data?.error ||
              err?.message ||
              "Could not create account. Please check your details.",
            variant: "destructive",
          });
        },
      }
    );
  };

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(type);
    setTimeout(() => setCopiedKey(null), 2000);
    toast({ title: "Copied", description: `${type} copied to clipboard.` });
  };

  if (apiKeys) {
    return (
      <div className="min-h-screen w-full bg-background flex items-center justify-center p-4 sm:p-6 font-sans">
        <div className="w-full max-w-lg rounded-2xl bg-card border border-border overflow-hidden">
          <div className="px-6 py-7 sm:px-8 bg-brand-panel border-b border-brand-panel-border flex items-start gap-4">
            <div className="h-11 w-11 rounded-xl bg-brand-panel-accent text-[#0A0C09] flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-brand-panel-foreground">
                Merchant account ready
              </h1>
              <p className="text-sm text-brand-panel-muted mt-1">
                Copy and store your API credentials before opening the dashboard.
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            <Alert className="bg-warning/10 border-warning/30 text-foreground rounded-lg">
              <AlertTriangle className="h-4 w-4 text-warning" />
              <AlertTitle className="text-sm font-semibold">Secret key shown once</AlertTitle>
              <AlertDescription className="text-xs text-muted-foreground mt-0.5">
                We only store a SHA-256 hash of your secret key. If you lose it, rotate it from API Keys.
              </AlertDescription>
            </Alert>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Public API Key</label>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={apiKeys.public}
                    className="font-mono text-xs bg-background h-10 rounded-lg select-all"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => copyToClipboard(apiKeys.public, "Public Key")}
                    aria-label="Copy Public Key"
                  >
                    {copiedKey === "Public Key" ? (
                      <Check className="h-4 w-4 text-primary" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-destructive">Secret API Key</label>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={apiKeys.secret}
                    className="font-mono text-xs bg-background border-destructive/40 h-10 rounded-lg select-all"
                  />
                  <Button
                    variant="secondary"
                    size="icon"
                    onClick={() => copyToClipboard(apiKeys.secret, "Secret Key")}
                    aria-label="Copy Secret Key"
                  >
                    {copiedKey === "Secret Key" ? (
                      <Check className="h-4 w-4 text-primary" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </div>

            <Button
              size="lg"
              className="w-full"
              onClick={() => {
                if (pendingAuth) {
                  login(pendingAuth.token, pendingAuth.merchant);
                }
                setLocation("/dashboard");
              }}
            >
              <span>Enter Merchant Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-background flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-4xl rounded-2xl border border-border bg-card overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left brand panel */}
        <aside className="hidden md:flex md:col-span-5 bg-brand-panel text-brand-panel-foreground p-8 flex-col justify-between border-r border-brand-panel-border">
          <Link href="/" className="inline-flex items-center gap-2.5 w-fit">
            <div className="h-8 w-8 rounded-lg bg-brand-panel-accent text-[#0A0C09] flex items-center justify-center">
              <BsQrCode className="h-4 w-4" />
            </div>
            <span className="text-[15px] font-bold tracking-tight">Free Pi</span>
          </Link>

          <div className="space-y-4">
            <h2 className="text-2xl font-bold tracking-tight leading-snug">
              Start accepting direct UPI links in under a minute.
            </h2>
            <ul className="space-y-2.5 text-sm text-brand-panel-muted">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-brand-panel-accent shrink-0" />
                Funds go directly to your own VPA
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-brand-panel-accent shrink-0" />
                Instant API key generation on signup
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-brand-panel-accent shrink-0" />
                Manual UTR verification control
              </li>
            </ul>
          </div>

          <p className="text-xs text-brand-panel-muted">
            Zero setup cost · Zero commissions.
          </p>
        </aside>

        {/* Right form panel */}
        <main className="md:col-span-7 p-6 sm:p-9">
          <div className="flex items-center justify-between mb-6">
            <Link href="/" className="md:hidden inline-flex items-center gap-2 text-foreground">
              <span className="h-7 w-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
                <BsQrCode className="h-3.5 w-3.5" />
              </span>
              <span className="text-sm font-bold tracking-tight">Free Pi</span>
            </Link>
            <Button asChild variant="ghost" size="sm" className="ml-auto h-8 px-2.5">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to home</span>
              </Link>
            </Button>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Create merchant account
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Scan or upload your merchant UPI QR code to begin creating hosted payment links.
            </p>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="businessName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium text-foreground">
                        Business name
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Acme Studio"
                          disabled={registerMutation.isPending}
                          className="h-10 rounded-lg bg-background text-sm"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium text-foreground">
                        Mobile number
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="9876543210"
                          type="tel"
                          maxLength={10}
                          disabled={registerMutation.isPending}
                          className="h-10 rounded-lg bg-background font-mono text-sm tabular-nums"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />
              </div>

              <div className="space-y-2 rounded-xl border border-border bg-background/40 p-4">
                <label
                  htmlFor="register-merchant-qr"
                  className="text-xs font-medium text-foreground block"
                >
                  Merchant UPI QR code <span className="text-destructive">*</span>
                </label>
                <QrCapture
                  id="register-merchant-qr"
                  value={qrPayload}
                  onChange={(next) => {
                    setQrPayload(next);
                    if (qrError) setQrError(null);
                  }}
                  disabled={registerMutation.isPending}
                />
                {qrError && (
                  <p className="text-xs font-medium text-destructive">{qrError}</p>
                )}
              </div>

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-medium text-foreground">
                      Email address
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="you@domain.com"
                        type="email"
                        autoComplete="email"
                        disabled={registerMutation.isPending}
                        className="h-10 rounded-lg bg-background text-sm"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-medium text-foreground">
                      Password
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="At least 8 characters"
                        type="password"
                        autoComplete="new-password"
                        disabled={registerMutation.isPending}
                        className="h-10 rounded-lg bg-background text-sm"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <Button type="submit" size="lg" className="w-full mt-2" disabled={registerMutation.isPending}>
                {registerMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>Create account</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          </Form>

          <p className="text-center text-sm text-muted-foreground mt-6 pt-5 border-t border-border">
            Already have an account?{" "}
            <Link href="/login" className="text-primary font-semibold hover:underline">
              Sign in
            </Link>
          </p>
        </main>
      </div>
    </div>
  );
}
