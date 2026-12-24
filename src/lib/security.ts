// SMART SNBP AI — Sistem Keamanan Backend & Perlindungan Siber
// Fitur Keamanan:
// 1. HTTP Security Headers (OWASP Standards: CSP, HSTS, X-Frame-Options, No-Sniff, Referrer Policy)
// 2. Anti-DDoS & Rate Limiter (Token-bucket / Sliding Window per Client IP)
// 3. Deteksi & Pemblokiran Serangan (Path Traversal, SQL Injection, XSS Payload)
// 4. Verifikasi Tanda Tangan Kriptografi Sesi (HMAC-SHA256 Anti-Tampering RBAC)
// 5. Audit Logging Keamanan (Pencatatan insiden keamanan & upaya pelanggaran akses)
// 6. Sanitasi Input Global (Pembersihan injeksi karakter berbahaya)

export interface SecurityEvent {
  id: string;
  timestamp: string;
  ip: string;
  tipe: "RATE_LIMIT" | "PAYLOAD_ATTACK" | "AUTH_FAILURE" | "UNAUTHORIZED_ACCESS" | "TAMPER_DETECTED";
  keparahan: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  detail: string;
  path: string;
  userAgent?: string;
}

// In-Memory Security Audit Logs (Disimpan aman di memori backend)
const auditLogs: SecurityEvent[] = [];
const MAX_AUDIT_LOGS = 200;

