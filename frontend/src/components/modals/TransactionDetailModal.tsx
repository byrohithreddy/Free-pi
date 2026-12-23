import { useState } from "react";
import { format } from "date-fns";
import {
  useConfirmPayment,
  useRejectPayment,
  useGetPayment,
  getGetPaymentQueryKey,
  getListPaymentsQueryKey,
  getGetMerchantStatsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { formatRupees } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Loader2,
  AlertTriangle,
  ExternalLink,
  Copy,
  CheckCircle2,
  XCircle,
  Check,
  Clock,
} from "lucide-react";

interface TransactionDetailModalProps {
  transactionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TransactionDetailModal({
  transactionId,
  open,
  onOpenChange,
}: TransactionDetailModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [utrNumber, setUtrNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const { data: transaction, isLoading } = useGetPayment(transactionId || "", {
    query: {
      enabled: !!transactionId && open,
      queryKey: transactionId ? getGetPaymentQueryKey(transactionId) : ["none"],
    },
  });

  const confirmMutation = useConfirmPayment();
  const rejectMutation = useRejectPayment();

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setUtrNumber("");
      setNotes("");
      setCopiedLink(false);
      setCopiedUpi(false);
    }
    onOpenChange(newOpen);
  };

  const handleConfirm = () => {
    if (!transaction) return;

    confirmMutation.mutate(
      {
        transactionId: transaction.transactionId,
        data: {
          utrNumber: utrNumber.trim() || undefined,
          notes: notes.trim() || undefined,
        },
      },
      {
        onSuccess: (updatedTx) => {
          queryClient.setQueryData(getGetPaymentQueryKey(transaction.transactionId), updatedTx);
          queryClient.invalidateQueries({ queryKey: getListPaymentsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetMerchantStatsQueryKey() });
          toast({
            title: "Payment confirmed",
            description: "Transaction marked as confirmed.",
          });
        },
        onError: (err: any) => {
          toast({
            title: "Confirmation failed",
            description: err?.message || "Could not confirm payment.",
            variant: "destructive",
          });
        },
      }
    );
  };

  const handleReject = () => {
    if (!transaction) return;

    rejectMutation.mutate(
      {
        transactionId: transaction.transactionId,
        data: {
          notes: notes.trim() || undefined,
        },
      },
      {
        onSuccess: (updatedTx) => {
          queryClient.setQueryData(getGetPaymentQueryKey(transaction.transactionId), updatedTx);
          queryClient.invalidateQueries({ queryKey: getListPaymentsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetMerchantStatsQueryKey() });
          toast({
            title: "Payment rejected",
            description: "Transaction has been declined.",
          });
        },
        onError: (err: any) => {
          toast({
            title: "Action failed",
            description: err?.message || "Could not reject payment.",
            variant: "destructive",
          });
        },
      }
    );
  };

