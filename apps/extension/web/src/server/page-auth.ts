import { redirect } from "next/navigation";

import { auth } from "./auth";

export async function requireAuthenticatedPageSession() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  return session;
}
