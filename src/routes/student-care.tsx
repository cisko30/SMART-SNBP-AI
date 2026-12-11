// /student-care — Well-Being Pulse Check-In, Safe Counseling Booking, Silent Struggle Radar (BK-Only), & Alumni Inspiration Bridge (v3.0).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { ALUMNI, SISWA, getSiswaVersion, subscribeSiswa } from "@/lib/data";
import { dengarHasilSiswa, type RiasecHasilDoc } from "@/lib/riasec-firestore";
import { tebakKodeProdi } from "@/lib/prodi-riasec";
import { skorKongruensi } from "@/lib/riasec";
import { formatRupiahJuta } from "@/lib/ptn-finance";
import { tautanWA } from "@/lib/pemantauan-filter";
import {
  dengarSemuaParentAlignment,
  dengarWellbeingBK,
  dengarWellbeingSiswa,
  simpanWellbeingCheckin,
  updateWellbeingBookingStatus,
} from "@/lib/v3-store";
import type { ParentAlignment, WellbeingCheckin } from "@/types/v3";

export const Route = createFileRoute("/student-care")({ component: HalamanStudentCare });

const MOODS = [
  { level: 4 as const, label: "Siap & Tenang", tone: "success" as const },
  { level: 3 as const, label: "Sedikit Bingung", tone: "info" as const },
  { level: 2 as const, label: "Lelah / Tertekan", tone: "warning" as const },
  { level: 1 as const, label: "Butuh Teman Bicara", tone: "danger" as const },
];

const TOPIK_AMAN = [
  "Bingung Jurusan",
  "Beda Pendapat dengan Ortu",
  "Khawatir Biaya",
  "Susah Fokus Belajar",
];

