// Statistik parametrik & nonparametrik untuk Riset RIASEC & SNBP (PRD v2.0 bagian 8.5 + perluasan).
// Murni TypeScript, tanpa dependensi, aman dijalankan di browser/edge.

export function rata(x: number[]) {
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : NaN;
}

export function simpanganBaku(x: number[]) {
  if (x.length < 2) return x.length === 1 ? 0 : NaN;
  const m = rata(x);
  const ss = x.reduce((s, v) => s + (v - m) ** 2, 0);
  return Math.sqrt(ss / (x.length - 1));
}

export function median(x: number[]) {
  if (!x.length) return NaN;
  const s = [...x].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function kuantil(sorted: number[], p: number): number {
  if (!sorted.length) return NaN;
  if (sorted.length === 1) return sorted[0];
  const idx = p * (sorted.length - 1);
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  const w = idx - lo;
  return sorted[lo] * (1 - w) + sorted[hi] * w;
}

export function kuartil(x: number[]) {
  if (!x.length) return { min: NaN, q1: NaN, median: NaN, q3: NaN, max: NaN, iqr: NaN };
  const s = [...x].sort((a, b) => a - b);
  const q1 = kuantil(s, 0.25), med = kuantil(s, 0.5), q3 = kuantil(s, 0.75);
  return { min: s[0], q1, median: med, q3, max: s[s.length - 1], iqr: q3 - q1 };
}

/** Peringkat dengan penanganan ties (rata-rata peringkat). */
export function peringkat(x: number[]): number[] {
  const idx = x.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(x.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

export function pearson(x: number[], y: number[]) {
  if (x.length !== y.length || x.length < 2) return NaN;
  const mx = rata(x), my = rata(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2;
  }
  return sxx === 0 || syy === 0 ? NaN : sxy / Math.sqrt(sxx * syy);
}

export function pearsonUji(x: number[], y: number[]) {
  const r = pearson(x, y), n = x.length;
  if (!Number.isFinite(r) || n < 4) return { r, p: NaN, n };
  const t = r * Math.sqrt((n - 2) / Math.max(1e-12, 1 - r * r));
  return { r, p: 2 * (1 - tCdf(Math.abs(t), n - 2)), n };
}

/** Regresi linear sederhana (OLS) beserta koefisien determinasi R² dan p-value slope. */
export function regresiLinear(x: number[], y: number[]) {
  const n = x.length;
  if (n !== y.length || n < 4) return { slope: NaN, intercept: NaN, r2: NaN, p: NaN, n };
  const mx = rata(x), my = rata(y);
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - mx) ** 2;
    sxy += (x[i] - mx) * (y[i] - my);
    syy += (y[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return { slope: NaN, intercept: NaN, r2: NaN, p: NaN, n };
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r = sxy / Math.sqrt(sxx * syy);
  const r2 = r * r;
  const t = r * Math.sqrt((n - 2) / Math.max(1e-12, 1 - r2));
  const p = 2 * (1 - tCdf(Math.abs(t), n - 2));
  return { slope, intercept, r2, p, n };
}

/** Reliabilitas konsistensi internal Cronbach's Alpha untuk matriks responden x butir. */
export function cronbachAlpha(matriks: number[][]): { alpha: number; nResponden: number; nButir: number } {
  const nResponden = matriks.length;
  const nButir = matriks[0]?.length ?? 0;
  if (nResponden < 3 || nButir < 2) return { alpha: NaN, nResponden, nButir };
  const varians = (arr: number[]) => {
    const m = rata(arr);
    return arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1);
  };
  let sumItemVar = 0;
  for (let j = 0; j < nButir; j++) {
    sumItemVar += varians(matriks.map((row) => row[j]));
  }
  const totals = matriks.map((row) => row.reduce((a, b) => a + b, 0));
  const totalVar = varians(totals);
  if (totalVar <= 0) return { alpha: NaN, nResponden, nButir };
  const alpha = (nButir / (nButir - 1)) * (1 - sumItemVar / totalVar);
  return { alpha, nResponden, nButir };
}

export function spearman(x: number[], y: number[]): number {
  if (x.length !== y.length || x.length < 3) return NaN;
  return pearson(peringkat(x), peringkat(y));
}

/** Uji signifikansi Spearman (aproksimasi t, df = n-2). */
export function spearmanUji(x: number[], y: number[]) {
  const rho = spearman(x, y), n = x.length;
  if (!Number.isFinite(rho) || n < 4) return { rho, p: NaN, n };
  const t = rho * Math.sqrt((n - 2) / Math.max(1e-12, 1 - rho * rho));
  return { rho, p: 2 * (1 - tCdf(Math.abs(t), n - 2)), n };
}

/** Koreksi False Discovery Rate Benjamini-Hochberg untuk uji korelasi berganda (q-value). */
export function benjaminiHochberg(pValues: number[]): number[] {
  const valid = pValues
    .map((p, i) => ({ p, i }))
    .filter((item) => Number.isFinite(item.p) && item.p >= 0 && item.p <= 1)
    .sort((a, b) => a.p - b.p);
  const out = pValues.map(() => NaN);
  const m = valid.length;
  if (m === 0) return out;
  const qTemp = new Array<number>(m);
  let prev = 1;
  for (let k = m - 1; k >= 0; k--) {
    const raw = (valid[k].p * m) / (k + 1);
    prev = Math.min(prev, raw, 1);
    qTemp[k] = prev;
  }
  for (let k = 0; k < m; k++) out[valid[k].i] = qTemp[k];
  return out;
}

// ---------- fungsi distribusi ----------
function erf(x: number) {
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export const normCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

function gammaLn(z: number): number {
  const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - gammaLn(1 - z);
  z -= 1; let a = 0.99999999999980993; const t = z + 7.5;
  for (let i = 0; i < 8; i++) a += g[i] / (z + i + 1);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}
/** Regularized lower incomplete gamma P(a, x). */
function gammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  if (x < a + 1) {
    let sum = 1 / a, term = sum;
    for (let n = 1; n < 500; n++) { term *= x / (a + n); sum += term; if (Math.abs(term) < Math.abs(sum) * 1e-14) break; }
    return sum * Math.exp(-x + a * Math.log(x) - gammaLn(a));
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-14) break;
  }
  return 1 - Math.exp(-x + a * Math.log(x) - gammaLn(a)) * h;
}
export const chiSqSf = (x: number, df: number) => 1 - gammaP(df / 2, x / 2);

/** Regularized incomplete beta untuk distribusi t. */
function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(gammaLn(a + b) - gammaLn(a) - gammaLn(b) + a * Math.log(x) + b * Math.log(1 - x));
  const cf = (x: number, a: number, b: number) => {
    let c = 1, d = 1 - ((a + b) * x) / (a + 1); if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d;
    for (let m = 1; m < 300; m++) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
      aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d;
      const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-12) break;
    }
    return h;
  };
  return x < (a + 1) / (a + b + 2) ? (bt * cf(x, a, b)) / a : 1 - (bt * cf(1 - x, b, a)) / b;
}
export function tCdf(t: number, df: number) {
  const x = df / (df + t * t);
  const p = 0.5 * betaInc(x, df / 2, 0.5);
  return t >= 0 ? 1 - p : p;
}

