import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicEnv } from "./config";

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabasePublicEnv();
  const isProdHttps =
    process.env.NODE_ENV === "production" &&
    (Boolean(process.env.VERCEL) ||
      (process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ?? false));

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, {
              ...options,
              sameSite: options?.sameSite ?? "lax",
              secure: options?.secure ?? isProdHttps,
              path: options?.path ?? "/",
            })
          );
        } catch {
          // Server Components cannot set cookies; proxy.ts handles session refresh.
        }
      },
    },
  });
}
