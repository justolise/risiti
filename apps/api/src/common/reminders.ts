import type { DocStatus } from '@risiti/shared';
import { isOlderThanDays, toNairobiDateString } from './dates';

export interface InviteReminderCheckInput {
  openedAt: Date | null;
  createdAt: Date;
  lastReminderAt?: Date | null;
  remindersSent: number;
  revokedAt: Date | null;
  expiresAt: Date;
}

export interface StaleExpenseCheckInput {
  docStatus: DocStatus;
  createdAt: Date;
}

const MAX_INVITE_REMINDERS = 3;
const INVITE_REMINDER_INTERVAL_DAYS = 3;
const STALE_AT_RISK_DAYS = 7;

/**
 * Returns true if an unopened, active, non-expired invite has waited 3+ days since creation or last reminder
 * and has fewer than 3 reminders sent.
 */
export function shouldRemindInvite(
  invite: InviteReminderCheckInput,
  now: Date = new Date(),
): boolean {
  if (invite.openedAt !== null) return false;
  if (invite.revokedAt !== null) return false;
  if (invite.expiresAt.getTime() <= now.getTime()) return false;
  if (invite.remindersSent >= MAX_INVITE_REMINDERS) return false;

  const anchor =
    invite.remindersSent > 0 && invite.lastReminderAt
      ? invite.lastReminderAt
      : invite.createdAt;
  return isOlderThanDays(anchor, INVITE_REMINDER_INTERVAL_DAYS, now);
}

/**
 * Returns true when an AT_RISK expense is 7+ days old.
 */
export function isStaleAtRisk(
  expense: StaleExpenseCheckInput,
  now: Date = new Date(),
): boolean {
  if (expense.docStatus !== 'AT_RISK') return false;
  return isOlderThanDays(expense.createdAt, STALE_AT_RISK_DAYS, now);
}

export function staleDedupeKey(expenseId: string, now: Date = new Date()): string {
  return `stale:${expenseId}:${toNairobiDateString(now)}`;
}

export function staleOrgDedupeKey(orgId: string, now: Date = new Date()): string {
  return `stale:${orgId}:${toNairobiDateString(now)}`;
}

export function inviteDedupeKey(supplierId: string, reminderNumber: number): string {
  return `invite:${supplierId}:${reminderNumber}`;
}

export function summaryDedupeKey(orgId: string, monthOrDate: string | Date): string {
  const yyyyMm =
    typeof monthOrDate === 'string'
      ? monthOrDate
      : toNairobiDateString(monthOrDate).slice(0, 7);
  return `summary:${orgId}:${yyyyMm}`;
}
