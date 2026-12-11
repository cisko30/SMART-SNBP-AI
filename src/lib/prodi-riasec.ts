// Pengisian awal kodeRiasec prodi berdasarkan nama/rumpun (PRD v2.0 bagian 8.6).
// Hasil bersumber "otomatis" dan dapat dikoreksi Guru BK (sumber "manual").
// Urutan aturan penting: aturan yang lebih spesifik diletakkan lebih dulu.
const ATURAN: [RegExp, string][] = [
  [/pendidikan dokter|kedokteran gigi|kedokteran/i, "ISR"],
  [/farmasi|apoteker/i, "ICR"],
  [/keperawatan|kebidanan|ners/i, "SIR"],
  [/gizi|kesehatan masyarakat|kesmas/i, "SIC"],
  [/psikologi/i, "SIA"],
  [/bimbingan.*konseling|pgsd|paud|guru/i, "SAE"],
  [/pendidikan agama|pai\b|tarbiyah|pendidikan bahasa arab/i, "SAC"],
  [/pendidikan (matematika|fisika|kimia|biologi)/i, "SIC"],
  [/pendidikan/i, "SAE"],
  [/informatika|ilmu komputer|sistem informasi|teknologi informasi|data|rekayasa perangkat/i, "IRC"],
  [/statistika|aktuaria|matematika/i, "ICR"],
  [/fisika|kimia|biologi|astronomi|geofisika|meteorologi/i, "IRA"],
  [/arsitektur|perencanaan wilayah|planologi/i, "AIR"],
  [/teknik sipil|teknik mesin|teknik elektro|teknik industri|teknik kimia|teknik|mekatronika|otomotif/i, "RIC"],
  [/pertanian|agroteknologi|agribisnis|peternakan|perikanan|kehutanan|kelautan|ilmu tanah/i, "RIE"],
  [/desain|dkv|seni|musik|tari|film|televisi|kriya/i, "AER"],
  [/sastra|bahasa|linguistik/i, "ASI"],
  [/ilmu komunikasi|jurnalistik|hubungan masyarakat|komunikasi penyiaran/i, "EAS"],
  [/hukum|syariah|ahwal/i, "ESI"],
  [/hubungan internasional|ilmu politik|administrasi publik|ilmu pemerintahan/i, "ESI"],
  [/manajemen|bisnis|kewirausahaan|pariwisata|perhotelan/i, "ECS"],
  [/akuntansi|perpajakan|keuangan|perbankan|ekonomi syariah|administrasi/i, "CEI"],
  [/ekonomi pembangunan|ilmu ekonomi|ekonomi/i, "ECI"],
  [/sosiologi|antropologi|kesejahteraan sosial|pekerjaan sosial|sejarah|geografi/i, "SIA"],
  [/olahraga|kepelatihan|keolahragaan/i, "RSE"],
  [/perpustakaan|kearsipan/i, "CSA"],
];

const prodiRiasecCache = new Map<string, string | null>();

export function tebakKodeProdi(namaProdi: string): string | null {
  const hit = prodiRiasecCache.get(namaProdi);
  if (hit !== undefined) return hit;
  let result: string | null = null;
  for (const [re, kode] of ATURAN) {
    if (re.test(namaProdi)) {
      result = kode;
      break;
    }
  }
  prodiRiasecCache.set(namaProdi, result);
  return result;
}
