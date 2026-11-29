"use client";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { trpc } from "@/lib/trpc";
import { Download } from "lucide-react";
// src/features/settings/components/BillingSettings.tsx
import { useSession } from "next-auth/react";

// Define invoice interface
interface Invoice {
  id: string;
  userId: string;
  stripeInvoiceId: string;
  stripeSubscriptionId?: string;
  amount: number;
  currency: string;
  status: string;
  billingReason?: string;
  periodStart?: Date;
  periodEnd?: Date;
  paymentMethod?: string;
  invoiceUrl?: string;
  invoicePdf?: string;
  metadata?: string;
  createdAt?: Date;
}

export default function BillingSettings() {
  const { data: session } = useSession();
  // Use the getUserInvoices endpoint we just created
  const { data: invoices, isLoading } = trpc.payment.getUserInvoices.useQuery(
    undefined,
    {
      enabled: !!session?.user?.id
    }
  );

  // Use createBillingPortalSession endpoint
  const { mutateAsync: createBillingPortal, isLoading: isCreatingPortal } =
    trpc.payment.createBillingPortalSession.useMutation();

  const { data: user } = trpc.user.getUserInfo.useQuery(undefined, {
    enabled: !!session?.user?.id
  });
  // Handle click Manage button event
  const handleManageBilling = async () => {
    try {
      // Call API to create customer portal session
      const { url } = await createBillingPortal();
      // Redirect to Stripe customer portal
      window.location.href = url;
    } catch {
      alert("Failed to open billing portal. Please try again later.");
    }
  };

  return (
    <div className="space-y-8">
      <h1 className="text-xl">Billing</h1>
      {user?.subscriptionStatus !== null && (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-10">
            <div>
              <h2 className="text-base font-medium">Manage subscription</h2>
              <p className="mt-1 text-sm text-gray-500">
                You can update payment method, address and cancel subscription.
              </p>
            </div>
            <Button
              variant="secondary"
              className="w-fit shadow-none"
              onClick={handleManageBilling}
              disabled={isCreatingPortal}
            >
              {isCreatingPortal ? "Redirecting..." : "Manage"}
            </Button>
          </div>
          <Separator />
        </>
      )}

      <div>
        <h2 className="text-base font-medium">Invoices</h2>

        {isLoading ? (
          <div className="mt-1 text-sm text-muted-foreground">
            Loading invoice history...
          </div>
        ) : invoices && invoices.length > 0 ? (
          invoices.map((invoice: Invoice) => (
            <div
              key={invoice.id}
              className="mt-1 flex items-center justify-between"
            >
              <span className="text-sm text-muted-foreground">
                {(invoice.createdAt
                  ? new Date(invoice.createdAt)
                  : new Date()
                ).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric"
                })}
              </span>
              <div className="flex items-center space-x-4">
                <span className="text-sm text-muted-foreground">
                  ${(invoice.amount / 100).toFixed(2)}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  asChild
                  disabled={!invoice.invoicePdf}
                >
                  <a
                    href={invoice.invoicePdf || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Download className="h-4 w-4" />
                  </a>
                </Button>
              </div>
            </div>
          ))
        ) : (
          <div className="mt-1 text-sm text-muted-foreground">
            No invoice history found.
          </div>
        )}
      </div>
    </div>
  );
}
