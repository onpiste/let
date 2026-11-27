import { signOut, useSession } from "next-auth/react";
import { trpc } from "@/lib/trpc";

export function useDeleteAccount() {
  const session = useSession();
  const deleteAccountMutation = trpc.user.deleteAccount.useMutation();

  return {
    deleteAccount: async (typedEmail: string) => {
      if (!session.data) {
        return false;
      }
      const expectedEmail = session.data.user?.email;
      if (!expectedEmail) {
        return false;
      }

      // Verify if user input email matches
      if (typedEmail !== expectedEmail) {
        return false;
      }

      // If email matches, delete account
      await deleteAccountMutation.mutateAsync();

      // Use signOut's callbackUrl parameter for redirect to avoid RSC fetch failure
      await signOut({
        callbackUrl: "/",
        redirect: true,
      });

      return true;
    },
  };
}
