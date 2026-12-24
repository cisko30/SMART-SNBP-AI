// Server-side Cloudflare Edge Portal Prober (SSR/Worker safe).
// Hanya mengakses domain resmi terkurasi di OFFICIAL_PTN_PROFILES & BEASISWA_RESMI (anti-SSRF).
// Menggunakan bounded stream reader & AbortController sesuai Cloudflare Workers Best Practices.
import { BEASISWA_RESMI } from "@/data/beasiswa-resmi";
import { OFFICIAL_PTN_PROFILES } from "@/data/ptn-official-finance";
import { PTN_LIST } from "@/lib/data";
import type { LivePortalProbeResult } from "@/types/v3";

const MAX_HTML_BYTES = 131_072; // 128 KB batas pembacaan aman agar hemat memori Worker
const FETCH_TIMEOUT_MS = 5_500;
const MAX_TARGETS_PER_CALL = 8;
const CONCURRENCY = 4;

const DEFAULT_PRIORITY_PTN_IDS = [
  "polindra",
  "itb",
  "unpad",
  "ui",
  "ugm",
  "ipb",
  "upi",
  "undip",
  "uns",
  "its",
  "ub",
  "unair",
  "unsika",
  "unsil",
  "unsoed",
  "polban",
];

interface ProbeSpec {
  id: string;
  kind: "ukt" | "beasiswa";
  nama: string;
  portalUrl: string;
}

function buildCuratedRegistry(): Map<string, ProbeSpec> {
  const map = new Map<string, ProbeSpec>();
  const ptnNameById = new Map(PTN_LIST.map((p) => [p.id, `${p.singkatan} — ${p.nama}`]));

  for (const [ptnId, prof] of Object.entries(OFFICIAL_PTN_PROFILES)) {
    if (!prof.officialFeeUrl?.startsWith("https://")) continue;
    map.set(`ukt:${ptnId}`, {
      id: ptnId,
      kind: "ukt",
      nama: ptnNameById.get(ptnId) ?? ptnId.toUpperCase(),
      portalUrl: prof.officialFeeUrl,
    });
  }

  for (const b of BEASISWA_RESMI) {
    if (!b.portalResmiUrl.startsWith("https://")) continue;
    map.set(`beasiswa:${b.id}`, {
      id: b.id,
      kind: "beasiswa",
      nama: b.nama,
      portalUrl: b.portalResmiUrl,
    });
  }
  return map;
}

/** Membaca stream HTTP secara terbatas agar tidak memicu OOM di Cloudflare Worker. */
async function readLimitedText(res: Response, maxBytes = MAX_HTML_BYTES): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder("utf-8", { fatal: false });
  const chunks: string[] = [];
  let total = 0;

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const slice = total + value.byteLength > maxBytes ? value.subarray(0, maxBytes - total) : value;
      chunks.push(decoder.decode(slice, { stream: true }));
      total += slice.byteLength;
      if (total >= maxBytes) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
    chunks.push(decoder.decode());
  } finally {
    reader.releaseLock();
  }
  return chunks.join("");
}

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ");
}

function stripTagsClean(html: string): string {
  return decodeBasicEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function simpleSignature(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i += 1) {
    h = ((h << 5) + h) ^ input.charCodeAt(i);
  }
  return (h >>> 0).toString(36);
}

