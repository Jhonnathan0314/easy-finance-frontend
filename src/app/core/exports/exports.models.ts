export interface BackupStatus {
  enabled: boolean;
  authorized: boolean;
  reason: string | null;
}

export interface DownloadedFile {
  blob: Blob;
  filename: string;
}
