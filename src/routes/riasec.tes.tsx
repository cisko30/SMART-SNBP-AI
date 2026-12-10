// /riasec/tes — siswa mengerjakan tes minat RIASEC (PRD 8.8).
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { acakButir, SKALA_LIKERT, VERSI_INSTRUMEN_AKTIF } from "@/lib/riasec-items";
import { hitungSkor, cekKualitas, NAMA_TIPE, type HasilRiasec, type Tipe } from "@/lib/riasec";
import { dengarSesi, dengarHasilSiswa, simpanHasilRiasec, type RiasecSesi, type RiasecHasilDoc } from "@/lib/riasec-firestore";
import { usePenggunaAktif } from "@/lib/adapter-v1";
import { RadarRiasec } from "@/components/riasec/RadarRiasec";

export const Route = createFileRoute("/riasec/tes")({ component: HalamanTes });

const PER_HALAMAN = 10;
const CONTOH_PRODI: Record<Tipe, string[]> = {
  R: ["Teknik Mesin", "Teknik Sipil", "Agroteknologi", "Teknik Elektro", "Kehutanan"],
  I: ["Pendidikan Dokter", "Farmasi", "Informatika", "Statistika", "Biologi"],
  A: ["Desain Komunikasi Visual", "Arsitektur", "Sastra Inggris", "Seni Rupa", "Film & Televisi"],
  S: ["Pendidikan Guru SD", "Keperawatan", "Psikologi", "Kesejahteraan Sosial", "Pendidikan Agama Islam"],
  E: ["Manajemen", "Ilmu Hukum", "Ilmu Komunikasi", "Hubungan Internasional", "Kewirausahaan"],
  C: ["Akuntansi", "Perpajakan", "Perbankan Syariah", "Administrasi Bisnis", "Ilmu Perpustakaan"],
};

function HalamanTes() {
  const user = usePenggunaAktif();
  const [sesi, setSesi] = useState<RiasecSesi[]>([]);
  const [riwayat, setRiwayat] = useState<RiasecHasilDoc[]>([]);
  useEffect(() => dengarSesi(setSesi), []);
  useEffect(() => (user?.siswaId ? dengarHasilSiswa(user.siswaId, setRiwayat) : undefined), [user?.siswaId]);

  if (!user || (user.peran !== "siswa" && user.peran !== "admin_bk")) {
    return (
      <AppShell>
        <p className="p-6">Halaman ini khusus siswa (atau pratinjau Guru BK).</p>
      </AppShell>
    );
  }
  if (user.peran === "siswa" && !user.siswaId) {
    return (
      <AppShell>
        <p className="p-6">Identitas siswa tidak ditemukan.</p>
      </AppShell>
    );
  }

  const now = Date.now();
  const aktif = sesi.find((s) => s.aktif && s.tingkat === user.tingkat && (s.rombel.length === 0 || s.rombel.includes(user.rombel ?? ""))
    && s.dibuka.toMillis() <= now && s.ditutup.toMillis() >= now);
  const sudahDiSesi = aktif && riwayat.some((h) => h.sesiId === aktif.id && !h.flagTesUlang);
  const terakhir = riwayat.filter((h) => !h.flagTesUlang).at(-1);

  return (
    <AppShell>
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Tes Minat Karir (RIASEC)</h1>
        <p className="text-sm text-muted-foreground">Tidak ada jawaban benar atau salah. Pilih sesuai seberapa kamu menyukai kegiatan tersebut, bukan seberapa pandai kamu melakukannya.</p>
      </header>
      {user.peran === "admin_bk" ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          Mode pratinjau Guru BK: Siswa mengerjakan 60 butir pertanyaan RIASEC dengan simpan otomatis jawaban ke perangkat bila jaringan terputus. Untuk membuka sesi kelas, buka menu <strong>Profil Minat</strong>.
        </div>
      ) : aktif && !sudahDiSesi && user.siswaId ? (
        <FormTes siswaId={user.siswaId} sesi={aktif} tingkat={user.tingkat ?? "XII"} />
      ) : terakhir ? (
        <HasilTampil hasil={{ ...hitungUlang(terakhir) }} tanggal={terakhir.tanggal.toDate()} riwayat={riwayat} />
      ) : (
        <p className="rounded-lg border p-4 text-sm">Belum ada sesi tes yang dibuka untuk kelasmu. Guru BK akan memberi tahu jadwalnya.</p>
      )}
    </div>
    </AppShell>
  );
}

function hitungUlang(h: RiasecHasilDoc): HasilRiasec {
  return { skor: h.skor, skorMentah: h.skorMentah, kode: h.kode, diferensiasi: h.diferensiasi, konsistensi: h.konsistensi,
    profilDatar: h.diferensiasi < 20, seimbang: [] };
}

