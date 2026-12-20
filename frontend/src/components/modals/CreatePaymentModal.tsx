import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useCreatePayment,
  getListPaymentsQueryKey,
  getGetMerchantStatsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Loader2, Copy, ExternalLink, Check } from "lucide-react";

const createPaymentSchema = z.object({
  amount: z.coerce
    .number()
    .min(1, { message: "Amount must be at least ₹1" })
    .max(100000, { message: "Amount cannot exceed ₹100,000" }),
  orderId: z.string().min(1, { message: "Order ID is required" }),
  description: z.string().optional(),
  customerPhone: z.string().optional(),
});

type CreatePaymentFormValues = z.infer<typeof createPaymentSchema>;

interface CreatePaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreatePaymentModal({ open, onOpenChange }: CreatePaymentModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createMutation = useCreatePayment();
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const generateOrderId = () => `ORD-${Date.now().toString().slice(-6)}`;

  const form = useForm<CreatePaymentFormValues>({
    resolver: zodResolver(createPaymentSchema),
    defaultValues: {
      amount: undefined,
      orderId: generateOrderId(),
      description: "",
      customerPhone: "",
    },
  });

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setTimeout(() => {
        form.reset({
          amount: undefined,
          orderId: generateOrderId(),
          description: "",
          customerPhone: "",
        });
        setCreatedUrl(null);
        setCopied(false);
      }, 200);
    }
    onOpenChange(newOpen);
  };

  const onSubmit = (data: CreatePaymentFormValues) => {
    const amountInPaise = Math.round(data.amount * 100);

    createMutation.mutate(
      {
        data: {
          ...data,
          amount: amountInPaise,
        },
      },
      {
        onSuccess: (res) => {
          setCreatedUrl(res.paymentUrl);
          queryClient.invalidateQueries({ queryKey: getListPaymentsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetMerchantStatsQueryKey() });
          toast({
            title: "Payment link created",
            description: "Share the checkout link with your customer.",
          });
        },
        onError: (err: any) => {
          toast({
            title: "Could not create payment",
            description: err?.message || "An unexpected error occurred.",
            variant: "destructive",
          });
        },
      }
    );
  };

  const copyToClipboard = () => {
    if (!createdUrl) return;
    navigator.clipboard.writeText(createdUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: "Copied", description: "Payment URL copied to clipboard." });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md bg-card border-border rounded-xl p-6">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-lg font-semibold text-foreground">
            {createdUrl ? "Payment link ready" : "Create payment link"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {createdUrl
              ? "Send this link to your customer to collect payment via UPI."
              : "Generate a hosted UPI checkout page and QR code."}
          </DialogDescription>
        </DialogHeader>

        {createdUrl ? (
          <div className="space-y-4 pt-2">
            <div className="p-4 rounded-lg bg-muted/40 border border-border space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-success">
                <Check className="h-4 w-4" />
                <span>Hosted checkout created</span>
              </div>

              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={createdUrl}
                  className="font-mono text-xs h-9 rounded-lg bg-background select-all"
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={copyToClipboard}
                  className="h-9 w-9 shrink-0 rounded-lg"
                  aria-label="Copy link"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-success" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  asChild
                  className="h-9 w-9 shrink-0 rounded-lg"
                  aria-label="Open checkout"
                >
                  <a href={createdUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
              </div>
            </div>

            <DialogFooter>
              <Button
                onClick={() => handleOpenChange(false)}
                className="w-full h-9 rounded-lg text-xs font-medium"
              >
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-2">
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">Amount (₹)</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                            ₹
                          </span>
                          <Input
                            type="number"
                            step="0.01"
                            min="1"
                            placeholder="0.00"
                            disabled={createMutation.isPending}
                            className="pl-7 h-9 rounded-lg bg-background text-sm tabular-nums"
                            {...field}
                          />
                        </div>
                      </FormControl>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="orderId"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel className="text-xs font-medium">Order ID</FormLabel>
                        <button
                          type="button"
                          onClick={() => form.setValue("orderId", generateOrderId())}
                          className="text-[11px] text-primary hover:underline font-medium cursor-pointer"
                        >
                          Regenerate
                        </button>
                      </div>
                      <FormControl>
                        <Input
                          placeholder="ORD-12345"
                          disabled={createMutation.isPending}
                          className="h-9 rounded-lg font-mono text-xs bg-background"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-medium">Description (optional)</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Invoice or order memo"
                        disabled={createMutation.isPending}
                        className="h-9 rounded-lg bg-background text-xs"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <DialogFooter className="pt-3 border-t border-border gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                  disabled={createMutation.isPending}
                  className="rounded-lg h-9 text-xs font-medium"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="rounded-lg h-9 text-xs font-medium gap-1.5"
                >
                  {createMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Create link</span>
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