  const renderStatus = (status: string) => {
    if (status === "CONFIRMED") {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Confirmed
        </span>
      );
    }
    if (status === "REJECTED") {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-destructive">
          <XCircle className="h-3.5 w-3.5" />
          Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warning">
        <Clock className="h-3.5 w-3.5" />
        Pending review
      </span>
    );
  };

  const isPending = transaction?.status === "PENDING";
  const isProcessing = confirmMutation.isPending || rejectMutation.isPending;
  const paymentLink = transaction ? `${window.location.origin}/pay/${transaction.transactionId}` : "";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-lg max-h-[88svh] overflow-y-auto bg-card border-border rounded-xl p-4 sm:p-6">
        <DialogHeader className="space-y-1">
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle className="text-lg font-semibold text-foreground">
              Transaction details
            </DialogTitle>
            {transaction && renderStatus(transaction.status)}
          </div>
          <DialogDescription className="text-xs font-mono text-muted-foreground">
            {transaction?.transactionId || "Loading..."}
          </DialogDescription>
        </DialogHeader>

        {isLoading || !transaction ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2.5">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span className="text-xs text-muted-foreground">Loading payment record...</span>
          </div>
        ) : (
          <div className="space-y-5 pt-2">
            {/* Amount block */}
            <div className="p-4 rounded-xl bg-brand-panel border border-brand-panel-border flex items-baseline justify-between gap-4">
              <div>
                <span className="text-xs text-brand-panel-muted block">Order ID</span>
                <span className="text-sm font-mono font-medium text-brand-panel-foreground">
                  {transaction.orderId}
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs text-brand-panel-muted block">Amount</span>
                <span className="text-2xl font-bold text-brand-panel-foreground tabular-nums">
                  {formatRupees(transaction.amount, 2)}
                </span>
              </div>
            </div>

            {/* Metadata grid */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs border-y border-border py-4">
              <div>
                <span className="text-muted-foreground block mb-0.5">Created</span>
                <span className="font-medium text-foreground tabular-nums">
                  {format(new Date(transaction.createdAt), "MMM d, yyyy · h:mm a")}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Updated</span>
                <span className="font-medium text-foreground tabular-nums">
                  {transaction.confirmedAt
                    ? format(new Date(transaction.confirmedAt), "MMM d, yyyy · h:mm a")
                    : "Pending"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Customer</span>
                <span className="font-medium text-foreground truncate block">
                  {transaction.customerName || "Not provided"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Email</span>
                <span className="font-medium text-foreground truncate block">
                  {transaction.customerEmail || "Not provided"}
                </span>
              </div>
              {transaction.receivingUpiId && (
                <div className="col-span-2 pt-2 border-t border-border/70 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-muted-foreground block mb-0.5">Receiving UPI ID</span>
                    <span className="font-mono font-medium text-foreground truncate block">
                      {transaction.receivingUpiId}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-md shrink-0"
                    aria-label="Copy receiving UPI ID"
                    onClick={() => {
                      navigator.clipboard.writeText(transaction.receivingUpiId || "");
                      setCopiedUpi(true);
                      setTimeout(() => setCopiedUpi(false), 2000);
                    }}
                  >
                    {copiedUpi ? (
                      <Check className="h-3.5 w-3.5 text-success" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              )}
              {transaction.description && (
                <div className="col-span-2 pt-2 border-t border-border/70">
                  <span className="text-muted-foreground block mb-0.5">Description</span>
                  <span className="text-foreground">{transaction.description}</span>
                </div>
              )}
            </div>

            {/* Checkout link */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-muted-foreground">Checkout URL</span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-md"
                    aria-label="Copy checkout URL"
                    onClick={() => {
                      navigator.clipboard.writeText(paymentLink);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5 text-success" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-md"
                    aria-label="Open checkout URL"
                    asChild
                  >
                    <a href={paymentLink} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              </div>
              <Input readOnly value={paymentLink} className="h-9 text-xs font-mono bg-muted/40" />
            </div>

            {/* Audit details when resolved */}
            {!isPending && (transaction.utrNumber || transaction.merchantNotes) && (
              <div className="p-4 rounded-lg bg-muted/30 border border-border space-y-2.5 text-xs">
                <span className="font-medium text-muted-foreground block">Verification details</span>
                {transaction.utrNumber && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">UTR reference</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {transaction.utrNumber}
                    </span>
                  </div>
                )}
                {transaction.merchantNotes && (
                  <div>
                    <span className="text-muted-foreground block mb-1">Notes</span>
                    <p className="p-2.5 rounded-md bg-background border border-border text-foreground">
                      {transaction.merchantNotes}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Pending review actions */}
            {isPending && (
              <div className="space-y-4 p-4 rounded-lg bg-muted/30 border border-border">
                <Alert className="bg-warning/10 border-warning/25 text-foreground py-2.5 rounded-lg">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                  <AlertDescription className="text-xs text-muted-foreground leading-relaxed">
                    Verify credit directly in your bank or UPI app before confirming.
                  </AlertDescription>
                </Alert>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="utr" className="text-xs font-medium">
                      Bank UTR reference (optional)
                    </Label>
                    <Input
                      id="utr"
                      placeholder="408512345678"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      disabled={isProcessing}
                      className="h-9 rounded-lg font-mono text-xs bg-background tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="notes" className="text-xs font-medium">
                      Internal notes
                    </Label>
                    <Textarea
                      id="notes"
                      placeholder="Matched against bank SMS alert"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="resize-none h-16 rounded-lg bg-background text-xs"
                      disabled={isProcessing}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <Button
                    variant="outline"
                    className="w-full text-destructive border-destructive/40 hover:bg-destructive/15 hover:border-destructive/60"
                    onClick={handleReject}
                    disabled={isProcessing}
                  >
                    Reject
                  </Button>
                  <Button
                    className="w-full"
                    onClick={handleConfirm}
                    disabled={isProcessing}
                  >
                    {confirmMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Confirm received</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
