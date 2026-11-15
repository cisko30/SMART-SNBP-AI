// Berkas PDSS SPAN-PTKIN 2026 — format resmi (1 sheet, 5 semester berdampingan).
// Nilai diambil dari Nilai Murni (rapor, termasuk hasil import).
import * as XLSX from "xlsx";
import { SEMESTERS, type Semester } from "./data";
import { isMapelDipilih, siswaPeserta } from "./pemetaan";

export const KODE_JURUSAN_SPAN = "20216200001";
export const NAMA_JURUSAN_SPAN = "Umum (Umum)";
export const NAMA_JURUSAN_KKTP = "Umum (Reguler)";

/** 7 mapel wajib PDSS SPAN: [kode, nama template, mapel sumber di aplikasi]. */
export const MAPEL_SPAN: { kode: string; nama: string; sumber: string }[] = [
  { kode: "6528", nama: "Pendidikan Agama dan Budi Pekerti", sumber: "PAI" },
  { kode: "6529", nama: "Pendidikan Pancasila & Kewarganegaraan", sumber: "PPKn" },
  { kode: "6530", nama: "Bahasa Indonesia", sumber: "Bahasa Indonesia" },
  { kode: "6531", nama: "Matematika", sumber: "Matematika" },
  { kode: "6532", nama: "Bahasa Inggris", sumber: "Bahasa Inggris" },
  { kode: "6533", nama: "Pendidikan Jasmani, Olahraga, dan Kesehatan", sumber: "PJOK" },
  { kode: "6534", nama: "Sejarah Indonesia", sumber: "Sejarah" },
];

export const SEM_LABEL_SPAN: Record<Semester, string> = {
  1: "Kelas 10 Semester 1",
  2: "Kelas 10 Semester 2",
  3: "Kelas 11 Semester 1",
  4: "Kelas 11 Semester 2",
  5: "Kelas 12 Semester 1",
};

const bulat = (n: number | undefined) => (typeof n === "number" ? Math.round(n) : 0);

/** Mapel PDSS yang diceklis guru BK pada pemetaan SPAN. */
export function mapelSPANAktif() {
  return MAPEL_SPAN.filter((m) => isMapelDipilih("SPAN", "IPA", m.kode));
}

/** Peserta SPAN hasil pemetaan (default: semua siswa aktif / umum). */
export function siswaSPAN() {
  return siswaPeserta("SPAN");
}

export type BarisSPAN = {
  no: number;
  nisn: string;
  nama: string;
  /** per semester: { nilai: number[]; total: number } */
  sem: { nilai: number[]; total: number }[];
};

export function barisSPAN(): BarisSPAN[] {
  return siswaSPAN().map((s, i) => ({
    no: i + 1,
    nisn: s.nisn,
    nama: s.nama,
    sem: SEMESTERS.map((sem) => {
      const nilai = mapelSPANAktif().map((m) => bulat(s.nilai[sem]?.[m.sumber]));
      return { nilai, total: nilai.reduce((a, b) => a + b, 0) };
    }),
  }));
}

/** Cek nilai rapor yang kosong pada 7 mapel PDSS. */
export function cekKelengkapanSPAN() {
  const siswa = siswaSPAN();
  let kosong = 0;
  for (const s of siswa) {
    for (const sem of SEMESTERS) {
      for (const m of mapelSPANAktif()) {
        if (typeof s.nilai[sem]?.[m.sumber] !== "number") kosong += 1;
      }
    }
  }
  return {
    totalSiswa: siswa.length,
    mapel: mapelSPANAktif().length,
    selPerSiswa: mapelSPANAktif().length * SEMESTERS.length,
    kosong,
  };
}

function sheetPDSS() {
  const aoa: (string | number | null)[][] = [];
  const aktif = mapelSPANAktif();
  const kolomPerSem = aktif.length + 2; // + JM + TN

  const r1: (string | number | null)[] = ["KODE JURUSAN", null, KODE_JURUSAN_SPAN, NAMA_JURUSAN_SPAN];
  aoa.push(r1);

  const r2: (string | number | null)[] = ["No.", "NISN", "Nama Siswa"];
  const r3: (string | number | null)[] = [null, null, null];
  const r4: (string | number | null)[] = [null, null, null];
  SEMESTERS.forEach((sem, idx) => {
    r2.push(SEM_LABEL_SPAN[sem], ...Array(kolomPerSem - 1).fill(null));
    aktif.forEach((m) => {
      r3.push(m.kode);
      r4.push(m.nama);
    });
    r3.push(`JM${idx + 1}`, `TN${idx + 1}`);
    r4.push(
      `Jumlah Mata Pelajaran ${SEM_LABEL_SPAN[sem]}`,
      `Total Nilai Mapel ${SEM_LABEL_SPAN[sem]}`,
    );
  });
  aoa.push(r2, r3, r4);

  for (const b of barisSPAN()) {
    const row: (string | number | null)[] = [b.no, b.nisn, b.nama];
    b.sem.forEach((s) => row.push(...s.nilai, null, s.total));
    aoa.push(row);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const merges = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } },
    { s: { r: 0, c: 3 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 3, c: 0 } },
    { s: { r: 1, c: 1 }, e: { r: 3, c: 1 } },
    { s: { r: 1, c: 2 }, e: { r: 3, c: 2 } },
  ];
  SEMESTERS.forEach((_, idx) => {
    const start = 3 + idx * kolomPerSem;
    merges.push({ s: { r: 1, c: start }, e: { r: 1, c: start + kolomPerSem - 1 } });
  });
  ws["!merges"] = merges;
  ws["!cols"] = [{ wch: 5 }, { wch: 14 }, { wch: 28 }, ...Array(kolomPerSem * 5).fill({ wch: 11 })];
  return ws;
}

function sheetKKTP() {
  const aoa: (string | number | null)[][] = [
    ["Kode Mapel", "Mata Pelajaran", "Kode Jurusan", "Jurusan", "KKM"],
    [null, null, null, null, ...SEMESTERS.map((s) => SEM_LABEL_SPAN[s])],
  ];
  const catatan = [
    "CATATAN",
    "Kolom yang hanya boleh diubah adalah kolom nilai",
    "Selain Kolom nilai tidak boleh diubah",
  ];
  mapelSPANAktif().forEach((m, i) => {
    aoa.push([
      m.kode,
      m.nama,
      KODE_JURUSAN_SPAN,
      NAMA_JURUSAN_KKTP,
      ...SEMESTERS.map(() => 0),
      null,
      catatan[i] ?? null,
    ]);
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!merges"] = [
    { s: { r: 0, c: 4 }, e: { r: 0, c: 8 } },
    { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
    { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
    { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } },
    { s: { r: 0, c: 3 }, e: { r: 1, c: 3 } },
  ];
  ws["!cols"] = [{ wch: 12 }, { wch: 38 }, { wch: 16 }, { wch: 18 }, ...Array(5).fill({ wch: 18 })];
  return ws;
}

/** Unduh file Excel PDSS SPAN sesuai template resmi. */
export function unduhPDSSSPAN() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetPDSS(), "PDSS SPAN 2026");
  XLSX.utils.book_append_sheet(wb, sheetKKTP(), "KKTP SPAN");
  XLSX.writeFile(wb, "Olah_Nilai_PDSS_SPAN_2026.xlsx");
}
