import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  CloudUpload,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { Panel, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  clearRuntimeFirebaseConfig,
  getFirebaseProjectInfo,
  parseFirebaseConfigInput,
  saveRuntimeFirebaseConfig,
} from "@/lib/firebase";
import {
  auditFirestoreCollections,
  ensureFirebaseActive,
  getSyncStatus,
  reinitFirebaseSync,
  seedAllToFirebase,
  subscribeSyncStatus,
  testFirebaseConnection,
  type CollectionHealthItem,
  type SyncInfo,
} from "@/lib/firebase-sync";
import {
  GOOGLE_APPS_SCRIPT_DRIVE_BACKUP,
  downloadColabExcelBackup,
  downloadColabJsonBackup,
  parseAndRestoreBackupJson,
  sendBackupToGoogleDriveWebhook,
} from "@/lib/backup";
import {
  ALUMNI,
  PRODI_LIST,
  PTN_LIST,
  getAllSiswaMaster,
  getDeletedSiswaIds,
  saveProfilSekolahAsync,
  useProfilSekolah,
} from "@/lib/data";

export function FirebaseBackupPanel() {
  const profil = useProfilSekolah();
  const [syncInfo, setSyncInfo] = useState<SyncInfo>(() => getSyncStatus());
  const [projectInfo, setProjectInfo] = useState(() => getFirebaseProjectInfo());

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "info";
    text: string;
    linkUrl?: string;
  } | null>(null);
  const [auditItems, setAuditItems] = useState<CollectionHealthItem[] | null>(null);

  const handleReconnect = async () => {
    setBusyAction("reconnect");
    setFeedback(null);
    try {
      const ok = await ensureFirebaseActive(true);
      setFeedback({
        tone: ok ? "success" : "error",
        text: ok
          ? "Koneksi Firebase Realtime aktif kembali dan listener disegarkan."
          : "Gagal mengaktifkan kembali koneksi Firebase. Periksa jaringan atau konfigurasi project.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAuditCollections = async () => {
    setBusyAction("audit");
    setFeedback(null);
    try {
      const items = await auditFirestoreCollections();
      setAuditItems(items);
      const nonNative = items.filter((item) => !item.ok);
      setFeedback({
        tone: nonNative.length === 0 ? "success" : "info",
        text:
          nonNative.length === 0
            ? `Semua ${items.length} koleksi Firestore (v1/v2/v3) terhubung langsung.`
            : `${items.length - nonNative.length}/${items.length} koleksi native aktif; ${nonNative.length} koleksi memakai jalur mirror aman di master_data.`,
      });
    } catch (error) {
      setFeedback({
        tone: "error",
        text: error instanceof Error ? error.message : "Gagal memeriksa status koleksi Firestore.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  // Konfigurasi Firebase runtime (jika tidak memakai .env)
  const [showConfigForm, setShowConfigForm] = useState(!projectInfo.configured);
  const [configText, setConfigText] = useState("");

  // Backup Google Drive & Colab
  const [driveFolderUrl, setDriveFolderUrl] = useState(profil.driveBackupFolderUrl || "");
  const [driveWebhookUrl, setDriveWebhookUrl] = useState(profil.driveWebhookUrl || "");
  const [showAppsScript, setShowAppsScript] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribeSyncStatus((next) => {
      setSyncInfo(next);
      setProjectInfo(getFirebaseProjectInfo());
    });
  }, []);

  useEffect(() => {
    setDriveFolderUrl(profil.driveBackupFolderUrl || "");
    setDriveWebhookUrl(profil.driveWebhookUrl || "");
  }, [profil.driveBackupFolderUrl, profil.driveWebhookUrl]);

  const totalSiswaMaster = getAllSiswaMaster().length;
  const totalTerhapus = getDeletedSiswaIds().length;
  const totalAktif = totalSiswaMaster - totalTerhapus;

  const handleTestConnection = async () => {
    setBusyAction("test");
    setFeedback(null);
    const res = await testFirebaseConnection();
    setFeedback({
      tone: res.ok ? "success" : "error",
      text: res.message,
    });
    setBusyAction(null);
  };

  const handleSeedFirebase = async () => {
    setBusyAction("seed");
    setFeedback(null);
    const res = await seedAllToFirebase({ includeMaster: true });
    if (res.ok) {
      setFeedback({
        tone: "success",
        text: `Berhasil memigrasikan & menyinkronkan ${res.docsWritten} dokumen (Siswa, Nilai Rapor, TKA, Try Out, Pemetaan, Profil, Alumni, Master PTN & Prodi) ke Firebase Firestore!`,
      });
    } else {
      setFeedback({
        tone: "error",
        text: res.error || "Gagal menyinkronkan data ke Firebase.",
      });
    }
    setBusyAction(null);
  };

  const handleSaveFirebaseConfig = async () => {
    setBusyAction("config");
    setFeedback(null);
    try {
      const parsed = parseFirebaseConfigInput(configText);
      saveRuntimeFirebaseConfig(parsed);
      setProjectInfo(getFirebaseProjectInfo());
      await reinitFirebaseSync();
      setFeedback({
        tone: "success",
        text: `Terhubung ke Firebase Project "${parsed.projectId}"! Sinkronisasi real-time lintas perangkat aktif.`,
      });
      setShowConfigForm(false);
      setConfigText("");
    } catch (e) {
      setFeedback({
        tone: "error",
        text: (e as Error).message || "Konfigurasi Firebase tidak valid.",
      });
    }
    setBusyAction(null);
  };

  const handleResetRuntimeConfig = async () => {
    clearRuntimeFirebaseConfig();
    setProjectInfo(getFirebaseProjectInfo());
    await reinitFirebaseSync();
    setFeedback({
      tone: "info",
      text: "Konfigurasi Firebase lokal dihapus. Aplikasi mengikuti variabel .env (jika tersedia) atau mode lokal.",
    });
  };

  const handleDownloadJson = () => {
    const snap = downloadColabJsonBackup();
    setFeedback({
      tone: "success",
      text: `Backup SMART_SNBP_Database_Full.json (${snap.total_siswa_aktif} siswa aktif, ${snap.total_prodi.toLocaleString()} prodi) berhasil diunduh dan siap diunggah ke Google Drive / Google Colab.`,
    });
  };

  const handleDownloadExcel = () => {
    downloadColabExcelBackup();
    setFeedback({
      tone: "success",
      text: "Backup SMART_SNBP_Full_Database.xlsx (8 sheet lengkap termasuk Nilai Rapor, TKA, Try Out, PTN, Prodi, Alumni) berhasil diunduh!",
    });
  };

  const handleRestoreFile = async (file: File) => {
    setBusyAction("restore");
    setFeedback(null);
    try {
      const text = await file.text();
      const res = await parseAndRestoreBackupJson(text);
      if (res.ok) {
        setFeedback({
          tone: "success",
          text: `Restore berhasil! ${res.summary ?? ""} (${res.docsWritten} dokumen disinkronkan ke Firebase).`,
        });
      } else if (res.summary && !projectInfo.configured) {
        setFeedback({
          tone: "info",
          text: `Data dipulihkan ke penyimpanan lokal (${res.summary}). Hubungkan Firebase agar otomatis tersinkron ke semua perangkat.`,
        });
      } else {
        setFeedback({
          tone: "error",
          text: res.error || "Gagal memulihkan file backup.",
        });
      }
    } catch {
      setFeedback({
        tone: "error",
        text: "File backup tidak dapat dibaca. Pastikan memilih file SMART_SNBP_Database_Full.json yang valid.",
      });
    }
    if (restoreInputRef.current) restoreInputRef.current.value = "";
    setBusyAction(null);
  };

  const handleSaveDriveSettings = async () => {
    setBusyAction("save-drive");
    await saveProfilSekolahAsync({
      driveBackupFolderUrl: driveFolderUrl.trim(),
      driveWebhookUrl: driveWebhookUrl.trim(),
    });
    setFeedback({
      tone: "success",
      text: "Tautan Google Drive & Webhook backup berhasil disimpan ke profil sekolah (tersinkron ke semua perangkat).",
    });
    setBusyAction(null);
  };

  const handlePushToDriveWebhook = async () => {
    const targetUrl =
      driveWebhookUrl.trim() ||
      ((import.meta as unknown as { env?: Record<string, string> }).env
        ?.VITE_GDRIVE_BACKUP_WEBHOOK ??
        "");
    setBusyAction("drive-push");
    setFeedback(null);
    const res = await sendBackupToGoogleDriveWebhook(targetUrl);
    setFeedback({
      tone: res.ok ? "success" : "error",
      text: res.message,
      linkUrl: res.folderUrl || res.fileUrl,
    });
    setBusyAction(null);
  };

  const handleCopyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_DRIVE_BACKUP);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3.5 text-xs font-medium shadow-xs ${
            feedback.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
              : feedback.tone === "error"
                ? "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200"
                : "border-blue-500/30 bg-blue-500/10 text-blue-800 dark:text-blue-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.tone === "error" ? (
              <TriangleAlert className="size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          {feedback.linkUrl && (
            <a
              href={feedback.linkUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-white/80 dark:bg-black/30 px-2.5 py-1 font-semibold underline"
            >
              Buka di Google Drive <ExternalLink className="size-3" />
            </a>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 1. DATABASE UTAMA FIREBASE CLOUD FIRESTORE (REAL-TIME MULTI-DEVICE) */}
      {/* ================================================================= */}
      <Panel
        title="1. Database Utama Firebase Cloud Firestore (Real-Time Multi-Device)"
        description="Seluruh data siswa, nilai murni semester 1-5, TKA, Try Out, pemetaan SNBP/SPAN, catatan BK/Wali, dan profil lembaga disinkronkan secara langsung ke semua perangkat."
        headerIcon={<Database className="size-4" />}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border/80 bg-muted/30 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Status Koneksi
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <Pill
                tone={
                  syncInfo.state === "synced"
                    ? "success"
                    : syncInfo.state === "syncing" || syncInfo.state === "idle"
                      ? "warning"
                      : syncInfo.state === "error"
                        ? "danger"
                        : "info"
                }
              >
                {syncInfo.state === "synced"
                  ? "Realtime Aktif"
                  : syncInfo.state === "syncing"
                    ? "Menyinkronkan"
                    : syncInfo.state === "idle"
                      ? "Menghubungkan..."
                      : syncInfo.state === "error"
                        ? "Gangguan Koneksi (Auto-Retry)"
                        : syncInfo.state === "offline"
                          ? "Offline Cache"
                          : "Belum Dikonfigurasi"}
              </Pill>
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground truncate">
              {syncInfo.lastSyncedAt
                ? `Sinkron: ${syncInfo.lastSyncedAt.toLocaleTimeString("id-ID")}`
                : syncInfo.message}
            </p>
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/30 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Firebase Project ID
            </p>
            <p className="mt-1.5 font-mono text-sm font-bold text-foreground truncate">
              {projectInfo.projectId || "Belum diisi"}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Sumber:{" "}
              {projectInfo.source === "env"
                ? "Environment (.env)"
                : projectInfo.source === "local"
                  ? "Konfigurasi UI"
                  : projectInfo.source === "default"
                    ? "Built-in Project Config"
                    : "Cache Lokal"}
            </p>
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/30 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Koleksi Data Siswa
            </p>
            <p className="mt-1.5 text-sm font-bold text-foreground">
              {totalAktif} Aktif · {totalTerhapus} Terhapus
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {ALUMNI.length} riwayat alumni tersimpan
            </p>
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/30 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Referensi SNPMB
            </p>
            <p className="mt-1.5 text-sm font-bold text-foreground">
              {PTN_LIST.length} PTN · {PRODI_LIST.length.toLocaleString()} Prodi
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              IndexedDB Offline Persistence aktif
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={handleSeedFirebase}
            disabled={busyAction !== null || !projectInfo.configured}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
          >
            {busyAction === "seed" ? (
              <Loader2 className="mr-1.5 size-4 animate-spin" />
            ) : (
              <CloudUpload className="mr-1.5 size-4" />
            )}
            Sinkronkan / Seed Semua Data ke Firebase
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleTestConnection}
            disabled={busyAction !== null}
          >
            {busyAction === "test" ? (
              <Loader2 className="mr-1.5 size-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-1.5 size-4" />
            )}
            Tes Koneksi Firestore
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReconnect}
            disabled={busyAction !== null}
          >
            {busyAction === "reconnect" ? (
              <Loader2 className="mr-1.5 size-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-1.5 size-4" />
            )}
            Rekonek Database
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAuditCollections}
            disabled={busyAction !== null}
          >
            {busyAction === "audit" ? (
              <Loader2 className="mr-1.5 size-4 animate-spin" />
            ) : (
              <Settings2 className="mr-1.5 size-4" />
            )}
            Audit Koleksi (v1/v2/v3)
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowConfigForm((v) => !v)}
          >
            <Settings2 className="mr-1.5 size-4" />
            {showConfigForm ? "Tutup Pengaturan Config" : "Atur Config Firebase"}
          </Button>
        </div>

        {auditItems && (
          <div className="mt-4 rounded-xl border border-border/80 bg-muted/20 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Status Akses Koleksi Firestore ({auditItems.filter((i) => i.ok).length}/{auditItems.length} Native Aktif)
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Jika koleksi v2/v3 bertanda Mirror Aktif (permission-denied), sinkronisasi tetap berjalan via dokumen mirror di{" "}
                  <code>master_data</code>. Untuk akses native, salin isi <code>firestore.rules</code> ke Firebase Console &rarr; Firestore Database &rarr; Rules.
                </p>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setAuditItems(null)}>
                Tutup
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {auditItems.map((item) => (
                <div
                  key={item.koleksi}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-medium text-foreground">{item.koleksi}</span>
                    <span className="ml-1.5 uppercase text-[10px] text-muted-foreground">{item.tier}</span>
                  </div>
                  <Pill tone={item.ok ? "success" : item.reason === "permission-denied" ? "warning" : "danger"}>
                    {item.ok
                      ? "Native OK"
                      : item.reason === "permission-denied"
                        ? "Mirror Aktif (master_data)"
                        : item.reason || "Error"}
                  </Pill>
                </div>
              ))}
            </div>
          </div>
        )}

        {showConfigForm && (
          <div className="mt-4 rounded-xl border border-border bg-muted/20 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-emerald-600" />
                  Konfigurasi Firebase Web SDK
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Tempelkan blok{" "}
                  <code className="bg-muted px-1 rounded">const firebaseConfig = {"{ ... }"};</code>{" "}
                  atau JSON dari Firebase Console → Project Settings → Your Apps → Web App, atau isi
                  file <code className="bg-muted px-1 rounded">.env</code> (
                  <code className="bg-muted px-1 rounded">VITE_FIREBASE_*</code>).
                </p>
              </div>
              {projectInfo.source === "local" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetRuntimeConfig}
                  className="text-xs text-rose-600 hover:text-rose-700"
                >
                  <RotateCcw className="mr-1 size-3.5" /> Hapus Config Lokal
                </Button>
              )}
            </div>

            <textarea
              value={configText}
              onChange={(e) => setConfigText(e.target.value)}
              rows={6}
              placeholder={`{\n  "apiKey": "AIzaSy...",\n  "authDomain": "smart-snbp-ai.firebaseapp.com",\n  "projectId": "smart-snbp-ai",\n  "storageBucket": "smart-snbp-ai.firebasestorage.app",\n  "messagingSenderId": "123456789",\n  "appId": "1:123456789:web:abcdef"\n}`}
              className="w-full rounded-xl border border-input bg-background p-3 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleSaveFirebaseConfig}
                disabled={busyAction !== null || !configText.trim()}
              >
                Simpan & Hubungkan Firebase
              </Button>
            </div>
          </div>
        )}
      </Panel>

      {/* ================================================================= */}
      {/* 2. BACKUP & RESTORE GOOGLE DRIVE + GOOGLE COLAB                  */}
      {/* ================================================================= */}
      <Panel
        title="2. Backup Permanen ke Google Drive & Google Colab"
        description="Ambil snapshot langsung dari database Firebase menjadi file JSON/Excel untuk disimpan di Google Drive, atau jalankan Notebook Google Colab agar otomatis menarik data live dari Firebase dan menyimpannya ke Google Drive."
        headerIcon={<HardDrive className="size-4" />}
      >
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Kolom A: Unduh & Restore Snapshot */}
          <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Ekspor & Pemulihan Snapshot Lengkap
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              File backup mencakup seluruh{" "}
              <strong>
                Siswa, Nilai Rapor Sem 1–5, TKA, Try Out, Pemetaan, Catatan BK/Wali, Profil Sekolah,
                Alumni, serta Master PTN & Prodi
              </strong>
              .
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" size="sm" variant="outline" onClick={handleDownloadJson}>
                <Download className="mr-1.5 size-4 text-emerald-600" />
                Unduh JSON (Colab & Restore)
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handleDownloadExcel}>
                <FileSpreadsheet className="mr-1.5 size-4 text-emerald-600" />
                Unduh Excel (.xlsx) Lengkap
              </Button>
            </div>

            <div className="border-t border-border/60 pt-3">
              <p className="text-[11px] font-semibold text-foreground mb-1.5">
                Pulihkan Database dari File Backup JSON:
              </p>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleRestoreFile(file);
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busyAction !== null}
                onClick={() => restoreInputRef.current?.click()}
              >
                {busyAction === "restore" ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <FileUp className="mr-1.5 size-4" />
                )}
                Pilih File SMART_SNBP_Database_Full.json untuk Restore
              </Button>
            </div>
          </div>

          {/* Kolom B: Integrasi Google Drive & Google Colab */}
          <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Integrasi Otomatis Google Drive & Google Colab
            </h4>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                Tautan Folder Google Drive Backup Sekolah (Opsional)
              </label>
              <div className="flex gap-2">
                <Input
                  value={driveFolderUrl}
                  onChange={(e) => setDriveFolderUrl(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="h-8 text-xs bg-background"
                />
                {driveFolderUrl.trim() && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    asChild
                    className="h-8 shrink-0"
                  >
                    <a href={driveFolderUrl.trim()} target="_blank" rel="noreferrer">
                      <FolderOpen className="mr-1 size-3.5" /> Buka
                    </a>
                  </Button>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                URL Google Apps Script Web App (Backup 1-Klik ke Google Drive)
              </label>
              <Input
                value={driveWebhookUrl}
                onChange={(e) => setDriveWebhookUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="h-8 text-xs font-mono bg-background"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                onClick={handlePushToDriveWebhook}
                disabled={busyAction !== null || !driveWebhookUrl.trim()}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {busyAction === "drive-push" ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <CloudUpload className="mr-1.5 size-4" />
                )}
                Backup Sekarang ke Google Drive
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleSaveDriveSettings}
                disabled={busyAction !== null}
              >
                Simpan Tautan Drive
              </Button>

              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowAppsScript((v) => !v)}
                className="text-xs"
              >
                {showAppsScript ? "Tutup Script Drive" : "Lihat Script Google Apps Script"}
              </Button>
            </div>
          </div>
        </div>

        {showAppsScript && (
          <div className="mt-4 rounded-xl border border-border bg-muted/30 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-foreground">
                Kode Google Apps Script (Simpan Backup Otomatis ke Folder Google Drive{" "}
                <code className="bg-muted px-1 rounded">SMART_SNBP_Backup</code>)
              </p>
              <Button type="button" size="sm" variant="outline" onClick={handleCopyAppsScript}>
                <Copy className="mr-1.5 size-3.5" />
                {copiedScript ? "Tersalin!" : "Salin Kode"}
              </Button>
            </div>
            <pre className="max-h-60 overflow-auto rounded-lg border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-foreground">
              {GOOGLE_APPS_SCRIPT_DRIVE_BACKUP}
            </pre>
          </div>
        )}

        <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3.5 text-xs text-muted-foreground leading-relaxed">
          <p className="font-semibold text-foreground mb-1">
            📘 Cara Menjalankan Backup Otomatis via Google Colab:
          </p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>
              Buka notebook{" "}
              <code className="bg-muted px-1 rounded text-foreground">
                SMART_SNBP_Database_Google_Colab.ipynb
              </code>{" "}
              di Google Colab.
            </li>
            <li>
              Notebook akan otomatis menghubungkan <strong>Google Drive</strong> (folder{" "}
              <code className="bg-muted px-1 rounded text-foreground">
                MyDrive/SMART_SNBP_Backup/
              </code>
              ) dan menarik data live langsung dari <strong>Firebase Firestore</strong> (atau
              membaca file backup JSON/Excel dari Google Drive).
            </li>
            <li>
              Setiap dijalankan, Google Colab menyimpan salinan terbaru{" "}
              <code className="bg-muted px-1 rounded text-foreground">
                SMART_SNBP_Database_Full.json
              </code>
              ,{" "}
              <code className="bg-muted px-1 rounded text-foreground">
                SMART_SNBP_Full_Database.xlsx
              </code>
              , dan SQLite{" "}
              <code className="bg-muted px-1 rounded text-foreground">smart_snbp.db</code> ke Google
              Drive Anda.
            </li>
          </ol>
        </div>
      </Panel>
    </div>
  );
}
