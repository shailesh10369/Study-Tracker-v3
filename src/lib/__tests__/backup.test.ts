import { describe, expect, it } from 'vitest';
import { backupBelongsToAnotherUser, validateBackupPayload } from '@/lib/backup';
import type { BackupPayload } from '@/types/database.types';

function payload(data: Record<string, unknown>, overrides: Record<string, unknown> = {}): BackupPayload {
  return {
    app: 'BankPrep 2.0',
    version: 1,
    exportedAt: '2026-12-15T10:00:00.000Z',
    data,
    ...overrides,
  } as BackupPayload;
}

describe('backup validation', () => {
  it('accepts a minimal valid backup and summarizes counts', () => {
    const result = validateBackupPayload(
      payload({
        tasks: [
          { id: 't1', user_id: 'u1', status: 'completed' },
          { id: 't2', user_id: 'u1', status: 'partial' },
        ],
        mock_tests: [{ id: 'm1', user_id: 'u1' }],
        subjects: [{ id: 's1', user_id: 'u1' }],
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.summary.tasks).toBe(2);
      expect(result.summary.completedTasks).toBe(1);
      expect(result.summary.mocks).toBe(1);
      expect(result.summary.totalRecords).toBe(4);
      expect(result.summary.exportedAt).toBe('2026-12-15T10:00:00.000Z');
    }
  });

  it('rejects a file from another app, an unknown version and bad tables', () => {
    const wrongApp = validateBackupPayload(payload({}, { app: 'OtherApp' }));
    expect(wrongApp.ok).toBe(false);
    const badVersion = validateBackupPayload(payload({}, { version: 'one' }));
    expect(badVersion.ok).toBe(false);
    const missingData = validateBackupPayload({ app: 'BankPrep 2.0', version: 1 });
    expect(missingData.ok).toBe(false);
    const badTable = validateBackupPayload(payload({ tasks: { not: 'an array' } }));
    expect(badTable.ok).toBe(false);
    if (!badTable.ok) expect(badTable.error).toContain('tasks');
    const badSettings = validateBackupPayload(payload({ user_settings: ['wrong'] }));
    expect(badSettings.ok).toBe(false);
    expect(validateBackupPayload(null).ok).toBe(false);
    expect(validateBackupPayload('text').ok).toBe(false);
  });

  it('allows optional tables to be absent', () => {
    const result = validateBackupPayload(payload({ tasks: [] }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.summary.totalRecords).toBe(0);
  });
});

describe('backup ownership', () => {
  it('detects rows that belong to another account', () => {
    const own = payload({
      tasks: [{ id: 't1', user_id: 'user-a' }],
      user_settings: { user_id: 'user-a' },
    });
    expect(backupBelongsToAnotherUser(own, 'user-a')).toBe(false);
    expect(backupBelongsToAnotherUser(own, 'user-b')).toBe(true);

    const mixed = payload({
      tasks: [
        { id: 't1', user_id: 'user-a' },
        { id: 't2', user_id: 'user-b' },
      ],
    });
    expect(backupBelongsToAnotherUser(mixed, 'user-a')).toBe(true);

    const rowsWithoutOwner = payload({ tasks: [{ id: 't1' }] });
    expect(backupBelongsToAnotherUser(rowsWithoutOwner, 'user-a')).toBe(false);
  });
});