// ---------- uji ----------
export interface HasilUji { statistik: number; p: number; efek: number; namaEfek: string; n: number; catatan?: string }

/** Mann-Whitney U dua sisi, aproksimasi normal dengan koreksi ties & kontinuitas. Efek r = |z|/√N. */
export function mannWhitney(a: number[], b: number[]): HasilUji {
  const n1 = a.length, n2 = b.length, N = n1 + n2;
  if (n1 < 2 || n2 < 2) return { statistik: NaN, p: NaN, efek: NaN, namaEfek: "r", n: N, catatan: "Sampel terlalu kecil" };
  const r = peringkat([...a, ...b]);
  const R1 = r.slice(0, n1).reduce((s, v) => s + v, 0);
  const U1 = R1 - (n1 * (n1 + 1)) / 2, U = Math.min(U1, n1 * n2 - U1);
  const counts = new Map<number, number>(); for (const v of [...a, ...b]) counts.set(v, (counts.get(v) ?? 0) + 1);
  let tie = 0; for (const t of counts.values()) tie += t ** 3 - t;
  const sd = Math.sqrt((n1 * n2 / 12) * (N + 1 - tie / (N * (N - 1))));
  const z = sd === 0 ? 0 : (Math.abs(U1 - (n1 * n2) / 2) - 0.5) / sd;
  return { statistik: U, p: Math.min(1, 2 * (1 - normCdf(Math.max(0, z)))), efek: Math.max(0, z) / Math.sqrt(N), namaEfek: "r", n: N };
}

/** Kruskal-Wallis untuk ≥ 2 kelompok. Efek ε² = H/(N-1). */
export function kruskalWallis(kelompok: number[][]): HasilUji {
  const g = kelompok.filter((k) => k.length > 0);
  const all = g.flat(), N = all.length;
  if (g.length < 2 || N < 5) return { statistik: NaN, p: NaN, efek: NaN, namaEfek: "ε²", n: N, catatan: "Sampel terlalu kecil" };
  const r = peringkat(all); let off = 0, H = 0;
  for (const k of g) { const s = r.slice(off, off + k.length).reduce((a, b) => a + b, 0); H += (s * s) / k.length; off += k.length; }
  H = (12 / (N * (N + 1))) * H - 3 * (N + 1);
  const counts = new Map<number, number>(); for (const v of all) counts.set(v, (counts.get(v) ?? 0) + 1);
  let tie = 0; for (const t of counts.values()) tie += t ** 3 - t;
  const C = 1 - tie / (N ** 3 - N); if (C > 0) H /= C;
  return { statistik: H, p: chiSqSf(H, g.length - 1), efek: H / (N - 1), namaEfek: "ε²", n: N };
}

