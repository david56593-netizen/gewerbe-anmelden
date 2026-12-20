import { NextResponse, type NextRequest } from "next/server";

/**
 * Zusätzliche Schutzschicht vor dem Verwaltungsbereich. Die eigentliche Prüfung der Anmeldung
 * passiert auf jeder Seite und bei jeder Aktion gegen die Datenbank (src/lib/admin/session.ts).
 * Hier nur: ohne Sitzungs-Cookie sofort zur Anmeldung, und strenge Sicherheits-Header.
 * Anders als beim Grundbuchportal gibt es keinen Schalter: Die Anmeldung ist immer Pflicht.
 */
const PUBLIC = ["/admin/anmelden", "/admin/einrichten"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasCookie = request.cookies.has("__Host-ga_admin") || request.cookies.has("ga_admin");
  const res =
    !hasCookie && !PUBLIC.includes(pathname)
      ? NextResponse.redirect(new URL("/admin/anmelden", request.url))
      : NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "no-store, max-age=0");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "same-origin");
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
