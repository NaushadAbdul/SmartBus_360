import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const STUDENT_ALLOWED_DOMAIN = "@amritasai.org.in";

export async function proxy(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const { pathname, searchParams } = request.nextUrl;
  if (
    pathname === "/" &&
    (searchParams.has("code") ||
      (searchParams.has("token_hash") && searchParams.has("type")) ||
      searchParams.has("error"))
  ) {
    if (searchParams.has("error") && !searchParams.has("code")) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("error", "oauth-failed");
      const desc = searchParams.get("error_description") || searchParams.get("error");
      if (desc) loginUrl.searchParams.set("msg", desc);
      return NextResponse.redirect(loginUrl);
    }
    const callbackUrl = new URL("/auth/callback", request.url);
    searchParams.forEach((value, key) => callbackUrl.searchParams.set(key, value));
    return NextResponse.redirect(callbackUrl);
  }

  // Fast local JWKS verification (~2ms) instead of 400ms remote /auth/v1/user roundtrip;
  // server layouts & API routes still verify active DB profile & role via requireRole/requireApiRole.
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims ?? null;

  const isDriverArea = pathname === "/driver" || pathname.startsWith("/driver/");
  const isProtected =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/staff" ||
    pathname.startsWith("/staff/") ||
    isDriverArea ||
    pathname === "/student" ||
    pathname.startsWith("/student/");

  if (!claims && isProtected) {
    const loginUrl = new URL(isDriverArea ? "/driver-login" : "/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (
    claims &&
    (pathname === "/login" || pathname === "/driver-login" || pathname === "/")
  ) {
    const metaRole = (claims.user_metadata as { role?: string } | undefined)?.role;
    const email = typeof claims.email === "string" ? claims.email.toLowerCase() : "";

    if (metaRole === "ADMIN") {
      return NextResponse.redirect(new URL("/admin/dashboard", request.url));
    }
    if (metaRole === "STAFF") {
      return NextResponse.redirect(new URL("/staff/dashboard", request.url));
    }
    if (metaRole === "DRIVER") {
      return NextResponse.redirect(new URL("/driver/bus-tracker", request.url));
    }
    if (metaRole === "STUDENT") {
      if (!email.endsWith(STUDENT_ALLOWED_DOMAIN)) {
        return NextResponse.redirect(
          new URL("/unauthorized?reason=student-domain", request.url)
        );
      }
      return NextResponse.redirect(new URL("/student/dashboard", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api/|auth/callback|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