function HalamanStudentCare() {
  const { session } = useAuth();
  const role = session?.role;
  const isBK = role === "admin_bk";
  const isSiswa = role === "siswa";

  const [wbList, setWbList] = useState<WellbeingCheckin[]>([]);
  const [parentMap, setParentMap] = useState<Map<string, ParentAlignment>>(new Map());
  const [riasecDocs, setRiasecDocs] = useState<RiasecHasilDoc[]>([]);
  const [siswaVer, setSiswaVer] = useState(() => getSiswaVersion());
  useEffect(() => subscribeSiswa(() => setSiswaVer(getSiswaVersion())), []);

  const [mood, setMood] = useState<1 | 2 | 3 | 4>(4);
  const [stressor, setStressor] = useState<NonNullable<WellbeingCheckin["primaryStressor"]>>("jurusan");
  const [efficacy, setEfficacy] = useState(4);
  const [bookingTopic, setBookingTopic] = useState("");
  const [durasi, setDurasi] = useState<15 | 30>(15);
  const [msg, setMsg] = useState("");
  const [filterJalurAlumni, setFilterJalurAlumni] = useState("Semua");
  const [cocokRiasecAlumni, setCocokRiasecAlumni] = useState(false);

  // State operasional Guru BK (input Check-In manual & Hub Orang Tua)
  const [bkSiswaId, setBkSiswaId] = useState(() => SISWA[0]?.id ?? "");
  const [bkShareSiswaId, setBkShareSiswaId] = useState(() => SISWA[0]?.id ?? "");
  const [bkMsg, setBkMsg] = useState("");
  const [copyStatus, setCopyStatus] = useState("");

  const siswaId = session?.siswaId ?? "";

  useEffect(() => {
    if (isBK) {
      const u1 = dengarWellbeingBK(setWbList);
      const u2 = dengarSemuaParentAlignment(setParentMap);
      return () => {
        u1();
        u2();
      };
    }
    if (isSiswa && siswaId) {
      const u1 = dengarWellbeingSiswa(siswaId, setWbList);
      const u2 = dengarSemuaParentAlignment(setParentMap);
      const u3 = dengarHasilSiswa(siswaId, setRiasecDocs);
      return () => {
        u1();
        u2();
        u3();
      };
    }
    return undefined;
  }, [isBK, isSiswa, siswaId]);

  const siswaNamaMap = useMemo(() => {
    void siswaVer;
    return new Map(SISWA.map((s) => [s.id, s]));
  }, [siswaVer]);
  const kodeRiasec = riasecDocs.filter((h) => !h.flagTesUlang).at(-1)?.kode ?? null;

  const alumniInspirasi = useMemo(() => {
    void siswaVer;
    return ALUMNI.filter((a) => {
      if (filterJalurAlumni === "Non-SNBP" && a.jalur === "SNBP") return false;
      if (
        filterJalurAlumni !== "Semua" &&
        filterJalurAlumni !== "Non-SNBP" &&
        !a.jalur.toLowerCase().includes(filterJalurAlumni.toLowerCase())
      ) {
        return false;
      }
      if (cocokRiasecAlumni && kodeRiasec) {
        const kp = tebakKodeProdi(a.prodi);
        if (!kp || skorKongruensi(kodeRiasec, kp) < 1.5) return false;
      }
      return true;
    }).slice(0, 30);
  }, [filterJalurAlumni, cocokRiasecAlumni, kodeRiasec, siswaVer]);

  if (role === "wali_kelas") {
    return (
      <AppShell>
        <div className="p-6">
          <Panel title="Akses Terisolasi (Privasi Emosional Siswa)">
            <p className="text-sm text-muted-foreground">
              Catatan Well-Being Check-In dan permintaan konseling bersifat privat eksklusif Guru BK demi menjaga rasa aman peserta didik. Wali Kelas dapat memantau badge status konseling umum di Ruang Pemantauan.
            </p>
          </Panel>
        </div>
      </AppShell>
    );
  }

  async function kirimCheckin(e: React.FormEvent) {
    e.preventDefault();
    if (!siswaId) return;
    await simpanWellbeingCheckin({
      siswaId,
      moodLevel: mood,
      primaryStressor: stressor,
      selfEfficacyScore: efficacy,
      requestedBookingTopic: bookingTopic || undefined,
      preferredDurationMin: bookingTopic ? durasi : undefined,
      bookingStatus: bookingTopic ? "requested" : "none",
      createdAt: new Date().toISOString(),
    });
    setBookingTopic("");
    setMsg(
      bookingTopic
        ? "Check-In dan permintaan sesi konseling BK berhasil dikirim secara privat."
        : "Check-In harian tersimpan. Terima kasih telah menjaga kesehatan mentalmu!",
    );
  }

  async function kirimCheckinBK(e: React.FormEvent) {
    e.preventDefault();
    if (!bkSiswaId) return;
    await simpanWellbeingCheckin({
      siswaId: bkSiswaId,
      moodLevel: mood,
      primaryStressor: stressor,
      selfEfficacyScore: efficacy,
      requestedBookingTopic: bookingTopic || undefined,
      preferredDurationMin: bookingTopic ? durasi : undefined,
      bookingStatus: bookingTopic ? "requested" : "none",
      createdAt: new Date().toISOString(),
    });
    const nama = siswaNamaMap.get(bkSiswaId)?.nama ?? bkSiswaId;
    setBookingTopic("");
    setBkMsg(`Pulse Check-In untuk ${nama} berhasil dicatat ke Radar & Antrean BK.`);
    setTimeout(() => setBkMsg(""), 3500);
  }

  // Hitung Silent Struggle Radar BK
  const perSiswaWb = useMemo(() => {
    const m = new Map<string, WellbeingCheckin[]>();
    for (const w of wbList) m.set(w.siswaId, [...(m.get(w.siswaId) ?? []), w]);
    return m;
  }, [wbList]);

  const silentRadar = useMemo(() => {
    const out: { siswaId: string; nama: string; kelas: string; lowCount: number; latest: WellbeingCheckin }[] = [];
    for (const [sid, arr] of perSiswaWb.entries()) {
      const latest = arr[0];
      const lowCount = arr.slice(0, 4).filter((x) => x.moodLevel <= 2).length;
      if (lowCount >= 2 || (latest && (latest.moodLevel <= 2 || latest.selfEfficacyScore <= 2))) {
        const s = siswaNamaMap.get(sid);
        if (s) out.push({ siswaId: sid, nama: s.nama, kelas: s.kelas, lowCount, latest });
      }
    }
    return out;
  }, [perSiswaWb, siswaNamaMap]);

  const bookingQueue = wbList.filter((w) => w.bookingStatus && w.bookingStatus !== "none");

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Student Care, Well-Being & Parent Alignment"
          description={
            isBK
              ? "Radar kesehatan emosional privat (khusus BK), antrean booking konseling aman, keselarasan orang tua, dan jembatan inspirasi alumni."
              : "Ruang cek kesehatan mental 1-menit, booking sesi BK bebas stigma, tautan keselarasan orang tua, dan kisah alumni."
          }
          badge={isBK ? "Khusus Guru BK (Terenkripsi Peran)" : "Ruang Aman Siswa"}
        />

        {isSiswa && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              title="Well-Being Pulse Check-In (1 Menit) & Booking Aman"
              description="Data ini bersifat rahasia dan HANYA dapat dibaca oleh Guru BK (tidak dibagikan ke wali kelas maupun siswa lain)."
            >
              <form onSubmit={kirimCheckin} className="space-y-3 text-sm">
                <div>
                  <span className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    Bagaimana perasaanmu menghadapi persiapan kelulusan minggu ini?
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {MOODS.map((m) => (
                      <button
                        key={m.level}
                        type="button"
                        onClick={() => setMood(m.level)}
                        className={`rounded-lg border p-2 text-left text-xs font-medium ${
                          mood === m.level ? "border-primary bg-primary/10 font-bold" : "hover:bg-muted"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Hal yang paling dipikirkan</span>
                    <select
                      value={stressor}
                      onChange={(e) => setStressor(e.target.value as typeof stressor)}
                      className="w-full rounded border bg-background px-2 py-1.5"
                    >
                      <option value="jurusan">Menentukan Jurusan</option>
                      <option value="akademik">Target Nilai / UTBK</option>
                      <option value="keluarga">Harapan Keluarga / Ortu</option>
                      <option value="biaya">Biaya Kuliah / KIP-K</option>
                      <option value="lainnya">Lainnya</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Keyakinan Diri (1 = Ragu, 5 = Yakin)</span>
                    <select
                      value={efficacy}
                      onChange={(e) => setEfficacy(Number(e.target.value))}
                      className="w-full rounded border bg-background px-2 py-1.5"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>{n} / 5</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="border-t pt-3 space-y-2">
                  <span className="block text-xs font-semibold">
                    Opsional: Jadwalkan Sesi Ngobrol Privat dengan Guru BK (Bebas Stigma)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {TOPIK_AMAN.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setBookingTopic(bookingTopic === t ? "" : t)}
                        className={`rounded-full border px-2.5 py-1 text-xs ${
                          bookingTopic === t ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  {bookingTopic && (
                    <div className="flex items-center gap-2 text-xs">
                      <span>Durasi sesi:</span>
                      <select
                        value={durasi}
                        onChange={(e) => setDurasi(Number(e.target.value) as 15 | 30)}
                        className="rounded border bg-background px-2 py-1"
                      >
                        <option value={15}>15 Menit (Kilat)</option>
                        <option value={30}>30 Menit (Mendalam)</option>
                      </select>
                    </div>
                  )}
                </div>

                <Button type="submit" size="sm">Kirim Check-In</Button>
                {msg && <p role="status" className="text-xs text-emerald-700 font-medium">{msg}</p>}
              </form>
            </Panel>

            <Panel
              title="Parent Alignment Hub (Keselarasan Orang Tua)"
              description="Kirimkan formulir 4-langkah tanpa login kepada Bapak/Ibu untuk menyamakan target kampus, jarak kota, dan UKT."
            >
              <div className="space-y-3 text-xs">
                {parentMap.get(siswaId) ? (
                  <div className="rounded-lg border bg-muted/30 p-3 space-y-1">
                    <p><b>Status Keselarasan:</b> {parentMap.get(siswaId)!.expectationGapLevel}</p>
                    <p><b>Harapan Jalur Ortu:</b> {parentMap.get(siswaId)!.parentExpectedPath}</p>
                    <p><b>Radius Kota:</b> {parentMap.get(siswaId)!.allowedRadius}</p>
                  </div>
                ) : (
                  <p className="text-muted-foreground">Orang tua belum mengisi formulir keselarasan.</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/parent-align"
                    search={{ siswa: siswaId }}
                    className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground"
                  >
                    Buka Formulir Orang Tua &amp; Cetak Ringkasan PDF
                  </Link>
                </div>
              </div>
            </Panel>
          </div>
        )}

        {isBK && (
          <>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs space-y-1.5">
              <p className="font-bold text-emerald-950 dark:text-emerald-200">
                Alur Kerja Student Care &amp; Parent Alignment Hub:
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                <li>
                  <b>Pulse Check-In &amp; Booking Sesi:</b> Masuk otomatis ketika siswa mengisi dari akun masing-masing, atau dicatat langsung oleh Guru BK saat konseling tatap muka/WhatsApp di form bawah.
                </li>
                <li>
                  <b>Silent Struggle Radar (Privat BK):</b> Menandai otomatis siswa dengan mood <i>Lelah/Butuh Bicara</i> (1–2) atau keyakinan diri ≤ 2 (tersembunyi dari Wali Kelas).
                </li>
                <li>
                  <b>Respon Parent Hub:</b> Orang tua mengisi formulir keselarasan tanpa login via tautan WhatsApp unik per siswa pada panel Hub Orang Tua di bawah.
                </li>
              </ul>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <StatCard label="Total Pulse Check-In" value={wbList.length} hint="Masuk dari siswa / input BK" />
              <StatCard label="Silent Struggle Alert" value={silentRadar.length} tone={silentRadar.length > 0 ? "warning" : "success"} hint="Mood rendah / efikasi ≤2" />
              <StatCard label="Booking Sesi BK" value={bookingQueue.filter((b) => b.bookingStatus === "requested").length} hint="Menunggu dijadwalkan" />
              <StatCard label="Respon Parent Hub" value={parentMap.size} hint="Orang tua mengisi" />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Silent Struggle Radar (Eksklusif Guru BK)"
                description="Siswa yang berulang kali melaporkan kondisi Lelah/Tertekan, Butuh Bicara, atau efikasi diri rendah."
              >
                {silentRadar.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {wbList.length === 0
                      ? "Belum ada data Pulse Check-In yang masuk."
                      : `Belum ada peringatan distres (${wbList.length} check-in siswa saat ini terpantau stabil).`}
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {silentRadar.map((item) => (
                      <li key={item.siswaId} className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3">
                        <div className="flex justify-between font-bold">
                          <Link to="/siswa/$siswaId" params={{ siswaId: item.siswaId }} className="underline">
                            {item.nama} ({item.kelas})
                          </Link>
                          <Pill tone="danger">Mood {item.latest.moodLevel}/4</Pill>
                        </div>
                        <p className="text-muted-foreground mt-1">
                          Stresor: <b>{item.latest.primaryStressor ?? "—"}</b> · Keyakinan diri: {item.latest.selfEfficacyScore}/5
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
                {wbList.length > 0 && (
                  <div className="mt-3 border-t pt-2.5 space-y-1 text-xs">
                    <p className="font-semibold text-muted-foreground">Check-In Terbaru Masuk ({wbList.length})</p>
                    {wbList.slice(0, 4).map((w) => {
                      const s = siswaNamaMap.get(w.siswaId);
                      return (
                        <div key={w.id} className="flex items-center justify-between rounded border px-2.5 py-1">
                          <span>{s?.nama ?? w.siswaId} ({s?.kelas ?? "—"})</span>
                          <span className="text-muted-foreground">
                            Mood {w.moodLevel}/4 · Efikasi {w.selfEfficacyScore}/5
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Panel>

              <Panel title="Antrean Safe Counseling Booking">
                {bookingQueue.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Belum ada permintaan sesi booking konseling dari siswa.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {bookingQueue.map((b) => {
                      const s = siswaNamaMap.get(b.siswaId);
                      return (
                        <li key={b.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                          <div>
                            <p className="font-bold">{s?.nama ?? b.siswaId} ({s?.kelas})</p>
                            <p className="text-muted-foreground">
                              Topik: <b>{b.requestedBookingTopic}</b> · {b.preferredDurationMin ?? 15} menit
                            </p>
                          </div>
                          <select
                            value={b.bookingStatus}
                            onChange={(e) =>
                              updateWellbeingBookingStatus(b.id, e.target.value as NonNullable<WellbeingCheckin["bookingStatus"]>)
                            }
                            className="rounded border bg-background px-2 py-1"
                          >
                            <option value="requested">Menunggu</option>
                            <option value="scheduled">Dijadwalkan</option>
                            <option value="done">Selesai</option>
                          </select>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Parent Alignment Hub — Bagikan Tautan & Monitor Respon"
                description="Pilih siswa untuk menyalin/mengirim tautan tanpa login kepada Orang Tua, dan pantau keselarasan harapan keluarga."
              >
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={bkShareSiswaId}
                      onChange={(e) => setBkShareSiswaId(e.target.value)}
                      className="min-w-52 flex-1 rounded border bg-background px-2.5 py-1.5 text-xs"
                    >
                      {[...siswaNamaMap.values()].map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nama} ({s.kelas})
                        </option>
                      ))}
                    </select>
                    <Link
                      to="/parent-align"
                      search={{ siswa: bkShareSiswaId }}
                      className="rounded bg-primary px-3 py-1.5 font-semibold text-primary-foreground"
                    >
                      Buka Form ↗
                    </Link>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const url = `${typeof window !== "undefined" ? window.location.origin : ""}/parent-align?siswa=${bkShareSiswaId}`;
                        navigator.clipboard?.writeText(url).catch(() => {});
                        setCopyStatus("Tautan tersalin!");
                        setTimeout(() => setCopyStatus(""), 2500);
                      }}
                    >
                      Salin Link Hub Ortu
                    </Button>
                    {(() => {
                      const s = siswaNamaMap.get(bkShareSiswaId);
                      const origin = typeof window !== "undefined" ? window.location.origin : "https://smart-snbp-kaplongan.pages.dev";
                      const waUrl = tautanWA(
                        s?.waOrtu,
                        `Assalamu'alaikum Bapak/Ibu Orang Tua dari ${s?.nama ?? "Ananda"}, mohon kesediaannya mengisi formulir keselarasan rencana studi (2 menit, tanpa login): ${origin}/parent-align?siswa=${bkShareSiswaId}`,
                      );
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/20"
                        >
                          Kirim ke WA Ortu ↗
                        </a>
                      ) : (
                        <span className="self-center text-muted-foreground">No. WA Ortu belum diisi di data siswa</span>
                      );
                    })()}
                    {copyStatus && <span className="self-center font-semibold text-emerald-700">{copyStatus}</span>}
                  </div>

                  <div className="border-t pt-2.5 space-y-1.5">
                    <p className="font-semibold text-muted-foreground">
                      Respon Orang Tua Masuk ({parentMap.size})
                    </p>
                    {parentMap.size === 0 ? (
                      <p className="text-muted-foreground">Belum ada orang tua yang mengisi formulir.</p>
                    ) : (
                      <ul className="space-y-1.5 max-h-48 overflow-auto">
                        {[...parentMap.values()].map((p) => {
                          const s = siswaNamaMap.get(p.siswaId);
                          return (
                            <li key={p.siswaId} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2">
                              <div>
                                <Link to="/siswa/$siswaId" params={{ siswaId: p.siswaId }} className="font-bold underline">
                                  {s?.nama ?? p.siswaId} ({s?.kelas ?? "—"})
                                </Link>
                                <p className="text-muted-foreground">
                                  Harapan: <b>{p.parentExpectedPath}</b> · Maks UKT {formatRupiahJuta(p.maxAffordableUkt)}
                                  {p.hasKipkEligibility ? " · KIP-K" : ""}
                                  {p.isFirstGenCollege ? " · First-Gen" : ""}
                                </p>
                              </div>
                              <Pill
                                tone={
                                  p.expectationGapLevel === "aligned"
                                    ? "success"
                                    : p.expectationGapLevel === "moderate_gap"
                                      ? "warning"
                                      : "danger"
                                }
                              >
                                {p.expectationGapLevel === "aligned"
                                  ? "Selaras"
                                  : p.expectationGapLevel === "moderate_gap"
                                    ? "Diskusi Ringan"
                                    : "Mediasi BK"}
                              </Pill>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </Panel>

              <Panel
                title="Catat Check-In / Booking Konseling (Input Guru BK)"
                description="Catat hasil observasi BK atau permintaan sesi siswa yang melapor langsung secara tatap muka/WhatsApp."
              >
                <form onSubmit={kirimCheckinBK} className="space-y-3 text-xs">
                  <label className="block space-y-1">
                    <span className="text-muted-foreground font-semibold">Pilih Siswa</span>
                    <select
                      value={bkSiswaId}
                      onChange={(e) => setBkSiswaId(e.target.value)}
                      className="w-full rounded border bg-background px-2.5 py-1.5"
                    >
                      {[...siswaNamaMap.values()].map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nama} ({s.kelas})
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {MOODS.map((m) => (
                      <button
                        key={m.level}
                        type="button"
                        onClick={() => setMood(m.level)}
                        className={`rounded-lg border p-2 text-left font-medium ${
                          mood === m.level ? "border-primary bg-primary/10 font-bold" : "hover:bg-muted"
                        }`}
                      >
                        {m.level}. {m.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-muted-foreground">Stresor Utama</span>
                      <select
                        value={stressor}
                        onChange={(e) => setStressor(e.target.value as typeof stressor)}
                        className="w-full rounded border bg-background px-2 py-1.5"
                      >
                        <option value="jurusan">Menentukan Jurusan</option>
                        <option value="akademik">Target Nilai / UTBK</option>
                        <option value="keluarga">Harapan Keluarga / Ortu</option>
                        <option value="biaya">Biaya Kuliah / KIP-K</option>
                        <option value="lainnya">Lainnya</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-muted-foreground">Keyakinan Diri (1–5)</span>
                      <select
                        value={efficacy}
                        onChange={(e) => setEfficacy(Number(e.target.value))}
                        className="w-full rounded border bg-background px-2 py-1.5"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>{n} / 5</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {TOPIK_AMAN.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setBookingTopic(bookingTopic === t ? "" : t)}
                        className={`rounded-full border px-2.5 py-1 ${
                          bookingTopic === t ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button type="submit" size="sm">Simpan ke Radar BK</Button>
                    {bkMsg && <span role="status" className="font-medium text-emerald-700">{bkMsg}</span>}
                  </div>
                </form>
              </Panel>
            </div>
          </>
        )}

        <Panel
          title="Alumni Inspiration Bridge — Rekam Jejak Nyata Lulusan SMA NU Kaplongan"
          description="Menyoroti keberhasilan alumni dari berbagai jalur (SNBP, SNBT, SPAN-PTKIN, Poltekkes, Kedinasan, PTS & Luar Negeri)."
        >
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
            <select
              value={filterJalurAlumni}
              onChange={(e) => setFilterJalurAlumni(e.target.value)}
              className="rounded border bg-background px-2 py-1"
            >
              <option value="Semua">Semua Jalur</option>
              <option value="Non-SNBP">Kisah Sukses Non-SNBP (SNBT / PTKIN / PTS / Dll)</option>
              <option value="SNBT">UTBK-SNBT</option>
              <option value="PTKIN">SPAN &amp; UM-PTKIN</option>
              <option value="Poltekkes">Poltekkes</option>
              <option value="Kedinasan">Kedinasan</option>
              <option value="PTS">PTS / Swasta</option>
            </select>
            {kodeRiasec && (
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={cocokRiasecAlumni}
                  onChange={(e) => setCocokRiasecAlumni(e.target.checked)}
                />
                Cocok dengan kode RIASEC saya ({kodeRiasec})
              </label>
            )}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            {alumniInspirasi.map((a, idx) => (
              <div key={`${a.nama}-${idx}`} className="rounded-lg border p-3 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-bold">{a.ptn}</span>
                  <Pill tone={a.jalur === "SNBP" ? "success" : "info"}>{a.jalur} {a.tahun}</Pill>
                </div>
                <p className="font-medium text-sm">{a.prodi}</p>
                <p className="text-muted-foreground">Alumni: {a.nama}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