function FormTes({ siswaId, sesi, tingkat }: { siswaId: string; sesi: RiasecSesi; tingkat: "X" | "XI" | "XII" }) {
  const kunci = `riasec-draft:${siswaId}:${sesi.id}`;
  const butir = useMemo(() => acakButir(siswaId), [siswaId]);
  const [jawaban, setJawaban] = useState<Record<string, number>>({});
  const [hal, setHal] = useState(0);
  const [kirim, setKirim] = useState<"idle" | "proses" | "gagal">("idle");
  const mulai = useRef<number>(Date.now());

  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(kunci) ?? "null");
      if (d) { setJawaban(d.jawaban ?? {}); setHal(d.hal ?? 0); mulai.current = d.mulai ?? Date.now(); }
    } catch { /* draft rusak diabaikan */ }
  }, [kunci]);
  useEffect(() => {
    try { localStorage.setItem(kunci, JSON.stringify({ jawaban, hal, mulai: mulai.current })); } catch { /* penyimpanan penuh */ }
  }, [jawaban, hal, kunci]);

  const total = butir.length, terjawab = Object.keys(jawaban).length;
  const halaman = butir.slice(hal * PER_HALAMAN, (hal + 1) * PER_HALAMAN);
  const halLengkap = halaman.every((b) => jawaban[b.id]);
  const terakhir = (hal + 1) * PER_HALAMAN >= total;

  async function selesai() {
    setKirim("proses");
    try {
      const durasiDetik = Math.round((Date.now() - mulai.current) / 1000);
      const h = hitungSkor(jawaban);
      const qc = cekKualitas(jawaban, durasiDetik);
      await simpanHasilRiasec({
        siswaId, sesiId: sesi.id ?? null, tingkat, jawaban, skorMentah: h.skorMentah, skor: h.skor, kode: h.kode,
        diferensiasi: h.diferensiasi, konsistensi: h.konsistensi, durasiDetik, flagTesUlang: qc.perluTesUlang,
        sumber: "aplikasi", versiInstrumen: VERSI_INSTRUMEN_AKTIF,
      });
      localStorage.removeItem(kunci);
    } catch { setKirim("gagal"); }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div className="flex justify-between text-xs text-muted-foreground"><span>Bagian {hal + 1} dari {Math.ceil(total / PER_HALAMAN)}</span><span>{terjawab}/{total} terjawab</span></div>
        <div className="h-2 overflow-hidden rounded bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${(terjawab / total) * 100}%` }} /></div>
      </div>
      <ol className="space-y-3" start={hal * PER_HALAMAN + 1}>
        {halaman.map((b, i) => (
          <li key={b.id} className="rounded-lg border p-3">
            <p className="mb-2 text-sm font-medium">{hal * PER_HALAMAN + i + 1}. {b.teks}</p>
            <div role="radiogroup" aria-label={b.teks} className="grid grid-cols-5 gap-1">
              {SKALA_LIKERT.map((s) => (
                <button key={s.nilai} type="button" role="radio" aria-checked={jawaban[b.id] === s.nilai}
                  onClick={() => setJawaban((j) => ({ ...j, [b.id]: s.nilai }))}
                  className={`rounded-md border px-1 py-2 text-[11px] leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    jawaban[b.id] === s.nilai ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                  <span className="block text-base font-semibold">{s.nilai}</span>{s.label}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={hal === 0} onClick={() => setHal((h) => h - 1)} className="rounded-md border px-4 py-2 text-sm disabled:opacity-40">Sebelumnya</button>
        {!terakhir ? (
          <button type="button" disabled={!halLengkap} onClick={() => { setHal((h) => h + 1); window.scrollTo({ top: 0 }); }}
            className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-40">Lanjut</button>
        ) : (
          <button type="button" disabled={terjawab < total || kirim === "proses"} onClick={selesai}
            className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-40">{kirim === "proses" ? "Menyimpan…" : "Kirim jawaban"}</button>
        )}
      </div>
      {kirim === "gagal" && <p className="text-sm text-destructive">Jawaban belum terkirim karena koneksi bermasalah. Jawabanmu tetap tersimpan di perangkat ini; tekan Kirim jawaban lagi.</p>}
    </div>
  );
}

function HasilTampil({ hasil, tanggal, riwayat }: { hasil: HasilRiasec; tanggal: Date; riwayat: RiasecHasilDoc[] }) {
  const huruf = hasil.kode.split("") as Tipe[];
  const sebelumnya = riwayat.filter((h) => !h.flagTesUlang).slice(0, -1);
  return (
    <div className="space-y-5">
      <section className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">Hasil tes {tanggal.toLocaleDateString("id-ID", { dateStyle: "long" })}</p>
        <p className="mt-1 text-4xl font-bold tracking-wide">{hasil.kode}</p>
        <p className="text-sm">{huruf.map((t) => NAMA_TIPE[t].nama).join(" – ")}</p>
        <RadarRiasec seri={[{ nama: "Skor kamu", skor: hasil.skor }]} />
        {hasil.profilDatar && <p className="rounded-md bg-muted p-3 text-sm">Minatmu masih tersebar merata. Itu wajar; ngobrol dengan Guru BK bisa membantu menemukan arah yang paling cocok.</p>}
      </section>
      <section className="space-y-3">
        {huruf.map((t) => (
          <div key={t} className="rounded-lg border p-3">
            <p className="font-medium">{t} · {NAMA_TIPE[t].nama}</p>
            <p className="text-sm text-muted-foreground">{NAMA_TIPE[t].ringkas}</p>
            <p className="mt-1 text-sm">Contoh prodi: {CONTOH_PRODI[t].join(", ")}</p>
          </div>
        ))}
      </section>
      {sebelumnya.length > 0 && (
        <p className="text-sm text-muted-foreground">Riwayat: {sebelumnya.map((h) => `kelas ${h.tingkat}: ${h.kode}`).join(" · ")}</p>
      )}
      <p className="text-xs text-muted-foreground">Hasil ini adalah gambaran minatmu saat ini, bukan vonis. Gunakan sebagai bahan diskusi dengan Guru BK dan orang tua.</p>
    </div>
  );
}
