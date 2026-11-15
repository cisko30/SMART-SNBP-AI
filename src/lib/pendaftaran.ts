// Berkas pendaftaran jalur SNBP (PTN) & SPAN-PTKIN.
// Nilai diambil dari Nilai Murni (rapor, termasuk hasil import) dan Nilai TKA.
import { SEMESTERS, SISWA, type Jurusan, type Semester } from "./data";
import { downloadFile } from "./export";
import { getTKA, tkaMapelOf } from "./tka";
import { isMapelDipilih, siswaPeserta } from "./pemetaan";

export type Jalur = "SNBP" | "SPAN";

/** Label tingkat & semester sesuai template resmi (semester 1-5 rapor). */
export const SEMESTER_LABEL: Record<Semester, { tingkat: number; semester: number }> = {
  1: { tingkat: 10, semester: 1 },
  2: { tingkat: 10, semester: 2 },
  3: { tingkat: 11, semester: 1 },
  4: { tingkat: 11, semester: 2 },
  5: { tingkat: 12, semester: 1 },
};

export function labelSemester(sem: Semester) {
  const l = SEMESTER_LABEL[sem];
  return `Tingkat ${l.tingkat} Semester ${l.semester}`;
}

export const NAMA_JURUSAN_TEMPLATE: Record<Jurusan, string> = {
  IPA: "MIPA",
  IPS: "Ilmu Pengetahuan Sosial",
};

/** Kolom template: [nama kolom pada file, mapel sumber di aplikasi]. */
const KOLOM: Record<Jurusan, [string, string][]> = {
  IPA: [
    ["Keterampilan/Bahasa Asing", "Bahasa Arab"],
    ["Matematika (Peminatan)", "Matematika"],
    ["Fisika", "Fisika"],
    ["Pendidikan Jasmani, Olahraga dan Kesehatan*", "PJOK"],
    ["Bahasa Indonesia*", "Bahasa Indonesia"],
    ["Bahasa Inggris*", "Bahasa Inggris"],
    ["Biologi", "Biologi"],
    ["Kimia", "Kimia"],
    ["Matematika*", "Matematika"],
    ["Pendidikan Agama*", "PAI"],
    ["Pendidikan Kewarganegaraan*", "PPKn"],
    ["Sejarah", "Sejarah"],
    ["Seni Budaya*", "Seni Budaya"],
  ],
  IPS: [
    ["Sejarah (Peminatan)", "Sejarah"],
    ["Keterampilan/Bahasa Asing", "Bahasa Arab"],
    ["Pendidikan Jasmani, Olahraga dan Kesehatan*", "PJOK"],
    ["Bahasa Indonesia*", "Bahasa Indonesia"],
    ["Bahasa Inggris*", "Bahasa Inggris"],
    ["Ekonomi", "Ekonomi"],
    ["Geografi", "Geografi"],
    ["Matematika*", "Matematika"],
    ["Pendidikan Agama*", "PAI"],
    ["Pendidikan Kewarganegaraan*", "PPKn"],
    ["Sejarah", "Sejarah"],
    ["Seni Budaya*", "Seni Budaya"],
  ],
};

/** Semua kolom mapel yang tersedia pada template (sebelum pemetaan). */
export function kolomTersedia(jurusan: Jurusan) {
  return KOLOM[jurusan].map(([label]) => label);
}

/** Pasangan kolom yang diceklis guru BK pada pemetaan SNBP. */
function kolomAktif(jurusan: Jurusan): [string, string][] {
  return KOLOM[jurusan].filter(([label]) => isMapelDipilih("SNBP", jurusan, label));
}

export function kolomTemplate(jurusan: Jurusan) {
  return kolomAktif(jurusan).map(([label]) => label);
}

/** Siswa peserta SNBP hasil pemetaan (default: siswa Eligible). */
export function siswaJurusan(jurusan: Jurusan) {
  return siswaPeserta("SNBP", jurusan);
}

/** Seluruh siswa aktif pada jurusan (kandidat, sebelum pemetaan). */
export function siswaKandidat(jurusan: Jurusan) {
  return SISWA.filter((s) => s.jurusan === jurusan && s.aktif);
}

