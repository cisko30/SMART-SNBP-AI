// ============================================================================
// Master Data Schema — SMART SNBP AI v3.0
// Koleksi Firestore untuk Longitudinal RIASEC, Psikotes, SNBT, Jalur Alternatif,
// Well-Being Check-In (Khusus BK), Parent Alignment, & Pembiayaan PTN.
// ============================================================================

export type KelasTingkat = "X" | "XI" | "XII";

// Collection: riasec_assessments/{docId}
export interface RiasecAssessment {
  id: string;
  siswaId: string;
  kelasTingkat: KelasTingkat;
  tahunPelajaran: string;
  scores: { R: number; I: number; A: number; S: number; E: number; C: number };
  top3Code: string; // e.g., "IAS"
  consistencyIndex: "High" | "Medium" | "Low";
  differentiationScore: number; // S_max - S_min
  stabilityStatus?: "Stable" | "Shifted" | "Baseline";
  completedAt: string; // ISO Date
}

// Collection: psikotes_records/{siswaId}
export interface PsikotesRecord {
  siswaId: string;
  iqCategory: string;
  iqScore?: number | null;
  dominantAptitudes: string[]; // Verbal, Numerik, Spasial, Abstrak, Klerikal
  learningStyle: "Visual" | "Auditori" | "Kinestetik" | "Campuran";
  institutionRecommendation: string;
  pdfAttachmentUrl?: string;
  updatedBy: string;
  updatedAt: string;
}

// Collection: monitoring_rooms/{roomId}
export interface MonitoringRoom {
  id: string;
  name: string;
  description: string;
  isPreset: boolean;
  visibility: "bk_only" | "walas_shared";
  createdBy: string;
  filterConfig: {
    eligibleStatus?: ("eligible" | "non_eligible" | "borderline" | "failed_snbp")[];
    kelas?: string[];
    riasecLetters?: ("R" | "I" | "A" | "S" | "E" | "C")[];
    maxCongruence?: number;
    targetPathways?: string[];
    financingStatus?: ("kipk" | "beasiswa" | "mandiri_rendah" | "mandiri_fleksibel")[];
    spStatus?: string[];
    careFlags?: ("high_stress" | "parent_gap" | "silent_struggle" | "first_gen")[];
  };
  createdAt: string;
}

// Collection: counseling_logs/{logId}
export interface CounselingLog {
  id: string;
  siswaId: string;
  roomId?: string;
  counselorId: string;
  stage: "belum_dipantau" | "dijadwalkan" | "dalam_pendampingan" | "butuh_ortu" | "tuntas";
  isSensitiveBkOnly: boolean; // If true, hidden from wali_kelas
  summary: string;
  actionPlan: string;
  nextFollowUpDate?: string;
  createdAt: string;
}

// Collection: snbt_strategy_plans/{siswaId}
export type SubtesSnbtKey = "PU" | "PPU" | "PBM" | "PK" | "LBI" | "LBE" | "PM";

export interface SnbtStrategyChoice {
  order: 1 | 2 | 3 | 4;
  prodiId: string;
  prodiNama?: string;
  ptnSingkatan?: string;
  jenjang: "S1" | "D4" | "D3";
  riasecCongruence: number; // 0-100%
  targetIrtScore: number;
  requiresPortfolio: boolean;
  acceptsKipk: boolean;
}

export interface SnbtStrategyPlan {
  siswaId: string;
  cohortGroup: "non_eligible_awal" | "transisi_gagal_snbp";
  choices: SnbtStrategyChoice[];
  isCompositionValid: boolean;
  prioritySubtests: SubtesSnbtKey[];
  sprintMode: "regular_12w" | "emergency_4w";
  completedHabits?: string[];
  completedMilestones?: string[];
  pusatUtbkPilihan?: string;
  utbkRegistrationStatus: "belum" | "akun_aktif" | "terdaftar" | "kartu_cetak";
  updatedAt: string;
}

// Collection: alternative_pathways/{siswaId}
export type AlternativePrimaryPath =
  | "SNBT"
  | "PTKIN"
  | "MANDIRI"
  | "VOKASI_KEDINASAN"
  | "PTS"
  | "KERJA_WIRAUSAHA"
  | "GAP_YEAR";

export interface AlternativePathway {
  siswaId: string;
  primaryPath: AlternativePrimaryPath;
  backupPath?: string;
  targetScholarships: string[];
  physicalChecklistOk?: boolean;
  readinessStatus: "belum_mulai" | "proses" | "terdaftar" | "diterima";
  careerNotes?: string;
  updatedAt: string;
}

