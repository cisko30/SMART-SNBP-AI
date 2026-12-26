import { describe, expect, it } from "vitest";
import { ROLE_CONFIG } from "../auth";
import { SISWA } from "../data";
import { getContohPertanyaanBK, getSambutanKonselorBK, jawabKonselorBK } from "../konselor-bk";

describe("AI Guru BK Pengganti (konselor-bk)", () => {
  const sampleSiswa = SISWA[0];
  const peerSiswa = SISWA[1];

  it("memberikan akses rute /asisten ke seluruh peran termasuk siswa dan menyajikan prompt sesuai peran", () => {
    expect(ROLE_CONFIG.siswa.menuDiizinkan).toContain("/asisten");
    expect(ROLE_CONFIG.admin_bk.menuDiizinkan).toContain("/asisten");
    expect(ROLE_CONFIG.wali_kelas.menuDiizinkan).toContain("/asisten");

    const contohSiswa = getContohPertanyaanBK("siswa");
    const contohBK = getContohPertanyaanBK("admin_bk");
    expect(contohSiswa.some((c) => /saya/i.test(c))).toBe(true);
    expect(contohSiswa.some((c) => /ranking/i.test(c))).toBe(false);
    expect(contohBK.some((c) => /early warning|prioritas/i.test(c))).toBe(true);

    const sapaanSiswa = getSambutanKonselorBK({ role: "siswa", namaUser: sampleSiswa.nama });
    expect(sapaanSiswa).toContain("Guru BK Pengganti");
    expect(sapaanSiswa).not.toContain("Halo Bu/Pak Guru BK");
  });

  it("menjaga privasi siswa: menolak permintaan nilai teman dan menyembunyikan status eligible saat belum diumumkan", () => {
    const peerRes = jawabKonselorBK({
      pertanyaan: `Tolong cek nilai dan ranking ${peerSiswa.nama}`,
      role: "siswa",
      siswaId: sampleSiswa.id,
      showEligible: false,
    });
    expect(peerRes.teks).toMatch(/kerahasiaan Bimbingan Konseling/i);

    const selfHidden = jawabKonselorBK({
      pertanyaan: "Evaluasi nilai rapor, TKA, dan peluang PTN saya saat ini",
      role: "siswa",
      siswaId: sampleSiswa.id,
      showEligible: false,
    });
    expect(selfHidden.teks).toContain("Menunggu Pengumuman Resmi Guru BK");
    expect(selfHidden.teks).toContain("Validasi TKA");
    expect(selfHidden.rows?.length ?? 0).toBeGreaterThan(0);

    const selfVisible = jawabKonselorBK({
      pertanyaan: "Evaluasi nilai rapor saya",
      role: "siswa",
      siswaId: sampleSiswa.id,
      showEligible: true,
    });
    expect(selfVisible.teks).toContain("Ranking Sekolah #");
  });

  it("memberikan pendampingan empatik & opsi booking Guru BK saat siswa cemas/stres atau beda pendapat dengan orang tua", () => {
    const distress = jawabKonselorBK({
      pertanyaan: "Saya merasa cemas dan sulit fokus belajar menghadapi UTBK",
      role: "siswa",
      siswaId: sampleSiswa.id,
    });
    expect(distress.tawarkanBookingBK).toBe(true);
    expect(distress.bookingTopicDefault).toBe("Susah Fokus Belajar");
    expect(distress.aksi?.some((a) => a.to === "/student-care")).toBe(true);

    const parentConflict = jawabKonselorBK({
      pertanyaan: "Saya berbeda pendapat dengan orang tua soal pilihan jurusan",
      role: "siswa",
      siswaId: sampleSiswa.id,
    });
    expect(parentConflict.tawarkanBookingBK).toBe(true);
    expect(parentConflict.aksi?.some((a) => a.to === "/parent-align")).toBe(true);
  });

  it("menjelaskan aturan SP 1 vs SP 2/3, KIP-Kuliah DTSEN Desil 1-4, jadwal aktif, & regulasi SNPMB 2027", () => {
    const spRes = jawabKonselorBK({
      pertanyaan: "Bagaimana kebijakan SP 1 vs SP 2/3 untuk kuota SNBP?",
      role: "admin_bk",
    });
    expect(spRes.teks).toContain("SP 1");
    expect(spRes.teks).toContain("SP 2 & SP 3");

    const kipRes = jawabKonselorBK({
      pertanyaan: "Info KIP-Kuliah DTSEN dan estimasi UKT UGM",
      role: "siswa",
      siswaId: sampleSiswa.id,
    });
    expect(kipRes.teks).toContain("DTSEN Desil 1–4");
    expect(kipRes.rows?.some((r) => r.nilai.includes("UKT"))).toBe(true);

    const jadRes = jawabKonselorBK({
      pertanyaan: "Jadwal pendaftaran PTN dan PTS terdekat",
      role: "siswa",
      siswaId: sampleSiswa.id,
    });
    expect(jadRes.rows?.length ?? 0).toBeGreaterThan(0);
    expect(jadRes.aksi?.some((a) => a.to === "/jadwal")).toBe(true);
  });

  it("mendukung konteks multi-turn siswa untuk Guru BK termasuk pembuatan draf pesan WA orang tua", () => {
    const turn1 = jawabKonselorBK({
      pertanyaan: `Evaluasi lengkap ${sampleSiswa.nama}`,
      role: "admin_bk",
      showEligible: true,
    });
    expect(turn1.aktifSiswaId).toBe(sampleSiswa.id);
    expect(turn1.teks).toContain(sampleSiswa.nama);

    const turn2 = jawabKonselorBK({
      pertanyaan: "Buatkan draf pesan WA panggilan konseling untuk orang tuanya",
      role: "admin_bk",
      aktifSiswaId: turn1.aktifSiswaId,
    });
    expect(turn2.teks).toContain(sampleSiswa.nama);
    expect(turn2.teks).toContain("Assalamu'alaikum");
  });
});