const bulat = (n: number | undefined) => (typeof n === "number" ? String(Math.round(n)) : "0");

/** Baris nilai rapor satu semester untuk satu jurusan. */
export function barisNilai(jurusan: Jurusan, sem: Semester) {
  return siswaJurusan(jurusan).map((s) => ({
    nisn: s.nisn,
    nama: s.nama,
    nilai: kolomAktif(jurusan).map(([, mapel]) => bulat(s.nilai[sem]?.[mapel])),
  }));
}

const CATATAN =
  "Nilai dari mata pelajaran tidak boleh dikosongkan. Jika terdapat nilai kosong maka harus diisi dengan nilai 0";

export function buatCSVNilai(jurusan: Jurusan, sem: Semester) {
  const l = SEMESTER_LABEL[sem];
  const kolom = kolomTemplate(jurusan);
  const judul = `Jurusan ${NAMA_JURUSAN_TEMPLATE[jurusan]} Studi Reguler Tingkat ${l.tingkat} Semester ${l.semester}`;
  const pad = ";".repeat(kolom.length - 1);
  const lines = [
    `${judul};${CATATAN}${pad}`,
    ["NISN Siswa", ...kolom].join(";"),
    ...barisNilai(jurusan, sem).map((r) => [r.nisn, ...r.nilai].join(";")),
  ];
  return lines.join("\n");
}

export function unduhCSVNilai(jalur: Jalur, jurusan: Jurusan, sem: Semester) {
  const l = SEMESTER_LABEL[sem];
  downloadFile(
    `${jalur.toLowerCase()}-nilai-${jurusan.toLowerCase()}-R-${l.tingkat}-${l.semester}.csv`,
    buatCSVNilai(jurusan, sem),
    "text/csv;charset=utf-8",
  );
}

export function unduhSemuaSemester(jalur: Jalur, jurusan: Jurusan) {
  SEMESTERS.forEach((sem) => unduhCSVNilai(jalur, jurusan, sem));
}

// ---------- Berkas nilai TKA ----------
export function barisTKA(jurusan: Jurusan) {
  const mapels = tkaMapelOf(jurusan);
  return siswaJurusan(jurusan).map((s) => {
    const row = getTKA(s.id);
    return {
      nisn: s.nisn,
      nama: s.nama,
      nilai: mapels.map((m) => (typeof row[m] === "number" ? String(row[m]) : "0")),
    };
  });
}

export function buatCSVTKA(jurusan: Jurusan) {
  const mapels = tkaMapelOf(jurusan);
  if (!mapels.length) return "";
  const pad = ";".repeat(Math.max(mapels.length - 1, 0));
  const lines = [
    `Nilai TKA Jurusan ${NAMA_JURUSAN_TEMPLATE[jurusan]} Studi Reguler;${CATATAN}${pad}`,
    ["NISN Siswa", ...mapels].join(";"),
    ...barisTKA(jurusan).map((r) => [r.nisn, ...r.nilai].join(";")),
  ];
  return lines.join("\n");
}

export function unduhCSVTKA(jalur: Jalur, jurusan: Jurusan) {
  const isi = buatCSVTKA(jurusan);
  if (!isi) return false;
  downloadFile(
    `${jalur.toLowerCase()}-nilai-tka-${jurusan.toLowerCase()}.csv`,
    isi,
    "text/csv;charset=utf-8",
  );
  return true;
}

/** Cek kelengkapan berkas: nilai rapor kosong & TKA kosong. */
export function cekKelengkapan(jurusan: Jurusan) {
  const siswa = siswaJurusan(jurusan);
  const mapels = tkaMapelOf(jurusan);
  let raporKosong = 0;
  let tkaKosong = 0;
  for (const s of siswa) {
    for (const sem of SEMESTERS) {
      for (const [, mapel] of kolomAktif(jurusan)) {
        if (typeof s.nilai[sem]?.[mapel] !== "number") raporKosong += 1;
      }
    }
    const row = getTKA(s.id);
    tkaKosong += mapels.filter((m) => typeof row[m] !== "number").length;
  }
  return { totalSiswa: siswa.length, raporKosong, tkaKosong, mapelTKA: mapels.length };
}
