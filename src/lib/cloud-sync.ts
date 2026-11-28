// Wrapper kompatibilitas menuju Firebase Firestore Realtime Sync Engine
// SMART-SNBP-AI — SMA NU Kaplongan
export {
  getSyncStatus,
  initCloudSync,
  initFirebaseSync,
  pushCloudSync,
  pushCloudSyncImmediate,
  pushNilaiSync,
  pushSiswaDocs,
  pushTryOutDoc,
  reinitFirebaseSync,
  restoreSnapshotToFirebase,
  seedAllToFirebase,
  subscribeSyncStatus,
  syncAllToCloud,
  testFirebaseConnection,
  type SyncInfo,
  type SyncState,
} from "./firebase-sync";
