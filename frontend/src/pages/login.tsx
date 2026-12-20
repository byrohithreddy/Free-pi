import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation } from "wouter";
import { useLoginMerchant } from "@workspace/api-client-react";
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
import { Loader2, ArrowRight, ArrowLeft, Check } from "lucide-react";
import { BsQrCode } from "react-icons/bs";

const loginSchema = z.object({
  email: z.string().email({ message: "Enter a valid email address" }),
  password: z.string().min(8, { message: "Password must be at least 8 characters" }),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();
  const loginMutation = useLoginMerchant();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = (data: LoginFormValues) => {
    loginMutation.mutate(
      { data },
      {
        onSuccess: (res) => {
          login(res.token, res.merchant);
          toast({ title: "Signed in", description: "Welcome back to Free Pi." });
          setLocation("/dashboard");
        },
        onError: (err: any) => {
          toast({
            title: "Sign in failed",
            description: err?.message || "Invalid credentials. Check your email and password.",
            variant: "destructive",
          });
        },
      }
    );
  };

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
              Direct UPI payments with full control.
            </h2>
            <ul className="space-y-2.5 text-sm text-brand-panel-muted">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-brand-panel-accent shrink-0" />
                Zero platform fees on every transfer
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-brand-panel-accent shrink-0" />
                Quick UTR matching &amp; verification
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-brand-panel-accent shrink-0" />
                Built-in live API Playground
              </li>
            </ul>
          </div>

          <p className="text-xs text-brand-panel-muted">
            Open-source merchant console.
          </p>
        </aside>

        {/* Right sign-in form */}
        <main className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          <div className="flex items-center justify-between mb-8">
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
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Sign in
            </h1>
            <p className="text-sm text-muted-foreground mt-1.5">
              Access your merchant dashboard, payment links, and API keys.
            </p>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
                        disabled={loginMutation.isPending}
                        className="h-11 rounded-lg bg-background text-sm"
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
                        placeholder="••••••••"
                        type="password"
                        autoComplete="current-password"
                        disabled={loginMutation.isPending}
                        className="h-11 rounded-lg bg-background text-sm"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <Button type="submit" size="lg" className="w-full mt-2" disabled={loginMutation.isPending}>
                {loginMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>Sign in</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          </Form>

          <p className="text-center text-sm text-muted-foreground mt-6 pt-6 border-t border-border">
            New to Free Pi?{" "}
            <Link href="/register" className="text-primary font-semibold hover:underline">
              Create merchant account
            </Link>
          </p>
        </main>
      </div>
    </div>
  );
}
