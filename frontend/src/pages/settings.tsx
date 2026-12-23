import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/lib/auth";
import {
  useUpdateMerchantProfile,
  useUpdateUpiQr,
  getGetCurrentMerchantQueryKey,
  getUpiRotationQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { QrCapture } from "@/components/QrCapture";
import { parseUpiQrPayloadClient } from "@/lib/upiQr";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckCircle2, Loader2, Lock, QrCode, Save, AlertTriangle } from "lucide-react";

const profileSchema = z.object({
  businessName: z.string().min(2, { message: "Business name must be at least 2 characters" }),
  phone: z.string().optional(),
});

const securitySchema = z.object({
  currentPassword: z.string().min(1, { message: "Current password is required" }),
  newPassword: z.string().min(8, { message: "Password must be at least 8 characters" }),
});

type ProfileFormValues = z.infer<typeof profileSchema>;
type SecurityFormValues = z.infer<typeof securitySchema>;

export default function Settings() {
  const { merchant } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateMutation = useUpdateMerchantProfile();
  const updateQrMutation = useUpdateUpiQr();
  const [qrPayload, setQrPayload] = useState("");

  const parsedQr = useMemo(() => {
    if (!qrPayload.trim()) return null;
    return parseUpiQrPayloadClient(qrPayload);
  }, [qrPayload]);

  const canApplyQr = Boolean(parsedQr && parsedQr.ok && parsedQr.data.isMerchantQr);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      businessName: merchant?.businessName || "",
      phone: merchant?.phone || "",
    },
  });

  const securityForm = useForm<SecurityFormValues>({
    resolver: zodResolver(securitySchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
    },
  });

  const onProfileSubmit = (data: ProfileFormValues) => {
    updateMutation.mutate(
      { data: { businessName: data.businessName } },
      {
        onSuccess: (updatedMerchant) => {
          queryClient.setQueryData(getGetCurrentMerchantQueryKey(), updatedMerchant);
          toast({
            title: "Profile saved",
            description: "Your merchant details have been updated.",
          });
        },
        onError: (err: any) => {
          toast({
            title: "Update failed",
            description: err?.data?.error || err?.message || "Could not update profile.",
            variant: "destructive",
          });
        },
      }
    );
  };

  const handleApplyQr = () => {
    const trimmed = qrPayload.trim();
    if (!trimmed || !canApplyQr) return;

    updateQrMutation.mutate(
      { qrPayload: trimmed },
      {
        onSuccess: (updatedMerchant) => {
          queryClient.setQueryData(getGetCurrentMerchantQueryKey(), updatedMerchant);
          queryClient.invalidateQueries({ queryKey: getUpiRotationQueryKey() });
          setQrPayload("");
          toast({
            title: "Merchant QR updated",
            description: `Active VPA set to ${updatedMerchant.upiId} (MCC ${updatedMerchant.merchantCategory || "0000"}).`,
          });
        },
        onError: (err: any) => {
          toast({
            title: "QR update failed",
            description: err?.data?.error || err?.message || "Could not apply merchant QR.",
            variant: "destructive",
          });
        },
      }
    );
  };

  const onSecuritySubmit = (data: SecurityFormValues) => {
    updateMutation.mutate(
      { data },
      {
        onSuccess: () => {
          securityForm.reset();
          toast({
            title: "Password updated",
            description: "Your account password has been changed.",
          });
        },
        onError: (err: any) => {
          toast({
            title: "Update failed",
            description: err?.message || "Could not change password.",
            variant: "destructive",
          });
        },
      }
    );
  };

  if (!merchant) return null;

  return (
    <AppLayout>
      <div className="workspace-page flex-1 space-y-6 p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full">
        <div className="workspace-page-header">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Settings
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage the business details shown on checkout pages and update your password.
          </p>
        </div>

        <Tabs defaultValue="profile" className="space-y-5">
          <TabsList className="bg-muted border border-border p-1 rounded-lg h-9 inline-flex">
            <TabsTrigger
              value="profile"
              className="rounded-md px-3.5 h-7 text-xs font-medium data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:border data-[state=active]:border-primary/30"
            >
              Business profile
            </TabsTrigger>
            <TabsTrigger
              value="security"
              className="rounded-md px-3.5 h-7 text-xs font-medium data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:border data-[state=active]:border-primary/30"
            >
              Security
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile">
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 sm:px-6 py-4 border-b border-border">
                <h2 className="text-sm font-semibold text-foreground">Business details</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Displayed to customers on every hosted UPI payment page.
                </p>
              </div>

              <Form {...profileForm}>
                <form onSubmit={profileForm.handleSubmit(onProfileSubmit)}>
                  <div className="p-5 sm:p-6 space-y-4">
                    <FormField
                      control={profileForm.control}
                      name="businessName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">Business name</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              disabled={updateMutation.isPending}
                              className="h-10 rounded-lg bg-background text-sm"
                            />
                          </FormControl>
                          <FormDescription className="text-[11px]">
                            Name shown to customers during UPI checkout.
                          </FormDescription>
                          <FormMessage className="text-xs" />
                        </FormItem>
                      )}
                    />

                    <div className="space-y-3 pt-2 border-t border-border">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <label className="text-xs font-medium text-foreground block">
                            Primary UPI ID (QR-locked)
                          </label>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Updated exclusively from a verified bank/PSP merchant QR code.
                          </p>
                        </div>
                        {merchant.qrVerified ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary shrink-0">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Merchant QR verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warning shrink-0">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            QR not yet scanned
                          </span>
                        )}
                      </div>

                      <Input
                        value={merchant.upiId}
                        readOnly
                        disabled
                        className="h-10 rounded-lg font-mono text-sm bg-muted/50 text-foreground"
                      />

                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border bg-background/60 px-4 py-3 text-xs">
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">Payee name in UPI app</dt>
                          <dd className="font-medium text-foreground truncate mt-0.5">
                            {merchant.payeeName || `${merchant.businessName} (fallback)`}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Merchant category (MCC)</dt>
                          <dd className="font-mono font-medium text-foreground tabular-nums mt-0.5">
                            {merchant.merchantCategory || "0000"}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
                      <FormField
                        control={profileForm.control}
                        name="phone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium text-muted-foreground">
                              Registered phone
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                readOnly
                                disabled
                                className="h-10 rounded-lg bg-muted/50 text-muted-foreground font-mono text-xs tabular-nums"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <div className="space-y-2">
                        <label className="text-xs font-medium text-muted-foreground block">
                          Account email
                        </label>
                        <Input
                          value={merchant.email}
                          readOnly
                          disabled
                          className="h-10 rounded-lg bg-muted/50 text-muted-foreground font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="px-5 sm:px-6 py-4 bg-muted/25 border-t border-border flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={updateMutation.isPending}
                      className="h-9 px-4 rounded-lg text-xs font-medium gap-1.5"
                    >
                      {updateMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>Save changes</span>
                    </Button>
                  </div>
                </form>
              </Form>
            </div>

            <div className="mt-5 rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 sm:px-6 py-4 border-b border-border">
                <h2 className="text-sm font-semibold text-foreground">Update merchant UPI QR</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Replace your primary UPI ID, registered payee name, and MCC across all generated
                  payment links (including Dynamic UPI Rotation links).
                </p>
              </div>
              <div className="p-5 sm:p-6 space-y-4">
                <QrCapture
                  id="settings-merchant-qr"
                  value={qrPayload}
                  onChange={setQrPayload}
                  disabled={updateQrMutation.isPending}
                />
              </div>
              <div className="px-5 sm:px-6 py-4 bg-muted/25 border-t border-border flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={!canApplyQr || updateQrMutation.isPending}
                  onClick={handleApplyQr}
                  className="h-9 px-4 rounded-lg text-xs font-medium gap-1.5 whitespace-nowrap"
                >
                  {updateQrMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <QrCode className="h-3.5 w-3.5" />
                  )}
                  <span>Apply QR to my account</span>
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="security">
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <div className="px-5 sm:px-6 py-4 border-b border-border">
                <h2 className="text-sm font-semibold text-foreground">Password</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Use a strong, unique password for your merchant account.
                </p>
              </div>

              <Form {...securityForm}>
                <form onSubmit={securityForm.handleSubmit(onSecuritySubmit)}>
                  <div className="p-5 sm:p-6 space-y-4">
                    <FormField
                      control={securityForm.control}
                      name="currentPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">Current password</FormLabel>
                          <FormControl>
                            <Input
                              type="password"
                              placeholder="••••••••••••"
                              {...field}
                              disabled={updateMutation.isPending}
                              className="h-10 rounded-lg bg-background text-sm"
                            />
                          </FormControl>
                          <FormMessage className="text-xs" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={securityForm.control}
                      name="newPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">
                            New password (min 8 characters)
                          </FormLabel>
                          <FormControl>
                            <Input
                              type="password"
                              placeholder="••••••••••••"
                              {...field}
                              disabled={updateMutation.isPending}
                              className="h-10 rounded-lg bg-background text-sm"
                            />
                          </FormControl>
                          <FormMessage className="text-xs" />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="px-5 sm:px-6 py-4 bg-muted/25 border-t border-border flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={updateMutation.isPending}
                      className="h-9 px-4 rounded-lg text-xs font-medium gap-1.5"
                    >
                      {updateMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Lock className="h-3.5 w-3.5" />
                      )}
                      <span>Update password</span>
                    </Button>
                  </div>
                </form>
              </Form>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </AppLayout>
  );
}
