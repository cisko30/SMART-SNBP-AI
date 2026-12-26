import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarCheck2,
  CheckCircle2,
  Key,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { getRekap, getRekapVersion, subscribeRekap } from "@/lib/analysis";
import { getProfilSekolah, useProfilSekolah } from "@/lib/data";
import { getPilihanTargetSiswa, subscribeTargetPilihan } from "@/lib/adapter-v1";
import { getGeminiApiKey, removeGeminiApiKey, saveGeminiApiKey, tanyaGeminiAsistenBK } from "@/lib/gemini";
import {
  bangunKonteksGeminiRole,
  getContohPertanyaanBK,
  getSambutanKonselorBK,
  jawabKonselorBK,
  type AksiKonselor,
  type BarisKonselor,
  type KonteksPribadiSiswa,
} from "@/lib/konselor-bk";
import { dengarHasilSiswa, type RiasecHasilDoc } from "@/lib/riasec-firestore";
import { evaluasiKelengkapanTKASnbp, getTKAVersion, subscribeTKA } from "@/lib/tka";
import { rekapTO, getTOVersion, subscribeTO } from "@/lib/tryout";
import { useDataV2 } from "@/lib/use-data-v2";
import {
  dengarPsikotesSiswa,
  dengarSemuaParentAlignment,
  simpanWellbeingCheckin,
} from "@/lib/v3-store";
import type { ParentAlignment, PsikotesRecord, WellbeingCheckin } from "@/types/v3";

