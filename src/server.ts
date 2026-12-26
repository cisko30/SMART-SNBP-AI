import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { runLivePortalCheck } from "./lib/live-probe-server";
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
    // 2. LAYER ANTI-DDOS & RATE LIMITER (RAMAH WI-FI / NAT SEKOLAH BERSAMA)
    // =========================================================================
    // Bebaskan aset statis agar pemuatan bersamaan oleh puluhan siswa & guru tetap instan,
    // dan pisahkan endpoint proxy eksternal (/api/live-updates/check) dari navigasi halaman.
    const isStaticAsset =
      url.pathname.startsWith("/assets/") ||
      url.pathname.startsWith("/logo") ||
      url.pathname.startsWith("/favicon") ||
      /\.(?:js|css|woff2?|ttf|png|jpe?g|svg|webp|ico|map)$/i.test(url.pathname);

    const isHeavyProxyRoute = url.pathname.startsWith("/api/live-updates");
    const isInteractiveRoute =
      url.pathname.startsWith("/api") ||
      url.pathname.startsWith("/asisten") ||
      url.pathname.startsWith("/prediksi") ||
      url.pathname.startsWith("/riasec/tes") ||
      url.pathname.startsWith("/student-care") ||
      url.pathname.startsWith("/parent-align");

    const rateLimit = isStaticAsset
      ? { allowed: true, remaining: 9999, resetAfterSeconds: 60 }
      : checkRateLimit(
          `${clientIp}:${isHeavyProxyRoute ? "proxy" : isInteractiveRoute ? "interactive" : "general"}`,
          {
            limit: isHeavyProxyRoute ? 45 : isInteractiveRoute ? 600 : 1200,
            windowMs: 60 * 1000,
          },
        );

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
    // 2.6 LIVE PORTAL PROBE (PEMBARUAN UKT KAMPUS & BEASISWA RESMI)
    // =========================================================================
    if (url.pathname === "/api/live-updates/check" && (request.method === "POST" || request.method === "GET")) {
      const apiHeaders = new Headers({
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store, no-cache, must-revalidate",
      });
      applySecurityHeaders(apiHeaders);

      try {
        let payload: { kind?: "ukt" | "beasiswa" | "all"; targetIds?: string[]; batchSize?: number } = {};
        if (request.method === "POST") {
          const text = await request.text();
          if (text && text.length <= 8_192) {
            payload = JSON.parse(text) as typeof payload;
          }
        } else {
          const k = url.searchParams.get("kind");
          const ids = url.searchParams.get("ids");
          payload = {
            kind: k === "ukt" || k === "beasiswa" ? k : "all",
            targetIds: ids ? ids.split(",").filter(Boolean).slice(0, 12) : undefined,
          };
        }
        const out = await runLivePortalCheck(payload);
        return new Response(JSON.stringify(out), { status: 200, headers: apiHeaders });
      } catch (err) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : "Gagal memeriksa portal resmi",
          }),
          { status: 400, headers: apiHeaders },
        );
      }
    }

    // =========================================================================
    // 2.7 PROXY AI KONSELOR BK SERVER-SIDE (OPSIONAL VIA ENV GEMINI_API_KEY)
    // =========================================================================
    if (url.pathname === "/api/ai/konselor" && request.method === "POST") {
      const aiHeaders = new Headers({
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store, no-cache, must-revalidate",
      });
      applySecurityHeaders(aiHeaders);

      const serverKey = (
        (env as { GEMINI_API_KEY?: string } | undefined)?.GEMINI_API_KEY ||
        (typeof process !== "undefined" ? process.env?.GEMINI_API_KEY : undefined) ||
        ""
      ).trim();

      if (!serverKey) {
        return new Response(JSON.stringify({ ok: false, configured: false }), {
          status: 200,
          headers: aiHeaders,
        });
      }

      try {
        const rawBody = await request.text();
        if (!rawBody || rawBody.length > 24_576) {
          return new Response(JSON.stringify({ ok: false, error: "Payload terlalu besar" }), {
            status: 400,
            headers: aiHeaders,
          });
        }
        const parsed = JSON.parse(rawBody) as {
          contents?: unknown;
          temperature?: number;
          maxOutputTokens?: number;
        };
        if (!Array.isArray(parsed?.contents) || parsed.contents.length === 0) {
          return new Response(JSON.stringify({ ok: false, error: "Format prompt tidak valid" }), {
            status: 400,
            headers: aiHeaders,
          });
        }

        const models = ["gemini-2.0-flash", "gemini-2.5-flash", "gemini-1.5-flash-latest"];
        for (const modelName of models) {
          try {
            const upstream = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${serverKey}`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  contents: parsed.contents,
                  generationConfig: {
                    temperature: typeof parsed.temperature === "number" ? parsed.temperature : 0.55,
                    maxOutputTokens: typeof parsed.maxOutputTokens === "number" ? parsed.maxOutputTokens : 1200,
                  },
                }),
              },
            );
            if (!upstream.ok) continue;
            const json = (await upstream.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
            if (text) {
              return new Response(JSON.stringify({ ok: true, text, model: `Google ${modelName}` }), {
                status: 200,
                headers: aiHeaders,
              });
            }
          } catch {
            // lanjut coba model berikutnya
          }
        }
        return new Response(JSON.stringify({ ok: false, configured: true }), {
          status: 200,
          headers: aiHeaders,
        });
      } catch {
        return new Response(JSON.stringify({ ok: false, error: "Gagal memproses AI konselor" }), {
          status: 400,
          headers: aiHeaders,
        });
      }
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