// Collection: wellbeing_checkins/{docId} (Strict BK-Only Read)
export interface WellbeingCheckin {
  id: string;
  siswaId: string;
  moodLevel: 1 | 2 | 3 | 4; // 1: Butuh Bicara, 2: Lelah/Tertekan, 3: Bingung, 4: Siap & Tenang
  primaryStressor?: "akademik" | "keluarga" | "biaya" | "jurusan" | "lainnya";
  selfEfficacyScore: number; // 1-5
  requestedBookingTopic?: string;
  preferredDurationMin?: 15 | 30;
  bookingStatus?: "none" | "requested" | "scheduled" | "done";
  createdAt: string;
}

// Collection: parent_alignment/{siswaId}
export type ExpectationGapLevel = "aligned" | "moderate_gap" | "high_gap";

export interface ParentAlignment {
  siswaId: string;
  parentName?: string;
  parentExpectedPath: string;
  allowedRadius: "dalam_kota" | "jawa_barat" | "pulau_jawa" | "nasional";
  maxAffordableUkt: number;
  biggestConcern?: string;
  isFirstGenCollege: boolean;
  hasKipkEligibility: boolean;
  expectationGapLevel: ExpectationGapLevel;
  submittedAt: string;
}

// Collection: ptn_prodi_finance/{prodiId}
export type VerificationTier =
  | "sk_kampus_prodi"
  | "sk_kampus_klaster"
  | "ssbopt_kma_nasional"
  | "ikatan_dinas_apbn"
  | "manual_bk";

export type CampusStatusLabel =
  | "PTN-BH"
  | "PTN-BLU/Satker"
  | "PTKIN (Kemenag)"
  | "Politeknik Vokasi"
  | "Kedinasan (Ikatan Dinas APBN)";

export interface PtnProdiFinance {
  prodiId: string;
  uktMin: number;
  uktMax: number;
  ipiMandiriMin?: number;
  ipiMandiriMax?: number;
  acceptsKipk: boolean;
  estimatedMonthlyLivingCost: number;
  riasecProfile: string; // 3-letter Holland code for prodi
  lastSyncedAt: string;
  dataSource: string;
  golonganUktCount?: number;
  skRektorRef?: string;
  officialFeeUrl?: string;
  pddiktiSearchUrl?: string;
  kipkLivingCluster?: 1 | 2 | 3 | 4 | 5;
  kipkLivingAllowanceMonthly?: number;
  campusStatusLabel?: CampusStatusLabel;
  verificationTier?: VerificationTier;
  bktNote?: string;
}

// Collection: live_sync_staging/{id}
export interface LiveSyncStagingItem {
  id: string;
  prodiId: string;
  ptnSingkatan: string;
  prodiNama: string;
  kuotaBaru?: number;
  peminatBaru?: number;
  uktMinBaru?: number;
  uktMaxBaru?: number;
  ipiMandiriMinBaru?: number;
  ipiMandiriMaxBaru?: number;
  acceptsKipkBaru?: boolean;
  akreditasiBaru?: "Unggul" | "A" | "B";
  dataSource: string;
  skRektorRef?: string;
  stagedAt: string;
  status: "pending" | "approved" | "rejected";
}

export interface BeasiswaDynamicOverride {
  id: string;
  statusPendaftaran?: "dibuka" | "segera" | "tutup" | "pantau";
  estimasiJadwalBaru?: string;
  mulaiISO?: string;
  selesaiISO?: string;
  ringkasanManfaatBaru?: string;
  portalResmiUrlBaru?: string;
  catatanPembaruan?: string;
  sumberVerifikasi?: string;
  updatedBy?: string;
  updatedAt: string;
}

export interface LivePortalProbeResult {
  id: string;
  kind: "ukt" | "beasiswa";
  nama: string;
  portalUrl: string;
  reachable: boolean;
  httpStatus: number;
  finalUrl: string;
  pageTitle?: string;
  lastModified?: string;
  detectedYears: string[];
  statusHint: "dibuka" | "segera" | "tutup" | "aktif" | "tidak_terjangkau";
  detectedHints: string[];
  signature: string;
  checkedAt: string;
  errorNote?: string;
}

export interface LiveProbeCacheDoc {
  uktResults: Record<string, LivePortalProbeResult>;
  beasiswaResults: Record<string, LivePortalProbeResult>;
  lastAutoUktCheckAt?: string;
  lastAutoBeasiswaCheckAt?: string;
  autoIntervalHours: 0 | 12 | 24 | 72;
  updatedAt: string;
}

export type CareFlag = "high_stress" | "parent_gap" | "silent_struggle" | "first_gen";