export const Route = createFileRoute("/asisten")({
  head: () => ({
    meta: [
      { title: "AI Guru BK Pengganti — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Konsultasi Bimbingan Konseling cerdas sebagai Guru BK pengganti: evaluasi rapor, TKA, Try Out, RIASEC, strategi PTN/PTS, hingga pendampingan siswa.",
      },
      { property: "og:title", content: "AI Guru BK Pengganti — SMART SNBP AI" },
      {
        property: "og:description",
        content: "Asisten konselor BK & pendamping siswa SMA NU Kaplongan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Asisten,
});

interface Pesan {
  id: string;
  role: "user" | "ai";
  teks: string;
  rows?: BarisKonselor[];
  aksi?: AksiKonselor[];
  saranLanjutan?: string[];
  tawarkanBookingBK?: boolean;
  bookingTopicDefault?: string;
  bookingStressorDefault?: WellbeingCheckin["primaryStressor"];
  model?: string;
  waktu?: string;
}

function formatInlineRich(line: string) {
  const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderFormattedMessage(teks: string) {
  const lines = teks.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((raw, idx) => {
        const line = raw.trimEnd();
        if (!line.trim()) {
          return <div key={idx} className="h-1" />;
        }
        if (line.trimStart().startsWith("> ")) {
          return (
            <blockquote
              key={idx}
              className="rounded-lg border-l-2 border-primary/50 bg-muted/40 px-3 py-1.5 text-xs text-foreground/90"
            >
              {formatInlineRich(line.trimStart().slice(2))}
            </blockquote>
          );
        }
        return <p key={idx}>{formatInlineRich(line)}</p>;
      })}
    </div>
  );
}

function Asisten() {
  const { session } = useAuth();
  const profil = useProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);
  const role = session?.role ?? "admin_bk";
  const isSiswa = role === "siswa";
  const isBK = role === "admin_bk";

  const { user, baris } = useDataV2();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [aktifSiswaId, setAktifSiswaId] = useState<string | null>(null);
  const [bookedIds, setBookedIds] = useState<Record<string, boolean>>({});
  const [bookingBusyId, setBookingBusyId] = useState<string | null>(null);

  // Langganan versi data lokal agar konteks siswa & BK selalu akurat
  const [rekapVer, setRekapVer] = useState(() => getRekapVersion());
  const [tkaVer, setTkaVer] = useState(() => getTKAVersion());
  const [toVer, setToVer] = useState(() => getTOVersion());
  const [targetVer, setTargetVer] = useState(0);
  useEffect(() => {
    const u1 = subscribeRekap(() => setRekapVer(getRekapVersion()));
    const u2 = subscribeTKA(() => setTkaVer(getTKAVersion()));
    const u3 = subscribeTO(() => setToVer(getTOVersion()));
    const u4 = subscribeTargetPilihan(() => setTargetVer((v) => v + 1));
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

  // Langganan konteks pribadi khusus ketika login sebagai siswa
  const [riasecSiswa, setRiasecSiswa] = useState<RiasecHasilDoc[]>([]);
  const [psikotesSiswa, setPsikotesSiswa] = useState<PsikotesRecord | undefined>(undefined);
  const [parentMap, setParentMap] = useState<Map<string, ParentAlignment>>(new Map());
  useEffect(() => {
    if (!isSiswa || !session?.siswaId) return undefined;
    const u1 = dengarHasilSiswa(session.siswaId, setRiasecSiswa);
    const u2 = dengarPsikotesSiswa(session.siswaId, setPsikotesSiswa);
    const u3 = dengarSemuaParentAlignment(setParentMap);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [isSiswa, session?.siswaId]);

  const siswaRekap = useMemo(() => {
    void rekapVer;
    if (!isSiswa || !session?.siswaId) return undefined;
    return getRekap().find((r) => r.siswa.id === session.siswaId);
  }, [isSiswa, session?.siswaId, rekapVer]);

  const latestRiasec = useMemo(() => riasecSiswa.filter((h) => !h.flagTesUlang).at(-1), [riasecSiswa]);

  const konteksSiswa: KonteksPribadiSiswa | undefined = useMemo(() => {
    if (!isSiswa || !session?.siswaId) return undefined;
    return {
      kodeRiasec: latestRiasec?.kode ?? null,
      profilDatar: latestRiasec ? latestRiasec.diferensiasi < 20 : null,
      psikotes: psikotesSiswa ?? null,
      parentAlignment: parentMap.get(session.siswaId) ?? null,
    };
  }, [isSiswa, session?.siswaId, latestRiasec, psikotesSiswa, parentMap]);

  const ringkasPribadiBar = useMemo(() => {
    void tkaVer;
    void toVer;
    void targetVer;
    if (!isSiswa || !siswaRekap) return null;
    const to = rekapTO(siswaRekap.siswa.id);
    const tka = evaluasiKelengkapanTKASnbp(siswaRekap.siswa.id, siswaRekap.siswa.jurusan);
    const trg = getPilihanTargetSiswa(siswaRekap.siswa.id);
    return {
      skor: siswaRekap.skor,
      trendLabel: siswaRekap.trendLabel,
      tkaReady: tka.siapValidatorSnbp,
      tkaCount: tka.terisiCount,
      toCount: to.jumlah,
      toLast: to.terakhir,
      kodeRiasec: latestRiasec?.kode ?? null,
      hasTarget: Boolean(trg?.p1ProdiId),
    };
  }, [isSiswa, siswaRekap, tkaVer, toVer, targetVer, latestRiasec]);

  // Modal Pengaturan Gemini API Key (khusus Guru BK)
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState(() => (typeof window !== "undefined" ? getGeminiApiKey() : ""));
  const [hasClientKey, setHasClientKey] = useState(() => (typeof window !== "undefined" ? Boolean(getGeminiApiKey()) : false));

  const buildGreetingMessage = (): Pesan => ({
    id: `init-${Date.now()}`,
    role: "ai",
    teks: getSambutanKonselorBK({
      role,
      namaUser: session?.nama,
      siswa: siswaRekap,
      showEligible,
    }),
    model: isSiswa ? "AI Guru BK Pengganti · Pendamping Siswa" : "Smart Konselor BK Engine",
    waktu: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    saranLanjutan: getContohPertanyaanBK(role).slice(0, 3),
  });

  const [pesan, setPesan] = useState<Pesan[]>(() => [buildGreetingMessage()]);

  // Segarkan sapaan awal jika peran atau identitas sesi baru dimuat dan chat masih kosong
  const lastRoleRef = useRef(`${role}:${session?.siswaId ?? ""}`);
  useEffect(() => {
    const sig = `${role}:${session?.siswaId ?? ""}`;
    if (lastRoleRef.current !== sig) {
      lastRoleRef.current = sig;
      setAktifSiswaId(null);
      setPesan([buildGreetingMessage()]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, session?.siswaId, siswaRekap?.skor, showEligible]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [pesan.length, loading]);

  const contohPertanyaan = useMemo(() => getContohPertanyaanBK(role), [role]);

  const kirimBookingBK = async (msgItem: Pesan) => {
    if (!isSiswa || !session?.siswaId || bookingBusyId) return;
    setBookingBusyId(msgItem.id);
    try {
      await simpanWellbeingCheckin({
        siswaId: session.siswaId,
        moodLevel: 2,
        primaryStressor: msgItem.bookingStressorDefault ?? "akademik",
        selfEfficacyScore: 3,
        requestedBookingTopic: msgItem.bookingTopicDefault || "Konsultasi dengan Guru BK via AI Asisten",
        preferredDurationMin: 15,
        bookingStatus: "requested",
        createdAt: new Date().toISOString(),
      });
      setBookedIds((prev) => ({ ...prev, [msgItem.id]: true }));
    } finally {
      setBookingBusyId(null);
    }
  };

  const kirim = async (teks: string) => {
    const q = teks.trim();
    if (!q || loading) return;

    const waktuSekarang = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const pesanUser: Pesan = { id: `u-${Date.now()}`, role: "user", teks: q, waktu: waktuSekarang };
    const riwayatTerkini = [...pesan, pesanUser];
    setPesan(riwayatTerkini);
    setInput("");
    setLoading(true);

    const barisMap = new Map(baris.map((b) => [b.siswaId, b]));
    const rombelBinaan = user?.rombelBinaan;

    try {
      const konselorLokal = jawabKonselorBK({
        pertanyaan: q,
        role,
        namaUser: session?.nama,
        siswaId: session?.siswaId,
        rombelBinaan,
        barisMap,
        konteksSiswa,
        aktifSiswaId,
        showEligible: Boolean(getProfilSekolah().tampilkanEligible),
      });

      if (konselorLokal.aktifSiswaId !== undefined) {
        setAktifSiswaId(konselorLokal.aktifSiswaId ?? null);
      }

      const konteksGemini = bangunKonteksGeminiRole({
        role,
        namaUser: session?.nama,
        siswaId: session?.siswaId,
        rombelBinaan,
        barisMap,
        konteksSiswa,
        showEligible: Boolean(getProfilSekolah().tampilkanEligible),
      });

      const geminiRes = await tanyaGeminiAsistenBK({
        pertanyaan: q,
        riwayat: riwayatTerkini.map((m) => ({ role: m.role, teks: m.teks })),
        role,
        namaUser: session?.nama,
        konteksTambahan: konteksGemini,
      });

      const tgl = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

      if (geminiRes) {
        setPesan((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            role: "ai",
            teks: geminiRes.teks,
            rows: konselorLokal.rows,
            aksi: konselorLokal.aksi,
            saranLanjutan: konselorLokal.saranLanjutan,
            tawarkanBookingBK: konselorLokal.tawarkanBookingBK,
            bookingTopicDefault: konselorLokal.bookingTopicDefault,
            bookingStressorDefault: konselorLokal.bookingStressorDefault,
            model: geminiRes.model,
            waktu: tgl,
          },
        ]);
      } else {
        setPesan((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            role: "ai",
            teks: konselorLokal.teks,
            rows: konselorLokal.rows,
            aksi: konselorLokal.aksi,
            saranLanjutan: konselorLokal.saranLanjutan,
            tawarkanBookingBK: konselorLokal.tawarkanBookingBK,
            bookingTopicDefault: konselorLokal.bookingTopicDefault,
            bookingStressorDefault: konselorLokal.bookingStressorDefault,
            model: isSiswa ? "AI Guru BK Pengganti · Smart Konselor" : "Smart Konselor BK Engine",
            waktu: tgl,
          },
        ]);
      }
    } catch {
      const fallback = jawabKonselorBK({
        pertanyaan: q,
        role,
        namaUser: session?.nama,
        siswaId: session?.siswaId,
        rombelBinaan,
        barisMap,
        konteksSiswa,
        aktifSiswaId,
        showEligible: Boolean(getProfilSekolah().tampilkanEligible),
      });
      setPesan((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: "ai",
          teks: fallback.teks,
          rows: fallback.rows,
          aksi: fallback.aksi,
          saranLanjutan: fallback.saranLanjutan,
          tawarkanBookingBK: fallback.tawarkanBookingBK,
          bookingTopicDefault: fallback.bookingTopicDefault,
          bookingStressorDefault: fallback.bookingStressorDefault,
          model: isSiswa ? "AI Guru BK Pengganti · Smart Konselor" : "Smart Konselor BK Engine",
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
        title={isSiswa ? "AI Guru BK Pengganti" : "AI Assistant Bimbingan Konseling"}
        description={
          isSiswa
            ? "Pendamping pribadi bimbingan konseling, pemilihan prodi, kesiapan SNBP/SNBT, beasiswa, hingga curhat belajar secara privat."
            : role === "wali_kelas"
              ? "Co-Pilot Konselor BK untuk analisis siswa kelas binaan, penurunan nilai, SP, dan draf komunikasi orang tua."
              : "Rekan Konselor BK Senior yang tersinkron dengan Rapor, TKA, Try Out, RIASEC, SP, Care Radar, & regulasi SNPMB 2027."
        }
        badge={isSiswa ? "Pendamping BK Siswa" : role === "wali_kelas" ? "Co-Pilot Wali Kelas" : "AI Konseling BK"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isBK && (
              <Button variant="outline" size="sm" onClick={() => setKeyModalOpen(true)}>
                <Key className="mr-1.5 size-3.5" />
                {hasClientKey ? "Gemini AI Aktif" : "API Key Gemini"}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setAktifSiswaId(null);
                setPesan([buildGreetingMessage()]);
              }}
            >
              <RotateCcw className="mr-1.5 size-3.5 text-muted-foreground" />
              Reset Sesi
            </Button>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-4 lg:items-start">
        <Panel className="lg:col-span-3">
          {/* Status Bar Model AI & Konteks Peran */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="font-semibold text-foreground">
                {isSiswa
                  ? `Ruang Konsultasi Pribadi · ${session?.nama}`
                  : isBK
                    ? "Smart AI Konselor BK (Terhubung 74 Siswa Aktif & Regulasi 2027)"
                    : `Co-Pilot Pembinaan · Wali Kelas (${user?.rombelBinaan?.join(", ") || session?.kelas || "XII"})`}
              </span>
            </div>
            {aktifSiswaId && !isSiswa && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                <UserCheck className="size-3" /> Konteks siswa aktif terjaga
              </span>
            )}
          </div>

          {/* Strip Konteks Singkat untuk Siswa */}
          {isSiswa && ringkasPribadiBar && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/30 px-3 py-2 text-xs">
              <span className="text-muted-foreground">
                Rapor: <strong className="text-foreground tabular-nums">{ringkasPribadiBar.skor.toFixed(1)}</strong> ({ringkasPribadiBar.trendLabel})
              </span>
              <span className="text-border">·</span>
              <span className="text-muted-foreground">
                TKA: <strong className="text-foreground tabular-nums">{ringkasPribadiBar.tkaReady ? "Lengkap" : `${ringkasPribadiBar.tkaCount} mapel`}</strong>
              </span>
              <span className="text-border">·</span>
              <span className="text-muted-foreground">
                Try Out: <strong className="text-foreground tabular-nums">{ringkasPribadiBar.toCount ? `${ringkasPribadiBar.toCount}× (Akhir ${ringkasPribadiBar.toLast})` : "Belum ada"}</strong>
              </span>
              <span className="text-border">·</span>
              <span className="text-muted-foreground">
                Minat RIASEC: <strong className="text-foreground">{ringkasPribadiBar.kodeRiasec ?? "Belum tes"}</strong>
              </span>
            </div>
          )}

          {/* Area Percakapan */}
          <div
            role="log"
            aria-label="Riwayat konsultasi AI Guru BK Pengganti"
            aria-live="polite"
            tabIndex={0}
            className="flex max-h-[58vh] flex-col gap-4 overflow-y-auto custom-scrollbar pr-1.5"
          >
            {pesan.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl bg-primary px-4 py-2.5 text-sm text-primary-foreground shadow-2xs">
                    <p className="whitespace-pre-line leading-relaxed">{m.teks}</p>
                    {m.waktu && (
                      <span className="mt-1 block text-right text-[11px] text-primary-foreground/75 tabular-nums">
                        {m.waktu}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex gap-3">
                  <span className="gradient-brand mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl shadow-2xs">
                    <Sparkles className="size-4 text-primary-foreground" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="rounded-2xl border border-border bg-card p-3.5 text-foreground shadow-2xs">
                      {renderFormattedMessage(m.teks)}

                      {m.rows?.length ? (
                        <ul className="mt-3 space-y-1.5 border-t border-border/60 pt-2.5">
                          {m.rows.map((r, j) => (
                            <li
                              key={j}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/35 px-3 py-2 text-sm"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-foreground">{r.nama}</span>
                                <span className="block text-xs text-muted-foreground">{r.detail}</span>
                              </span>
                              <Pill tone="primary">{r.nilai}</Pill>
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {/* Tombol Aksi Langsung ke Modul Terkait */}
                      {m.aksi?.length ? (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-2.5">
                          {m.aksi.map((act, k) => (
                            <Button key={k} asChild variant="outline" size="sm">
                              <Link to={act.to} search={act.search}>
                                {act.label} →
                              </Link>
                            </Button>
                          ))}
                        </div>
                      ) : null}

                      {/* Eskalasi 1-Klik ke Guru BK Manusia (khusus Siswa) */}
                      {m.tawarkanBookingBK && isSiswa && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                          {bookedIds[m.id] ? (
                            <span className="flex items-center gap-2 font-medium text-emerald-800 dark:text-emerald-300">
                              <CheckCircle2 className="size-4 shrink-0" />
                              Permintaan sesi konseling privat ({m.bookingTopicDefault || "Umum"}) berhasil dikirim ke antrean Guru BK.
                            </span>
                          ) : (
                            <>
                              <div className="min-w-0">
                                <p className="font-semibold text-foreground">Perlu bicara langsung dengan Guru BK SMA NU Kaplongan?</p>
                                <p className="text-muted-foreground">
                                  Topik: {m.bookingTopicDefault || "Konsultasi Pribadi"} · Sesi privat 15 menit (rahasia terjaga).
                                </p>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                disabled={bookingBusyId === m.id}
                                onClick={() => kirimBookingBK(m)}
                              >
                                <CalendarCheck2 className="mr-1.5 size-3.5" />
                                {bookingBusyId === m.id ? "Mengirim..." : "Ajukan Jadwal ke Guru BK"}
                              </Button>
                            </>
                          )}
                        </div>
                      )}

                      {/* Saran Tindak Lanjut Cepat */}
                      {m.saranLanjutan?.length ? (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-2.5">
                          <span className="text-[11px] font-medium text-muted-foreground mr-1">Lanjut tanya:</span>
                          {m.saranLanjutan.map((saran) => (
                            <button
                              key={saran}
                              type="button"
                              disabled={loading}
                              onClick={() => kirim(saran)}
                              className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/40 hover:bg-primary/5 transition-colors disabled:opacity-50"
                            >
                              {saran}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2 px-1 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                        <Sparkles className="size-3" aria-hidden="true" />
                        {m.model || "Smart Konselor BK Engine"}
                      </span>
                      {m.waktu && <span className="tabular-nums">· {m.waktu}</span>}
                    </div>
                  </div>
                </div>
              ),
            )}

            {/* Indikator Loading */}
            {loading && (
              <div className="flex gap-3">
                <span className="gradient-brand mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl">
                  <Sparkles className="size-4 text-primary-foreground" aria-hidden="true" />
                </span>
                <div className="inline-flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3.5 py-2 text-xs font-medium text-foreground">
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                  <span>Guru BK Pengganti sedang menelaah data dan menyiapkan saran...</span>
                </div>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          <form
            className="mt-4 flex gap-2 border-t border-border/60 pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              kirim(input);
            }}
          >
            <Input
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isSiswa
                  ? "Tanyakan nilai, jurusan cocok, beasiswa, atau ceritakan kebingunganmu..."
                  : "Tanyakan analisis siswa, prioritas Early Warning, aturan SNPMB, atau draf WA ortu..."
              }
              disabled={loading}
              className="text-sm"
            />
            <Button type="submit" disabled={loading || !input.trim()} aria-label="Kirim pesan konsultasi">
              {loading ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </form>
        </Panel>

        <div className="space-y-4">
          <Panel compact title="Konsultasi Cepat" description={isSiswa ? "Klik topik untuk langsung berdiskusi" : "Klik pertanyaan siap pakai"}>
            <ul className="space-y-2">
              {contohPertanyaan.map((c) => (
                <li key={c}>
                  <button
                    type="button"
                    onClick={() => kirim(c)}
                    disabled={loading}
                    className="w-full rounded-xl border border-border/80 bg-muted/35 px-3 py-2 text-left text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 disabled:opacity-50"
                  >
                    {c}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel compact title={isSiswa ? "Layanan BK Lainnya" : "Rujukan Modul Cepat"}>
            <div className="flex flex-col gap-2">
              {isSiswa ? (
                <>
                  <Button asChild variant="outline" size="sm" className="justify-start">
                    <Link to="/student-care">Student Care & Booking Sesi →</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="justify-start">
                    <Link to="/parent-align" search={{ siswa: session?.siswaId }}>
                      Hub Keselarasan Orang Tua →
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="justify-start">
                    <Link to="/riasec/tes">Tes Minat Karir RIASEC →</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="justify-start">
                    <Link to="/jalur-alternatif">18 Beasiswa & Jalur Alternatif →</Link>
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild variant="outline" size="sm" className="justify-start">
                    <Link to="/pemantauan">Ruang Pemantauan Terpadu →</Link>
                  </Button>
                  {isBK && (
                    <Button asChild variant="outline" size="sm" className="justify-start">
                      <Link to="/student-care">Radar Student Care & Booking →</Link>
                    </Button>
                  )}
                  <Button asChild variant="outline" size="sm" className="justify-start">
                    <Link to="/prediksi" search={{ siswa: aktifSiswaId ?? undefined }}>
                      Simulasi AI Prediksi PTN →
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </Panel>
        </div>
      </div>

      {/* Dialog Pengaturan Gemini API Key Opsional (Guru BK) */}
      {isBK && (
        <Dialog open={keyModalOpen} onOpenChange={setKeyModalOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Konfigurasi Gemini API Key (Opsional)</DialogTitle>
              <DialogDescription>
                Tanpa API key pun, <strong>Smart Konselor BK Engine</strong> sudah aktif penuh. Jika Anda memasukkan Google Gemini API key pribadi, percakapan akan diperkaya dengan generasi kalimat langsung dari Google Gemini.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-2">
              <label htmlFor="gemini-api-key-input" className="text-xs font-semibold text-foreground">
                Google Gemini API Key
              </label>
              <Input
                id="gemini-api-key-input"
                type="password"
                value={apiKeyDraft}
                onChange={(e) => setApiKeyDraft(e.target.value)}
                placeholder="AIzaSy..."
              />
            </div>
            <DialogFooter className="gap-2">
              {hasClientKey && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    removeGeminiApiKey();
                    setApiKeyDraft("");
                    setHasClientKey(false);
                    setKeyModalOpen(false);
                  }}
                >
                  Hapus Key
                </Button>
              )}
              <Button
                type="button"
                onClick={() => {
                  if (apiKeyDraft.trim()) {
                    saveGeminiApiKey(apiKeyDraft);
                    setHasClientKey(true);
                  } else {
                    removeGeminiApiKey();
                    setHasClientKey(false);
                  }
                  setKeyModalOpen(false);
                }}
              >
                Simpan Pengaturan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </AppShell>
  );
}
