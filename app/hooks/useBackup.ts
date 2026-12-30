import { useCallback } from 'react';
import { useDatabase } from './useDatabase';
import {
  exportBackup as exportBackupUtil,
  readBackupFile as readBackupFileUtil,
  restoreBackup as restoreBackupUtil
} from '../utilities/backupUtils';
import type { BackupFile } from '../data/backup-schema';

export function useBackup() {
  const { db } = useDatabase();

  const exportBackup = useCallback(() => exportBackupUtil(db), [db]);

  const readBackupFile = useCallback((file: File) => readBackupFileUtil(file), []);

  const restoreBackup = useCallback((backup: BackupFile) => restoreBackupUtil(db, backup), [db]);

  const backup = { exportBackup, readBackupFile, restoreBackup };

  return backup;
}
