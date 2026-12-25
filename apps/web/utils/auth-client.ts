import { createAuthClient } from "better-auth/react";
import { env } from "@/env";
import { organizationClient } from "better-auth/client/plugins";

export const { signIn, signOut, signUp, useSession, getSession } =
  createAuthClient({
    baseURL: env.NEXT_PUBLIC_BASE_URL,
    plugins: [organizationClient()],
  });
