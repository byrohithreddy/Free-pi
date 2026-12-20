import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation } from "wouter";
import { useRegisterMerchant } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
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
  upiId: z.string().regex(/^[\w.-]+@[\w.-]+$/, { message: "Invalid UPI format (e.g. name@oksbi)" }),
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

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: "",
      password: "",
      businessName: "",
      upiId: "",
      phone: "",
    },
  });

  const onSubmit = (data: RegisterFormValues) => {
    registerMutation.mutate(
      { data: data as any },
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
            description: err?.message || "Could not create account. Please check your details.",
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

  return (
    <div className="min-h-screen w-full bg-background flex flex-col font-sans">
      <header className="h-16 px-6 flex items-center justify-between border-b border-border/70">
        <Link href="/" className="inline-flex items-center gap-2.5 text-foreground">
          <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
            <BsQrCode className="h-4 w-4" />
          </div>
          <span className="text-[15px] font-bold tracking-tight">Free Pi</span>
        </Link>
        {!apiKeys && (
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to home
          </Link>
        )}
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 py-10">
        {apiKeys ? (
          <div className="w-full max-w-lg rounded-xl bg-card border border-border p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-success/10 text-success border border-success/20 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-foreground">
                  Merchant account ready
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Copy and store your API credentials now before opening the dashboard.
                </p>
              </div>
            </div>

            <Alert className="bg-warning/10 border-warning/25 text-foreground rounded-lg">
              <AlertTriangle className="h-4 w-4 text-warning" />
              <AlertTitle className="text-sm font-semibold">Secret key shown once</AlertTitle>
              <AlertDescription className="text-xs text-muted-foreground mt-0.5">
                We only store a cryptographic hash of your secret key. If you lose it, you will need to rotate it from API Keys.
              </AlertDescription>
            </Alert>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Public API Key
                </label>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={apiKeys.public}
                    className="font-mono text-xs bg-muted/50 h-10 rounded-lg select-all"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => copyToClipboard(apiKeys.public, "Public Key")}
                    className="h-10 w-10 shrink-0 rounded-lg"
                    aria-label="Copy Public Key"
                  >
                    {copiedKey === "Public Key" ? (
                      <Check className="h-4 w-4 text-success" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-destructive">
                  Secret API Key
                </label>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={apiKeys.secret}
                    className="font-mono text-xs bg-muted/50 border-destructive/30 h-10 rounded-lg select-all"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => copyToClipboard(apiKeys.secret, "Secret Key")}
                    className="h-10 w-10 shrink-0 rounded-lg"
                    aria-label="Copy Secret Key"
                  >
                    {copiedKey === "Secret Key" ? (
                      <Check className="h-4 w-4 text-success" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </div>

            <Button
              className="w-full h-10 rounded-lg font-medium text-sm gap-2"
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
        ) : (
          <div className="w-full max-w-md">
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Create merchant account
              </h1>
              <p className="text-sm text-muted-foreground mt-1.5">
                Start creating UPI payment links directly to your own VPA.
              </p>
            </div>

            <div className="rounded-xl bg-card border border-border p-6 shadow-xs">
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
                    name="upiId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-medium text-foreground">
                          Recipient UPI ID
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="merchant@okhdfcbank"
                            disabled={registerMutation.isPending}
                            className="h-10 rounded-lg bg-background font-mono text-sm"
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
                        <div className="flex items-center justify-between">
                          <FormLabel className="text-xs font-medium text-foreground">
                            Mobile number
                          </FormLabel>
                          <span className="text-[11px] text-muted-foreground">
                            10-digit Indian mobile
                          </span>
                        </div>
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

                  <Button
                    type="submit"
                    className="w-full h-10 rounded-lg font-medium text-sm gap-2 mt-2"
                    disabled={registerMutation.isPending}
                  >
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
            </div>

            <p className="text-center text-sm text-muted-foreground mt-6">
              Already have an account?{" "}
              <Link href="/login" className="text-primary font-medium hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