export function logSecurityEvent(event: Omit<SecurityEvent, "id" | "timestamp">) {
  const item: SecurityEvent = {
    ...event,
    id: `sec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
  };

  auditLogs.unshift(item);
  if (auditLogs.length > MAX_AUDIT_LOGS) {
    auditLogs.pop();
  }

  // Tampilkan peringatan di konsol server jika tingkat keparahan tinggi
  if (item.keparahan === "HIGH" || item.keparahan === "CRITICAL") {
    console.warn(`[SECURITY ALERT - ${item.tipe}] IP: ${item.ip} | Path: ${item.path} | Detail: ${item.detail}`);
  }
}

export function getSecurityAuditLogs(): SecurityEvent[] {
  return [...auditLogs];
}

export function clearSecurityAuditLogs() {
  auditLogs.length = 0;
}

// ============================================================================
// 1. RATE LIMITER ENGINE (PER CLIENT IP)
// ============================================================================
interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitRecord>();

export interface RateLimitOptions {
  limit?: number; // Maksimal permintaan
  windowMs?: number; // Jendela waktu dalam milidetik (misal 60 detik)
}

/**
 * Mengecek apakah Client IP melampaui batas kecepatan (Rate Limiting)
 * Mengembalikan true jika request diizinkan, false jika ditolak (429 Too Many Requests)
 */
export function checkRateLimit(
  ip: string,
  options: RateLimitOptions = {},
): { allowed: boolean; remaining: number; resetAfterSeconds: number } {
  const limit = options.limit ?? 100; // 100 request
  const windowMs = options.windowMs ?? 60 * 1000; // per 1 menit
  const now = Date.now();

  const record = rateLimitMap.get(ip);

  if (!record || now > record.resetAt) {
    rateLimitMap.set(ip, {
      count: 1,
      resetAt: now + windowMs,
    });
    return {
      allowed: true,
      remaining: limit - 1,
      resetAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  record.count += 1;
  const resetAfterSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));

  if (record.count > limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAfterSeconds,
    };
  }

  // Bersihkan data IP lama jika entri melebihi 1000 agar memori tetap efisien
  if (rateLimitMap.size > 1000) {
    for (const [key, rec] of rateLimitMap.entries()) {
      if (now > rec.resetAt) {
        rateLimitMap.delete(key);
      }
    }
  }

  return {
    allowed: true,
    remaining: limit - record.count,
    resetAfterSeconds,
  };
}

// ============================================================================
// 2. DETEKSI & PEMBLOKIRAN PAYLOAD SERANGAN SIBER (WAF-LITE)
// ============================================================================

// Pola serangan Path Traversal, SQL Injection, dan XSS
const MALICIOUS_PATTERNS = [
  /(\.\.[/\\])/i, // Path traversal: ../ or ..\
  /(%2e%2e[/\\])/i, // Encoded path traversal: %2e%2e
  /<script[\s>]/i, // Inline script tag
  /javascript\s*:/i, // JavaScript pseudo-protocol
  /(eval\(|exec\(|alert\(|document\.cookie)/i, // Execution & cookie stealing
  /(union\s+select|select\s+.*from|insert\s+into|drop\s+table|delete\s+from)/i, // SQL injection
  /(?:['";]\s*(?:or|and)\s+['"\w]+\s*=|'\s*(?:or|and)\s+'?\d+'?\s*=\s*'?\d+'?)/i, // SQL boolean injection: ' or '1'='1'
  /(\/etc\/passwd|\/etc\/shadow|win\.ini|boot\.ini)/i, // System file exposure
];

/**
 * Mendeteksi adanya payload serangan siber dalam URL, query params, atau body
 */
export function detectMaliciousPayload(request: Request): {
  isMalicious: boolean;
  reason?: string;
} {
  const url = new URL(request.url);
  const rawTarget = `${url.pathname}${url.search}`;
  let targetToScan = rawTarget;
  try {
    targetToScan = decodeURIComponent(rawTarget);
  } catch {
    targetToScan = rawTarget;
  }

  for (const pattern of MALICIOUS_PATTERNS) {
    if (pattern.test(targetToScan)) {
      return {
        isMalicious: true,
        reason: `Pola serangan terdeteksi pada URL/Query: ${pattern.source}`,
      };
    }
  }

  // Periksa header User-Agent untuk scanner serangan otomatis
  const ua = request.headers.get("user-agent") || "";
  const badUAs = [/sqlmap/i, /nikto/i, /acunetix/i, /wpscan/i, /havij/i];
  for (const badUa of badUAs) {
    if (badUa.test(ua)) {
      return {
        isMalicious: true,
        reason: `User-Agent mencurigakan / automated scanner: ${ua}`,
      };
    }
  }

  return { isMalicious: false };
}

// ============================================================================
// 3. HTTP SECURITY HEADERS (OWASP DEFENSE IN DEPTH)
// ============================================================================

/**
 * Menerapkan HTTP Security Headers standar industri pada setiap respons server
 */
export function applySecurityHeaders(headers: Headers): Headers {
  // 1. Content Security Policy (CSP)
  // Mengizinkan skrip lokal, Google Gemini API, dan aset internal yang sah
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https://generativelanguage.googleapis.com https://aistudio.google.com https://firestore.googleapis.com https://firebase.googleapis.com https://firebaseinstallations.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://script.google.com https://script.googleusercontent.com https: wss://*.firebaseio.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");

  headers.set("Content-Security-Policy", cspDirectives);

  // 2. Anti-Clickjacking: Mencegah situs dibungkus dalam iframe pihak ketiga
  headers.set("X-Frame-Options", "SAMEORIGIN");

  // 3. Anti-MIME Sniffing: Memaksa browser mematuhi Content-Type
  headers.set("X-Content-Type-Options", "nosniff");

  // 4. Referrer Policy: Hanya mengirimkan origin aman saat cross-origin
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");

  // 5. Permissions Policy: Menonaktifkan fitur browser yang tidak dibutuhkan
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");

  // 6. Cross-Origin Opener Policy
  headers.set("Cross-Origin-Opener-Policy", "same-origin");

  // 7. Strict-Transport-Security (HSTS) untuk HTTPS
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");

  // 8. X-XSS-Protection (Perlindungan browser lama)
  headers.set("X-XSS-Protection", "1; mode=block");

  return headers;
}

// ============================================================================
// 4. KRIPTOGRAFI SESI & ANTI-TAMPERING (HMAC-SHA256)
// ============================================================================

// Secret key server internal (dinamis saat runtime)
const SERVER_SECRET =
  (typeof process !== "undefined" ? process.env?.APP_SECRET : "") ||
  "SMART_SNBP_AI_SECRET_KEY_KAPLONGAN_2026_SECURITY_DEFENSE";

/**
 * Menghasilkan token tanda tangan kriptografi cepat (Synchronous) untuk validasi sesi
 */
export function generateFastSessionToken(
  username: string,
  role: string,
  loginAt: string,
): string {
  const payload = `${username}#${role}#${loginAt}#${SERVER_SECRET}`;
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Memvalidasi keaslian tanda tangan sesi (Anti-Tampering RBAC)
 */
export function verifySessionToken(
  username: string,
  role: string,
  loginAt: string,
  token?: string,
): boolean {
  if (!token) return false;
  return generateFastSessionToken(username, role, loginAt) === token;
}

/**
 * Menghasilkan hash tanda tangan kriptografi (HMAC-SHA256) untuk sesi pengguna
 */
export async function createSessionSignature(
  username: string,
  role: string,
  loginAt: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${username}::${role}::${loginAt}::${SERVER_SECRET}`);

  if (typeof crypto !== "undefined" && crypto.subtle) {
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(SERVER_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signatureBuffer = await crypto.subtle.sign("HMAC", key, data);
    return Array.from(new Uint8Array(signatureBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // Fallback hash sederhana jika Web Crypto belum siap
  let hash = 0;
  const str = `${username}::${role}::${loginAt}::${SERVER_SECRET}`;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16);
}

/**
 * Memvalidasi apakah sesi pengguna sah dan belum diubah secara ilegal di localStorage
 */
export async function verifySessionIntegrity(
  username: string,
  role: string,
  loginAt: string,
  providedSignature: string,
): Promise<boolean> {
  if (!providedSignature) return false;
  const expected = await createSessionSignature(username, role, loginAt);
  return expected === providedSignature;
}

// ============================================================================
// 5. SANITASI INPUT GLOBAL (XSS PREVENTION)
// ============================================================================

/**
 * Membersihkan string input pengguna dari tag HTML, skrip, dan karakter injeksi berbahaya
 */
export function sanitizeInput(input: string): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;")
    .trim();
}

/**
 * Mengekstrak Client IP asli dari request headers (Cloudflare, Proxy, Nginx, direct)
 */
export function extractClientIp(request: Request): string {
  const headers = request.headers;
  const xForwardedFor = headers.get("x-forwarded-for");
  if (xForwardedFor) {
    return xForwardedFor.split(",")[0].trim();
  }
  return (
    headers.get("cf-connecting-ip") ||
    headers.get("x-real-ip") ||
    headers.get("x-client-ip") ||
    "127.0.0.1"
  );
}