/** Mengekstrak metadata resmi (judul, tahun aktif, sinyal pendaftaran/UKT) dari HTML portal. */
export function extractOfficialHtmlTelemetry(
  spec: ProbeSpec,
  html: string,
  httpStatus: number,
  finalUrl: string,
  lastModified?: string,
): LivePortalProbeResult {
  const checkedAt = new Date().toISOString();
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaDescMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);

  const pageTitle = titleMatch ? stripTagsClean(titleMatch[1]).slice(0, 140) : undefined;
  const metaDesc = metaDescMatch ? decodeBasicEntities(metaDescMatch[1]).slice(0, 220) : "";
  const bodyText = stripTagsClean(html).slice(0, 24_000);
  const fullInspect = `${pageTitle ?? ""} ${metaDesc} ${bodyText}`;

  const yearMatches = fullInspect.match(/\b20(?:2[5-9]|30)(?:\/20(?:2[6-9]|30))?\b/g) ?? [];
  const detectedYears = [...new Set(yearMatches)].slice(0, 5);

  const lower = fullInspect.toLowerCase();
  let statusHint: LivePortalProbeResult["statusHint"] = "aktif";
  if (/(pendaftaran\s+(telah\s+)?dibuka|resmi\s+dibuka|dibuka\s+mulai|open\s+registration)/i.test(lower)) {
    statusHint = "dibuka";
  } else if (/(segera\s+dibuka|akan\s+dibuka|coming\s+soon)/i.test(lower)) {
    statusHint = "segera";
  } else if (/(pendaftaran\s+(sudah|telah)?\s*ditutup|closed|berakhir)/i.test(lower)) {
    statusHint = "tutup";
  }

  const hintMatches =
    fullInspect.match(
      /(?:SK\s+Rektor[^.;\n]{0,55}|UKT[^.;\n]{0,65}|IPI[^.;\n]{0,65}|Rp\.?\s?\d[\d.,]{2,18}(?:\s*(?:jt|juta|rb|ribu))?)/gi,
    ) ?? [];
  const detectedHints = [...new Set(hintMatches.map((x) => x.replace(/\s+/g, " ").trim()))].slice(0, 3);

  const signature = simpleSignature(`${pageTitle ?? ""}|${detectedYears.join(",")}|${statusHint}|${detectedHints.join("|")}`);

  return {
    id: spec.id,
    kind: spec.kind,
    nama: spec.nama,
    portalUrl: spec.portalUrl,
    reachable: httpStatus >= 200 && httpStatus < 400,
    httpStatus,
    finalUrl,
    pageTitle,
    lastModified,
    detectedYears,
    statusHint,
    detectedHints,
    signature,
    checkedAt,
  };
}

async function probeSinglePortal(spec: ProbeSpec): Promise<LivePortalProbeResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(spec.portalUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent": "SMART-SNBP-AI-PortalVerifier/3.3 (+https://smart-snbp-kaplongan.pages.dev)",
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
      },
    });
    const lastModified = res.headers.get("last-modified") || undefined;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    const html = ct.includes("html") || ct.includes("text") || !ct ? await readLimitedText(res) : "";
    if (!html && res.body) {
      await res.body.cancel().catch(() => {});
    }
    return extractOfficialHtmlTelemetry(spec, html, res.status, res.url || spec.portalUrl, lastModified);
  } catch (err) {
    return {
      id: spec.id,
      kind: spec.kind,
      nama: spec.nama,
      portalUrl: spec.portalUrl,
      reachable: false,
      httpStatus: 0,
      finalUrl: spec.portalUrl,
      detectedYears: [],
      statusHint: "tidak_terjangkau",
      detectedHints: [],
      signature: "unreachable",
      checkedAt: new Date().toISOString(),
      errorNote: err instanceof Error && err.name === "AbortError" ? "Timeout >5,5 dtk" : "Portal membatasi akses otomatis",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runLivePortalCheck(input: {
  kind?: "ukt" | "beasiswa" | "all";
  targetIds?: string[];
  batchSize?: number;
}): Promise<{ ok: true; checkedAt: string; results: LivePortalProbeResult[] }> {
  const registry = buildCuratedRegistry();
  const kind = input.kind ?? "all";
  const limit = Math.max(1, Math.min(MAX_TARGETS_PER_CALL, Number(input.batchSize) || MAX_TARGETS_PER_CALL));

  const specs: ProbeSpec[] = [];
  if (Array.isArray(input.targetIds) && input.targetIds.length > 0) {
    for (const rawId of input.targetIds) {
      const id = String(rawId).trim();
      if (kind !== "beasiswa") {
        const ukt = registry.get(`ukt:${id}`);
        if (ukt) specs.push(ukt);
      }
      if (kind !== "ukt") {
        const bea = registry.get(`beasiswa:${id}`);
        if (bea) specs.push(bea);
      }
    }
  } else {
    if (kind === "ukt" || kind === "all") {
      for (const ptnId of DEFAULT_PRIORITY_PTN_IDS) {
        const ukt = registry.get(`ukt:${ptnId}`);
        if (ukt) specs.push(ukt);
      }
      for (const [k, v] of registry.entries()) {
        if (k.startsWith("ukt:") && !specs.some((s) => s.kind === "ukt" && s.id === v.id)) specs.push(v);
      }
    }
    if (kind === "beasiswa" || kind === "all") {
      for (const [k, v] of registry.entries()) {
        if (k.startsWith("beasiswa:")) specs.push(v);
      }
    }
  }

  const queue = specs.slice(0, limit);
  const results: LivePortalProbeResult[] = [];
  for (let i = 0; i < queue.length; i += CONCURRENCY) {
    const batch = queue.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(batch.map((spec) => probeSinglePortal(spec)));
    results.push(...settled);
  }

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    results,
  };
}
