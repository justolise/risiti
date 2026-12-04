import {
  inviteDedupeKey,
  isStaleAtRisk,
  shouldRemindInvite,
  staleDedupeKey,
  staleOrgDedupeKey,
  summaryDedupeKey,
} from './reminders';

describe('reminders logic', () => {
  const now = new Date('2026-12-10T05:00:00.000Z'); // 08:00 Nairobi

  it('evaluates every branch of shouldRemindInvite', () => {
    const base = {
      openedAt: null,
      createdAt: new Date('2026-12-05T05:00:00.000Z'), // 5 days ago
      lastReminderAt: null,
      remindersSent: 0,
      revokedAt: null,
      expiresAt: new Date('2026-12-20T05:00:00.000Z'),
    };

    expect(shouldRemindInvite(base, now)).toBe(true);
    expect(shouldRemindInvite({ ...base, openedAt: new Date() }, now)).toBe(false);
    expect(shouldRemindInvite({ ...base, revokedAt: new Date() }, now)).toBe(false);
    expect(shouldRemindInvite({ ...base, expiresAt: now }, now)).toBe(false);
    expect(shouldRemindInvite({ ...base, remindersSent: 3 }, now)).toBe(false);
    expect(
      shouldRemindInvite(
        { ...base, createdAt: new Date('2026-12-08T05:00:00.000Z') }, // 2 days ago
        now,
      ),
    ).toBe(false);
    // Subsequent reminder checks lastReminderAt when remindersSent > 0
    expect(
      shouldRemindInvite(
        {
          ...base,
          remindersSent: 1,
          lastReminderAt: new Date('2026-12-08T06:00:00.000Z'),
        },
        now,
      ),
    ).toBe(false);
    expect(
      shouldRemindInvite(
        {
          ...base,
          remindersSent: 1,
          lastReminderAt: new Date('2026-12-07T05:00:00.000Z'),
        },
        now,
      ),
    ).toBe(true);
  });

  it('evaluates isStaleAtRisk across docStatus and age threshold', () => {
    expect(
      isStaleAtRisk(
        { docStatus: 'AT_RISK', createdAt: new Date('2026-12-03T05:00:00.000Z') },
        now,
      ),
    ).toBe(true);
    expect(
      isStaleAtRisk(
        { docStatus: 'AT_RISK', createdAt: new Date('2026-12-04T05:00:00.000Z') },
        now,
      ),
    ).toBe(false);
    expect(
      isStaleAtRisk(
        { docStatus: 'SUPPORTED', createdAt: new Date('2026-11-01T05:00:00.000Z') },
        now,
      ),
    ).toBe(false);
  });

  it('builds deterministic Nairobi dedupe keys', () => {
    // 2026-12-09 22:00 UTC is 2026-12-10 01:00 Nairobi
    const nairobiMidnightPlus = new Date('2026-12-09T22:00:00.000Z');
    expect(staleDedupeKey('exp-1', nairobiMidnightPlus)).toBe('stale:exp-1:2026-12-10');
    expect(staleOrgDedupeKey('org-1', nairobiMidnightPlus)).toBe('stale:org-1:2026-12-10');
    expect(inviteDedupeKey('sup-1', 2)).toBe('invite:sup-1:2');
    expect(summaryDedupeKey('org-1', '2026-11')).toBe('summary:org-1:2026-11');
    expect(summaryDedupeKey('org-1', nairobiMidnightPlus)).toBe('summary:org-1:2026-12');
  });
});
