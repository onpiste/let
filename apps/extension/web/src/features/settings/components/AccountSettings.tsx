"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useSession } from "next-auth/react";
// src/features/settings/components/AccountSettings.tsx
import { useState } from "react";

import { useDeleteAccount } from "../hooks/useDeleteAccount";

export default function AccountSettings() {
  const { data: session } = useSession();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const { deleteAccount } = useDeleteAccount();

  const handleDeleteAccount = async () => {
    try {
      setIsDeleting(true);
      setError(null);
      setEmailError(null);

      // Verify if user input email matches
      const expectedEmail = session?.user?.email;
      if (!expectedEmail) {
        setEmailError("Unable to verify your email address");
        setIsDeleting(false);
        return;
      }

      if (!confirmEmail) {
        setEmailError("Please enter your email address to confirm");
        setIsDeleting(false);
        return;
      }

      const success = await deleteAccount(confirmEmail);

      if (!success) {
        setEmailError(
          "The email address you entered does not match your account email"
        );
        setIsDeleting(false);
      }
      // Note: No need to handle success case here, as useDeleteAccount hook will handle logout and redirect
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unknown error occurred"
      );
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-8">
      <h1 className="text-lg">Account</h1>

      <Avatar className="h-12 w-12 rounded-lg">
        <AvatarImage
          src={session?.user?.image || ""}
          alt={session?.user?.name || "User"}
        />
        <AvatarFallback>{session?.user?.name?.[0] || "U"}</AvatarFallback>
      </Avatar>

      <div>
        <h3 className="text-base font-medium">Name</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {session?.user?.name || "Example Name"}
        </p>
      </div>

      <div>
        <h3 className="text-base font-medium">Email</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {session?.user?.email || "example@google.com"}
        </p>
      </div>

      <Separator />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-10">
        <div>
          <h2 className="text-base font-medium">Delete account</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Deleting your account will permanently remove all stored files,
            cancel your subscription, and erase any unused credits.
          </p>
        </div>

        <Button
          variant="secondary"
          className="w-fit text-red-500 shadow-none"
          onClick={() => setIsDeleteDialogOpen(true)}
        >
          Delete account
        </Button>
      </div>

      {/* Delete Account Dialog */}
      <AlertDialog
        open={isDeleteDialogOpen}
        onOpenChange={(open) => {
          // Prevent closing the dialog if deletion is in progress
          if (isDeleting) {
            return;
          }

          setIsDeleteDialogOpen(open);
          if (!open) {
            // Reset form state
            setConfirmEmail("");
            setEmailError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete your
              account and remove your data from our servers.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="confirm-email">
                Enter{" "}
                <span className="font-medium">{session?.user?.email}</span> to
                confirm deletion
              </Label>
              <Input
                id="confirm-email"
                value={confirmEmail}
                onChange={(e) => setConfirmEmail(e.target.value)}
                placeholder="Enter your email address"
                disabled={isDeleting}
                className="shadow-none"
              />
              {emailError && (
                <p className="text-sm text-red-500">{emailError}</p>
              )}
            </div>
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting} className="shadow-none">
              Cancel
            </AlertDialogCancel>
            <Button
              className="bg-destructive hover:bg-destructive/90 shadow-none"
              onClick={(e) => {
                e.preventDefault();
                handleDeleteAccount();
              }}
              disabled={isDeleting || !confirmEmail}
            >
              {isDeleting ? "Deleting..." : "Delete Account"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
