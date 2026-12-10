import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import {
  applySecurityHeaders,
  checkRateLimit,
  detectMaliciousPayload,
  extractClientIp,
  logSecurityEvent,
} from "./lib/security";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown): Promise<Response> {
    const clientIp = extractClientIp(request);
    const url = new URL(request.url);

    // =========================================================================
    // 1. LAYER DETEKSI & PEMBLOKIRAN ANCAMAN (WAF-LITE)
    // =========================================================================
    const attackCheck = detectMaliciousPayload(request);
    if (attackCheck.isMalicious) {
      logSecurityEvent({
        ip: clientIp,
        tipe: "PAYLOAD_ATTACK",
        keparahan: "HIGH",
        path: `${url.pathname}${url.search}`,
        detail: attackCheck.reason || "Pola serangan siber berbahaya diblokir",
        userAgent: request.headers.get("user-agent") || undefined,
      });

      const blockedHeaders = new Headers({
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store, no-cache, must-revalidate",
      });
      applySecurityHeaders(blockedHeaders);

      return new Response(
        JSON.stringify({
          error: "Akses Ditolak oleh Sistem Keamanan Server (403 Forbidden)",
          message: "Permintaan Anda mengandung karakter atau pola yang dilarang oleh kebijakan keamanan sekolah.",
          incidentId: `INC-${Date.now()}`,
        }),
        {
          status: 403,
          headers: blockedHeaders,
        },
      );
    }

    // =========================================================================
    // 2. LAYER ANTI-DDOS & RATE LIMITER (PER CLIENT IP)
    // =========================================================================
    // Terapkan batas lebih ketat untuk route sensitif
    const isSensitiveRoute =
      url.pathname.startsWith("/api") ||
      url.pathname.startsWith("/asisten") ||
      url.pathname.startsWith("/prediksi") ||
      url.pathname.startsWith("/riasec/tes") ||
      url.pathname.startsWith("/student-care") ||
      url.pathname.startsWith("/parent-align");

    const rateLimit = checkRateLimit(clientIp, {
      limit: isSensitiveRoute ? 60 : 180, // 60 req/min untuk fitur sensitif, 180 untuk aset umum
      windowMs: 60 * 1000,
    });

    if (!rateLimit.allowed) {
      logSecurityEvent({
        ip: clientIp,
        tipe: "RATE_LIMIT",
        keparahan: "MEDIUM",
        path: url.pathname,
        detail: `Batas kecepatan terlampaui (${rateLimit.remaining} tersisa). Reset dalam ${rateLimit.resetAfterSeconds}s`,
        userAgent: request.headers.get("user-agent") || undefined,
      });

      const rateLimitHeaders = new Headers({
        "content-type": "application/json; charset=utf-8",
        "retry-after": String(rateLimit.resetAfterSeconds),
      });
      applySecurityHeaders(rateLimitHeaders);

      return new Response(
        JSON.stringify({
          error: "Batas Permintaan Terlampaui (429 Too Many Requests)",
          message: `Terlalu banyak permintaan dalam waktu singkat. Silakan tunggu ${rateLimit.resetAfterSeconds} detik.`,
          retryAfter: rateLimit.resetAfterSeconds,
        }),
        {
          status: 429,
          headers: rateLimitHeaders,
        },
      );
    }

    // =========================================================================
    // 2.5 HEALTH & DATABASE ENGINE STATUS (FIREBASE CLOUD FIRESTORE)
    // =========================================================================
    if (url.pathname === "/api/health" || url.pathname === "/api/sync") {
      const headers = new Headers({
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store, no-cache, must-revalidate",
      });
      applySecurityHeaders(headers);
      return new Response(
        JSON.stringify({
          ok: true,
          database: "firebase-firestore",
          realtime: true,
          message: "Database utama menggunakan Firebase Cloud Firestore (Real-Time Multi-Device).",
          serverTime: new Date().toISOString(),
        }),
        { status: 200, headers },
      );
    }

    // =========================================================================
    // 3. LAYER EKSEKUSI APLIKASI & PEMBUNGKUSAN RESPON DENGAN SECURITY HEADERS
    // =========================================================================
    try {
      const handler = await getServerEntry();
      const rawResponse = await handler.fetch(request, env, ctx);
      const response = await normalizeCatastrophicSsrResponse(rawResponse);

      // Suntikkan OWASP Security Headers (CSP, HSTS, X-Frame-Options, No-Sniff, dll)
      const secureHeaders = new Headers(response.headers);
      applySecurityHeaders(secureHeaders);

      // Optimasi Performa: Cache-Control Header untuk Static Assets & Prebuilt Bundles
      const pathname = url.pathname;
      if (
        pathname.startsWith("/assets/") ||
        /\.(js|css|woff2|woff|ttf|png|jpg|jpeg|svg|webp|ico)$/i.test(pathname)
      ) {
        secureHeaders.set("Cache-Control", "public, max-age=31536000, immutable");
      } else if (!secureHeaders.has("Cache-Control")) {
        secureHeaders.set("Cache-Control", "public, max-age=0, must-revalidate");
      }

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: secureHeaders,
      });
    } catch (error) {
      console.error("[SERVER BACKEND ERROR]", error);
      const errorHeaders = new Headers({
        "content-type": "text/html; charset=utf-8",
      });
      applySecurityHeaders(errorHeaders);

      return new Response(renderErrorPage(), {
        status: 500,
        headers: errorHeaders,
      });
    }
  },
};
