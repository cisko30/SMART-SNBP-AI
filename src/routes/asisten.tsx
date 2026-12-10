import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  CheckCircle2,
  Key,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getRekap, prediksi, rekomendasiAlternatif } from "@/lib/analysis";
import { PRODI_LIST, PTN_LIST, ptnById, SEMESTER_TERAKHIR } from "@/lib/data";
import { tanyaGeminiAsistenBK } from "@/lib/gemini";
import { useDataV2 } from "@/lib/use-data-v2";
import type { BarisPemantauan } from "@/lib/pemantauan-filter";

export const Route = createFileRoute("/asisten")({
  head: () => ({
    meta: [
      { title: "AI Assistant Guru BK — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Tanya data siswa dengan bahasa sehari-hari: ranking, siswa eligible, nilai turun, hingga peluang prodi tertentu.",
      },
      { property: "og:title", content: "AI Assistant Guru BK — SMART SNBP AI" },
      {
        property: "og:description",
        content: "Asisten AI untuk menelusuri data nilai murni, eligible, ranking, dan peluang PTN.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Asisten,
});

const CONTOH = [
  "Tampilkan seluruh siswa IPA dengan peluang di atas 80%",
  "Tampilkan siswa IPS yang nilai Matematikanya turun",
  "Tampilkan ranking semester 4",
  "Tampilkan peluang Kedokteran UGM",
  "Tampilkan siswa yang cocok masuk Teknik Informatika",
  "Cek profil Dava Nuril Fadillah",
  "Tampilkan siswa Early Warning berisiko",
];

interface Pesan {
  role: "user" | "ai";
  teks: string;
  rows?: { nama: string; detail: string; nilai: string }[];
  model?: string;
  waktu?: string;
}

function jawab(q: string, barisMap?: Map<string, BarisPemantauan>): Pesan {
  const t = q.toLowerCase();
  const rekap = getRekap();
  const jur = t.includes("ips") ? "IPS" : t.includes("ipa") ? "IPA" : null;
  const scoped = jur ? rekap.filter((r) => r.siswa.jurusan === jur) : rekap;

  // Pencarian nama siswa spesifik
  const kataKunci = t.replace(/^(cek|analisis|profil|bagaimana|lihat|tampilkan|data|nilai|peluang)\s+/gi, "").trim();
  const matchSiswa = rekap.find((r) => {
    const n = r.siswa.nama.toLowerCase();
    return n === kataKunci || (kataKunci.length >= 4 && n.includes(kataKunci));
  });
  if (matchSiswa) {
    const s = matchSiswa.siswa;
    const b = barisMap?.get(s.id);
    const v3Notes = [
      b?.kodeRiasec ? `RIASEC: ${b.kodeRiasec}` : null,
      b?.gayaBelajar ? `Gaya Belajar: ${b.gayaBelajar}` : null,
      b?.pilihan1Label ? `Target P1: ${b.pilihan1Label} (${b.pilihan1Peluang ?? "-"}%)` : null,
      b?.rataTO != null ? `TO Terakhir: ${b.rataTO}` : null,
      b?.expectationGap ? `Keselarasan Ortu: ${b.expectationGap}` : null,
      b?.jalurUtamaV3 ? `Jalur v3: ${b.jalurUtamaV3}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const topRek = rekomendasiAlternatif(matchSiswa, PRODI_LIST[0], 4, b?.kodeRiasec ?? undefined);
    return {
      role: "ai",
      teks: `Profil & Analisis AI untuk ${s.nama} (${s.kelas} · ${s.jurusan} · Wali: ${s.waliKelas}): Ranking Sekolah #${matchSiswa.rankSekolah} (${matchSiswa.eligible}), Skor: ${matchSiswa.skor}, Tren Nilai: ${matchSiswa.trendLabel} (${matchSiswa.trend > 0 ? "+" : ""}${matchSiswa.trend}), Mapel Terkuat: ${matchSiswa.terkuat.mapel} (${matchSiswa.terkuat.nilai}), Terlemah: ${matchSiswa.terlemah.mapel} (${matchSiswa.terlemah.nilai}).${v3Notes ? ` [${v3Notes}]` : ""} Rekomendasi PTN & Prodi strategis:`,
      rows: topRek.map(({ prodi: p, ptn, hasil: h, tag }) => ({
        nama: `${p.nama} — ${ptn.singkatan}`,
        detail: `${ptn.provinsi} · ${tag} · Keketatan ${(p.peminat / p.diterima).toFixed(1)}:1`,
        nilai: `${h.peluang}% (${h.kategori})`,
      })),
    };
  }

  // Early warning siswa berisiko
  if (t.includes("risiko") || t.includes("early warning") || t.includes("peringatan")) {
    const berisiko = scoped.filter((r) => r.risiko).slice(0, 10);
    return {
      role: "ai",
      teks: `Ditemukan ${berisiko.length} siswa dengan status Early Warning (penurunan nilai > 2 poin atau skor di bawah ambang batas aman):`,
      rows: berisiko.map((r) => ({
        nama: r.siswa.nama,
        detail: `${r.siswa.kelas} · Tren ${r.trend} · Terlemah: ${r.terlemah.mapel}`,
        nilai: `Skor ${r.skor.toFixed(1)}`,
      })),
    };
  }

  // Kampus PTN Favorit
  if (t.includes("ptn") && (t.includes("favorit") || t.includes("terbaik") || t.includes("kampus"))) {
    return {
      role: "ai",
      teks: "Daftar 6 Perguruan Tinggi Negeri terfavorit dengan sebaran kuota dan program studi unggulan:",
      rows: PTN_LIST.slice(0, 6).map((p) => ({
        nama: `${p.nama} (${p.singkatan})`,
        detail: `${p.provinsi} · Akreditasi ${p.akreditasi} · Jenis: ${p.jenis}`,
        nilai: `${PRODI_LIST.filter((pr) => pr.ptnId === p.id).length} Prodi`,
      })),
    };
  }

  const prodiCocok = PRODI_LIST.find((p) => t.includes(p.nama.toLowerCase()));
  if (prodiCocok) {
    const ptn = [...new Set(PRODI_LIST.filter((p) => p.nama === prodiCocok.nama).map((p) => p.ptnId))].find(
      (id) => t.includes((ptnById(id)?.singkatan ?? "").toLowerCase()),
    );
    const target =
      PRODI_LIST.find((p) => p.nama === prodiCocok.nama && (!ptn || p.ptnId === ptn)) ?? prodiCocok;
    const hasil = scoped
      .map((r) => ({ r, h: prediksi(r, target) }))
      .sort((a, b) => b.h.peluang - a.h.peluang)
      .slice(0, 10);
    return {
      role: "ai",
      teks: `Estimasi peluang ${target.nama} — ${ptnById(target.ptnId)?.nama} (keketatan ${(target.peminat / target.diterima).toFixed(1)}:1). 10 siswa dengan peluang tertinggi:`,
      rows: hasil.map(({ r, h }) => ({
        nama: r.siswa.nama,
        detail: `${r.siswa.kelas} · rank #${r.rankSekolah} · ${r.eligible}`,
        nilai: `${h.peluang}% (${h.kategori})`,
      })),
    };
  }

  const mapelTurun = /turun/.test(t);
  if (mapelTurun) {
    const mapel = Object.keys(rekap[0].siswa.nilai[1]).find((m) => t.includes(m.toLowerCase()));
    const rows = scoped
      .map((r) => ({
        r,
        delta: mapel
          ? Math.round(((r.siswa.nilai[SEMESTER_TERAKHIR]?.[mapel] ?? 0) - (r.siswa.nilai[1]?.[mapel] ?? 0)) * 10) / 10
          : r.trend,
      }))
      .filter((x) => x.delta < 0)
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 12);
    return {
      role: "ai",
      teks: `Ditemukan ${rows.length} siswa ${jur ?? ""} dengan penurunan nilai ${mapel ?? "keseluruhan"} dari semester 1 ke semester 4:`,
      rows: rows.map(({ r, delta }) => ({
        nama: r.siswa.nama,
        detail: `${r.siswa.kelas} · terlemah ${r.terlemah.mapel}`,
        nilai: `${delta} poin`,
      })),
    };
  }

  if (t.includes("ranking") || t.includes("peringkat")) {
    const semMatch = t.match(/semester\s*([1-4])/);
    const sem = semMatch ? Number(semMatch[1]) : 4;
    const rows = [...scoped]
      .sort((a, b) => b.perSemester[sem - 1].nilai - a.perSemester[sem - 1].nilai)
      .slice(0, 15);
    return {
      role: "ai",
      teks: `Ranking berdasarkan nilai murni semester ${sem}${jur ? ` jurusan ${jur}` : ""}:`,
      rows: rows.map((r, i) => ({
        nama: `${i + 1}. ${r.siswa.nama}`,
        detail: `${r.siswa.kelas} · ${r.eligible}`,
        nilai: r.perSemester[sem - 1].nilai.toFixed(2),
      })),
    };
  }

  if (t.includes("eligible") || t.includes("peluang")) {
    const ambang = Number(t.match(/(\d{2})\s*%/)?.[1] ?? 0);
    const rows = scoped
      .map((r) => {
        const rumpun = r.siswa.jurusan === "IPA" ? "Saintek" : "Soshum";
        const best = PRODI_LIST.filter((p) => p.rumpun === rumpun)
          .map((p) => ({ p, h: prediksi(r, p) }))
          .sort((a, b) => b.h.peluang - a.h.peluang)[0];
        return { r, best };
      })
      .filter((x) => x.best.h.peluang >= ambang)
      .sort((a, b) => b.best.h.peluang - a.best.h.peluang)
      .slice(0, 15);
    return {
      role: "ai",
      teks: `Siswa ${jur ?? ""} dengan peluang terbaik${ambang ? ` di atas ${ambang}%` : ""}:`,
      rows: rows.map(({ r, best }) => ({
        nama: r.siswa.nama,
        detail: `${best.p.nama} — ${ptnById(best.p.ptnId)?.singkatan}`,
        nilai: `${best.h.peluang}%`,
      })),
    };
  }

  const eligible = scoped.filter((r) => r.eligible === "Eligible");
  return {
    role: "ai",
    teks: `Ringkasan data: ${scoped.length} siswa${jur ? ` ${jur}` : ""}, ${eligible.length} eligible, ${scoped.filter((r) => r.trendLabel === "Turun").length} tren menurun. Coba tanyakan ranking semester, peluang prodi tertentu, atau siswa dengan nilai turun.`,
    rows: eligible.slice(0, 8).map((r) => ({
      nama: r.siswa.nama,
      detail: `${r.siswa.kelas} · rank #${r.rankSekolah}`,
      nilai: r.skor.toFixed(2),
    })),
  };
}

function Asisten() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const { user, baris } = useDataV2();
  const [pesan, setPesan] = useState<Pesan[]>([
    {
      role: "ai",
      teks: "Halo Bu/Pak Guru BK. Saya asisten cerdas SMART SNBP AI yang terhubung langsung dengan database nilai murni SMA NU Kaplongan & regulasi resmi SNPMB. Tanyakan apa saja tentang profil siswa, ranking, kuota eligible, peluang prodi PTN, atau rekomendasi tindakan bimbingan konseling.",
      model: "Smart AI Engine (Konseling BK)",
      waktu: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    },
  ]);

  const kirim = async (teks: string) => {
    const q = teks.trim();
    if (!q || loading) return;

    const waktuSekarang = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const pesanBaruUser: Pesan = { role: "user", teks: q, waktu: waktuSekarang };

    const riwayatTerkini = [...pesan, pesanBaruUser];
    setPesan(riwayatTerkini);
    setInput("");
    setLoading(true);

    const barisMap = new Map(baris.map((b) => [b.siswaId, b]));
    try {
      const fallbackLocal = jawab(q, barisMap);

      const isBK = user?.peran === "admin_bk";
      const riasecSummary = baris
        .filter((b) => b.kodeRiasec || b.pilihan1Label || b.gayaBelajar)
        .slice(0, 12)
        .map((b) => {
          const parts = [
            b.kodeRiasec ? `RIASEC=${b.kodeRiasec}` : "",
            b.gayaBelajar ? `VAK=${b.gayaBelajar}` : "",
            b.pilihan1Label ? `Target=${b.pilihan1Label}` : "",
            b.expectationGap ? `OrtuGap=${b.expectationGap}` : "",
            isBK && b.careFlags?.length ? `Care=${b.careFlags.join("/")}` : "",
          ].filter(Boolean);
          return `${b.nama} (${parts.join(", ")})`;
        })
        .join("; ");

      const geminiText = await tanyaGeminiAsistenBK({
        pertanyaan: q,
        riwayat: riwayatTerkini,
        konteksTambahan: riasecSummary || undefined,
      });

      if (geminiText) {
        setPesan((prev) => [
          ...prev,
          {
            role: "ai",
            teks: geminiText,
            rows: fallbackLocal.rows,
            model: "Google Gemini 2.0 (Realtime Live AI)",
            waktu: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      } else {
        setPesan((prev) => [
          ...prev,
          {
            role: "ai",
            teks: fallbackLocal.teks,
            rows: fallbackLocal.rows,
            model: "Smart Database Query Engine",
            waktu: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      }
    } catch {
      const fallbackLocal = jawab(q, barisMap);
      setPesan((prev) => [
        ...prev,
        {
          role: "ai",
          teks: fallbackLocal.teks,
          rows: fallbackLocal.rows,
          model: "Smart Database Query Engine",
          waktu: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <PageHeader
        title="AI Assistant Bimbingan Konseling"
        description="Konsultasi cerdas bimbingan karier dan analisis seleksi PTN."
        badge="AI Konseling"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPesan([
                  {
                    role: "ai",
                    teks: "Halo Bu/Pak Guru BK. Sesi percakapan telah direset. Silakan tanyakan data siswa atau strategi pemilihan PTN.",
                    model: "Smart AI Engine (Konseling BK)",
                    waktu: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
                  },
                ]);
              }}
              className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium"
            >
              <RotateCcw className="size-3.5 mr-1 text-muted-foreground" />
              Reset Sesi
            </Button>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-4">
        <Panel className="lg:col-span-3">
          {/* Status Bar Model AI */}
          <div className="mb-3 flex items-center justify-between border-b border-border/60 pb-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-semibold text-foreground">
                Smart AI Konseling BK (Engine Terhubung & Siap)
              </span>
            </div>
          </div>

          <div className="flex max-h-[60vh] flex-col gap-4 overflow-auto pr-1">
            {pesan.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[80%] rounded-2xl bg-primary px-4 py-2.5 text-sm text-primary-foreground shadow-xs">
                    <p>{m.teks}</p>
                    {m.waktu && (
                      <span className="mt-1 block text-right text-[10px] text-primary-foreground/70">
                        {m.waktu}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex gap-3">
                  <span className="gradient-brand mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl shadow-xs">
                    <Sparkles className="size-4 text-primary-foreground" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="rounded-2xl border border-border bg-card p-3.5 text-sm text-foreground shadow-2xs">
                      <p className="whitespace-pre-line leading-relaxed">{m.teks}</p>
                      {m.rows?.length ? (
                        <ul className="mt-3 space-y-1.5 border-t border-border/60 pt-2.5">
                          {m.rows.map((r, j) => (
                            <li
                              key={j}
                              className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/40 px-3 py-2 text-sm"
                            >
                              <span className="min-w-0">
                                <span className="block truncate font-medium">{r.nama}</span>
                                <span className="block text-xs text-muted-foreground">{r.detail}</span>
                              </span>
                              <Pill tone="primary">{r.nilai}</Pill>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>

                    <div className="mt-1.5 flex items-center gap-2 px-1 text-[10.5px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        <Sparkles className="size-3" />
                        {m.model || "SMART AI"}
                      </span>
                      {m.waktu && <span>· {m.waktu}</span>}
                    </div>
                  </div>
                </div>
              ),
            )}

            {/* Indikator Loading / Mengetik */}
            {loading && (
              <div className="flex gap-3 animate-in fade-in">
                <span className="gradient-brand mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl animate-pulse">
                  <Sparkles className="size-4 text-primary-foreground" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                    <Loader2 className="size-3.5 animate-spin text-emerald-600" />
                    <span>Sedang memproses dan menganalisis dengan Gemini AI...</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              kirim(input);
            }}
          >
            <Input
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tanyakan data siswa, ranking, kuota, atau strategi prodi SNBP..."
              disabled={loading}
              className="text-sm"
            />
            <Button
              type="submit"
              disabled={loading || !input.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </form>
        </Panel>

        <Panel title="Contoh Pertanyaan Cepat">
          <ul className="space-y-2">
            {CONTOH.map((c) => (
              <li key={c}>
                <button
                  type="button"
                  onClick={() => kirim(c)}
                  disabled={loading}
                  className="w-full rounded-xl border border-border bg-muted/40 px-3 py-2 text-left text-xs text-foreground transition-all hover:border-emerald-500/50 hover:bg-emerald-500/5"
                >
                  {c}
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </AppShell>
  );
}