/** Chi-square tabel kontingensi (baris x kolom). Fisher exact otomatis untuk 2x2 dengan sel harapan < 5. */
export function chiSquare(tabel: number[][]): HasilUji & { harapanKecil: boolean; metode: "chi-square" | "fisher" } {
  const rows = tabel.filter((r) => r.some((v) => v > 0));
  const nc = rows[0]?.length ?? 0;
  const colKeep = Array.from({ length: nc }, (_, j) => rows.some((r) => r[j] > 0));
  const t = rows.map((r) => r.filter((_, j) => colKeep[j]));
  const R = t.length, K = t[0]?.length ?? 0;
  const N = t.flat().reduce((a, b) => a + b, 0);
  if (R < 2 || K < 2) return { statistik: NaN, p: NaN, efek: NaN, namaEfek: "Cramér's V", n: N, harapanKecil: true, metode: "chi-square", catatan: "Variasi data tidak cukup" };
  const rs = t.map((r) => r.reduce((a, b) => a + b, 0));
  const cs = t[0].map((_, j) => t.reduce((a, r) => a + r[j], 0));
  let x2 = 0, kecil = 0;
  for (let i = 0; i < R; i++) for (let j = 0; j < K; j++) {
    const e = (rs[i] * cs[j]) / N; if (e < 5) kecil++; x2 += (t[i][j] - e) ** 2 / e;
  }
  const v = Math.sqrt(x2 / (N * (Math.min(R, K) - 1)));
  const harapanKecil = kecil / (R * K) > 0.2;
  if (R === 2 && K === 2 && harapanKecil) {
    return { statistik: x2, p: fisher2x2(t[0][0], t[0][1], t[1][0], t[1][1]), efek: v, namaEfek: "Cramér's V", n: N, harapanKecil, metode: "fisher" };
  }
  return { statistik: x2, p: chiSqSf(x2, (R - 1) * (K - 1)), efek: v, namaEfek: "Cramér's V", n: N, harapanKecil, metode: "chi-square",
    catatan: harapanKecil ? "Lebih dari 20% sel memiliki frekuensi harapan < 5; tafsirkan dengan hati-hati" : undefined };
}

function lnFakt(n: number) { return gammaLn(n + 1); }
export function fisher2x2(a: number, b: number, c: number, d: number): number {
  const n = a + b + c + d, r1 = a + b, c1 = a + c;
  const pOf = (x: number) => Math.exp(lnFakt(r1) + lnFakt(n - r1) + lnFakt(c1) + lnFakt(n - c1)
    - lnFakt(n) - lnFakt(x) - lnFakt(r1 - x) - lnFakt(c1 - x) - lnFakt(n - r1 - c1 + x));
  const p0 = pOf(a); let p = 0;
  for (let x = Math.max(0, r1 + c1 - n); x <= Math.min(r1, c1); x++) { const px = pOf(x); if (px <= p0 * (1 + 1e-7)) p += px; }
  return Math.min(1, p);
}

/** Interpretasi dalam bahasa awam untuk laporan BK. */
export function tafsir(h: HasilUji): string {
  if (!Number.isFinite(h.p)) return h.catatan ?? "Tidak dapat dihitung.";
  const sig = h.p < 0.05 ? "Ada perbedaan/hubungan yang bermakna secara statistik" : "Belum terlihat perbedaan/hubungan yang bermakna";
  const e = h.efek;
  const besar = h.namaEfek === "Cramér's V" || h.namaEfek === "r"
    ? e >= 0.5 ? "besar" : e >= 0.3 ? "sedang" : e >= 0.1 ? "kecil" : "sangat kecil"
    : e >= 0.26 ? "besar" : e >= 0.08 ? "sedang" : e >= 0.01 ? "kecil" : "sangat kecil";
  return `${sig} (p = ${h.p.toFixed(3)}), ukuran efek ${besar} (${h.namaEfek} = ${e.toFixed(2)}).`;
}

export const MIN_SEL_TAMPIL = 5;
/** Menyembunyikan angka sel < 5 siswa pada laporan agregat (PRD 8.5 & 13.8). */
export function sensor(n: number): string { return n > 0 && n < MIN_SEL_TAMPIL ? "<5" : String(n); }
