// Script CLI Migrasi Database Lengkap ke Firebase Cloud Firestore
// Jalankan: node scripts/migrate_to_firebase.mjs [--input colab_database/SMART_SNBP_Database_Full.json]

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { initializeApp } from "firebase/app";
import { doc, getFirestore, writeBatch } from "firebase/firestore";

function loadEnvFiles() {
  for (const name of [".env", ".env.local"]) {
    const filePath = path.resolve(process.cwd(), name);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, "utf-8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key] && val) {
        process.env[key] = val;
      }
    }
  }
}

function stripUndefined(value) {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out;
  }
  return value;
}

async function commitBatches(db, ops) {
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const fn of ops.slice(i, i + CHUNK)) {
      fn(batch);
    }
    await batch.commit();
  }
}

async function main() {
  loadEnvFiles();

  const apiKey = process.env.VITE_FIREBASE_API_KEY || "";
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || "";
  if (!apiKey || !projectId) {
    console.error(
      "❌ VITE_FIREBASE_API_KEY dan VITE_FIREBASE_PROJECT_ID belum diatur di .env atau environment.",
    );
    console.error("   Salin .env.example menjadi .env lalu isi kredensial Firebase Web App Anda.");
    process.exit(1);
  }

  const argIdx = process.argv.indexOf("--input");
  const inputPath =
    argIdx >= 0 && process.argv[argIdx + 1]
      ? path.resolve(process.cwd(), process.argv[argIdx + 1])
      : path.resolve(process.cwd(), "colab_database/SMART_SNBP_Database_Full.json");

  if (!fs.existsSync(inputPath)) {
    console.error(`❌ File sumber tidak ditemukan: ${inputPath}`);
    process.exit(1);
  }

  const fullJson = JSON.parse(fs.readFileSync(inputPath, "utf-8"));
  const compactProdiPath = path.resolve(process.cwd(), "src/data/snpmb-prodi-compact.json");
  const compactProdi =
    fullJson.prodi_compact ||
    (fs.existsSync(compactProdiPath)
      ? JSON.parse(fs.readFileSync(compactProdiPath, "utf-8"))
      : null);

  const firebaseConfig = {
    apiKey,
    authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
    messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
    appId: process.env.VITE_FIREBASE_APP_ID || undefined,
    databaseURL: process.env.VITE_FIREBASE_DATABASE_URL || undefined,
  };

  console.log(`=== MIGRASI DATABASE SMART-SNBP-AI KE FIREBASE (${projectId}) ===`);
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const now = new Date().toISOString();

  const ops = [];
  const siswaList = Array.isArray(fullJson.siswa) ? fullJson.siswa : [];
  const deletedSet = new Set(Array.isArray(fullJson.deleted_siswa) ? fullJson.deleted_siswa : []);

  for (const s of siswaList) {
    ops.push((b) =>
      b.set(
        doc(db, "siswa", s.id),
        stripUndefined({
          ...s,
          deleted: Boolean(s.deleted || deletedSet.has(s.id)),
          updatedAt: now,
        }),
      ),
    );
  }

  const profilDefault = fullJson.profil_sekolah || {
    yayasan: "Yayasan Darul Ma'arif Kaplongan",
    nama: fullJson.sekolah || "SMA NU Kaplongan",
    npsn: "20216200",
    nss: "302021207010",
    akreditasi: "A",
    skAkreditasi: "555/BAN-SM/SK/2023",
    logoUrl: "/logo-smanu.jpg",
    alamat: "Jl. Raya Kaplongan No. 28",
    kelurahan: "Kaplongan",
    kecamatan: "Karangampel",
    kabupaten: "Indramayu",
    provinsi: "Jawa Barat",
    kodePos: "45283",
    telepon: "(0234) 351419",
    email: "smanukaplongan@gmail.com",
    website: "https://smanukaplongan.sch.id",
    kepalaSekolah: "Ade Reza Muhammad,Lc",
    nipKepalaSekolah: "",
    guruBK: "Fatimah",
    nipGuruBK: "",
    tahunPelajaran: fullJson.tahun_pelajaran || "2026/2027",
    semester: "Ganjil",
    kuotaSnbpPersen: 40,
    kotaTandaTangan: "Indramayu",
    daftarWaliKelas: [
      { kelas: "XII IPA 1", nama: "Fauzi Nurul Ismi, S.Pd", nip: "-" },
      { kelas: "XII IPA 3", nama: "Aniq", nip: "-" },
      { kelas: "XII IPS 2", nama: "Jahidin.S.Hum", nip: "-" },
      { kelas: "XII IPS 4", nama: "Azizah", nip: "-" },
    ],
  };

  ops.push((b) =>
    b.set(
      doc(db, "config", "profil_sekolah"),
      stripUndefined({ ...profilDefault, updatedAt: now }),
    ),
  );

  ops.push((b) =>
    b.set(
      doc(db, "app_state", "nilai_override"),
      stripUndefined({ override: fullJson.nilai_override ?? {}, updatedAt: now }),
    ),
  );

  const defaultMapelTka = {
    IPA: ["Matematika Tingkat Lanjut", "Fisika", "Kimia", "Biologi"],
    IPS: ["Sosiologi", "Ekonomi", "Geografi", "Sejarah Tingkat Lanjut"],
  };
  let tkaPayload = fullJson.tka;
  if (!tkaPayload) {
    const nilaiTka = {};
    for (const s of siswaList) {
      const mapels = defaultMapelTka[s.jurusan] ?? [];
      if (!mapels.length) continue;
      const skor = {};
      for (const mpl of mapels) {
        const dasar = s.nilai?.[4]?.[mpl] ?? s.nilai?.[3]?.[mpl] ?? 83;
        skor[mpl] = Math.min(100, Math.max(68, Math.round(dasar * 10) / 10));
      }
      nilaiTka[s.id] = skor;
    }
    tkaPayload = { mapel: defaultMapelTka, nilai: nilaiTka };
  }
  ops.push((b) =>
    b.set(doc(db, "app_state", "tka"), stripUndefined({ ...tkaPayload, updatedAt: now })),
  );

  const pemetaanDefault = fullJson.pemetaan || {
    mapel: { SNBP: {}, SPAN: {} },
    peserta: { SNBP: null, SPAN: null },
  };
  ops.push((b) =>
    b.set(doc(db, "app_state", "pemetaan"), stripUndefined({ ...pemetaanDefault, updatedAt: now })),
  );

  ops.push((b) =>
    b.set(
      doc(db, "app_state", "student_passwords"),
      stripUndefined({ passwords: fullJson.student_passwords ?? {}, updatedAt: now }),
    ),
  );

  if (fullJson.tryout && typeof fullJson.tryout === "object") {
    for (const [siswaId, items] of Object.entries(fullJson.tryout)) {
      ops.push((b) =>
        b.set(doc(db, "tryout", siswaId), stripUndefined({ siswaId, items, updatedAt: now })),
      );
    }
  }

  if (Array.isArray(fullJson.alumni)) {
    ops.push((b) =>
      b.set(
        doc(db, "master_data", "alumni_bundle"),
        stripUndefined({ items: fullJson.alumni, updatedAt: now }),
      ),
    );
  }

  if (Array.isArray(fullJson.ptn)) {
    ops.push((b) =>
      b.set(
        doc(db, "master_data", "ptn_bundle"),
        stripUndefined({ items: fullJson.ptn, updatedAt: now }),
      ),
    );
  }

  if (compactProdi) {
    ops.push((b) =>
      b.set(
        doc(db, "master_data", "prodi_bundle"),
        stripUndefined({
          compactJson: JSON.stringify(compactProdi),
          totalProdi: Array.isArray(compactProdi.p) ? compactProdi.p.length : 0,
          updatedAt: now,
        }),
      ),
    );
  }

  ops.push((b) =>
    b.set(
      doc(db, "app_state", "meta"),
      stripUndefined({
        schemaVersion: 1,
        app: "SMART-SNBP-AI",
        school: fullJson.sekolah || "SMA NU Kaplongan",
        totalSiswa: siswaList.length,
        seededAt: now,
        updatedAt: now,
      }),
    ),
  );

  await commitBatches(db, ops);
  console.log(`✅ Migrasi selesai! ${ops.length} dokumen berhasil diunggah ke Firebase Firestore.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Migrasi Firebase gagal:", err);
  process.exit(1);
});
