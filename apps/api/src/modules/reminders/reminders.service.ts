import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { RunRemindersResult } from '@risiti/shared';
import { SMS_PROVIDER_TOKEN, type SmsProvider } from '../../adapters/sms/sms.provider';
import {
  nairobiMonthRange,
  NAIROBI_TIMEZONE,
  validateDateRange,
} from '../../common/dates';
import { calcExposure } from '../../common/exposure';
import {
  inviteDedupeKey,
  isStaleAtRisk,
  shouldRemindInvite,
  staleOrgDedupeKey,
  summaryDedupeKey,
} from '../../common/reminders';
import { env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Inject(SMS_PROVIDER_TOKEN) private readonly smsProvider: SmsProvider,
    @Optional() private readonly audit?: AuditService,
  ) {}

  @Cron('0 8 * * *', { timeZone: NAIROBI_TIMEZONE })
  async handleDailyStaleAtRisk(): Promise<void> {
    if (!env.REMINDERS_ENABLED) return;
    const count = await this.runStaleAtRiskJob();
    this.logger.log(`Daily stale at-risk job finished: created ${count} notifications.`);
  }

  @Cron('0 8 * * *', { timeZone: NAIROBI_TIMEZONE })
  async handleDailyInviteReminders(): Promise<void> {
    if (!env.REMINDERS_ENABLED) return;
    const res = await this.runInviteRemindersJob();
    this.logger.log(
      `Daily invite reminder job finished: sent=${res.remindersSent}, unresponsive=${res.unresponsiveCount}.`,
    );
  }

  @Cron('0 8 1 * *', { timeZone: NAIROBI_TIMEZONE })
  async handleMonthlySummary(): Promise<void> {
    if (!env.REMINDERS_ENABLED) return;
    const count = await this.runMonthlySummaryJob();
    this.logger.log(`Monthly summary job finished: created ${count} notifications.`);
  }

  async runStaleAtRiskJob(now: Date = new Date(), onlyOrgId?: string): Promise<number> {
    const orgs = await this.prisma.organization.findMany({
      where: onlyOrgId ? { id: onlyOrgId } : undefined,
      select: { id: true, corporateTaxRate: true },
    });

    let createdCount = 0;
    for (const org of orgs) {
      try {
        const atRiskExpenses = await this.prisma.expense.findMany({
          where: {
            orgId: org.id,
            deletedAt: null,
            docStatus: 'AT_RISK',
          },
          select: {
            id: true,
            amount: true,
            docStatus: true,
            createdAt: true,
          },
        });

        const stale = atRiskExpenses.filter((exp) => isStaleAtRisk(exp, now));
        if (stale.length === 0) continue;

        const exposure = calcExposure(stale, org.corporateTaxRate.toString());
        const res = await this.notifications.createDeduplicated({
          orgId: org.id,
          userId: null,
          type: 'AT_RISK_STALE',
          title: `${stale.length} expense${stale.length === 1 ? '' : 's'} at risk for 7+ days`,
          body: `Estimated tax exposure is KES ${exposure.exposureAtRisk}. Upload missing documents or request supplier details.`,
          linkPath: '/expenses?status=AT_RISK',
          dedupeKey: staleOrgDedupeKey(org.id, now),
        });
        if (res.created) {
          createdCount += 1;
        }
      } catch (err) {
        this.logger.error(
          `Stale at-risk check failed for org ${org.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return createdCount;
  }

  async runInviteRemindersJob(
    now: Date = new Date(),
    onlyOrgId?: string,
  ): Promise<{ remindersSent: number; unresponsiveCount: number }> {
    const orgs = await this.prisma.organization.findMany({
      where: onlyOrgId ? { id: onlyOrgId } : undefined,
      select: { id: true, name: true },
    });

    let remindersSent = 0;
    let unresponsiveCount = 0;

    for (const org of orgs) {
      try {
        const candidates = await this.prisma.supplierInvite.findMany({
          where: {
            orgId: org.id,
            openedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
            remindersSent: { lt: 3 },
            supplier: { deletedAt: null },
          },
          include: {
            supplier: {
              select: {
                id: true,
                name: true,
                phone: true,
                status: true,
                lastReminderAt: true,
              },
            },
          },
        });

        for (const invite of candidates) {
          const eligible = shouldRemindInvite(
            {
              openedAt: invite.openedAt,
              createdAt: invite.createdAt,
              lastReminderAt: invite.supplier.lastReminderAt,
              remindersSent: invite.remindersSent,
              revokedAt: invite.revokedAt,
              expiresAt: invite.expiresAt,
            },
            now,
          );
          if (!eligible) continue;

          const nextCount = invite.remindersSent + 1;
          const becomesUnresponsive = nextCount >= 3;

          await this.smsProvider.send(
            invite.supplier.phone,
            `Reminder from ${org.name}: please check your earlier message and open your link to confirm your details. Ask ${org.name} if you need a new link.`,
          );

          await this.prisma.$transaction(async (tx) => {
            await tx.supplierInvite.update({
              where: { id: invite.id },
              data: { remindersSent: nextCount },
            });

            await tx.supplier.update({
              where: { id: invite.supplierId },
              data: {
                lastReminderAt: now,
                ...(becomesUnresponsive && invite.supplier.status !== 'COMPLIANT'
                  ? { status: 'UNRESPONSIVE' }
                  : {}),
              },
            });

            if (this.audit) {
              await this.audit.log(
                {
                  orgId: org.id,
                  actorType: 'SYSTEM',
                  action: 'REMINDER_SENT',
                  entity: 'SupplierInvite',
                  entityId: invite.id,
                  after: {
                    supplierId: invite.supplierId,
                    reminderNumber: nextCount,
                  },
                },
                tx,
              );

              if (becomesUnresponsive && invite.supplier.status !== 'COMPLIANT') {
                await this.audit.log(
                  {
                    orgId: org.id,
                    actorType: 'SYSTEM',
                    action: 'SUPPLIER_UNRESPONSIVE',
                    entity: 'Supplier',
                    entityId: invite.supplierId,
                    before: { status: invite.supplier.status },
                    after: { status: 'UNRESPONSIVE', remindersSent: nextCount },
                  },
                  tx,
                );
              }
            }
          });

          await this.notifications.createDeduplicated({
            orgId: org.id,
            userId: null,
            type: 'INVITE_UNOPENED',
            title: becomesUnresponsive
              ? `${invite.supplier.name} did not open their portal link`
              : `Reminder ${nextCount} sent to ${invite.supplier.name}`,
            body: becomesUnresponsive
              ? `Sent ${nextCount} SMS reminders without a response. Supplier marked unresponsive.`
              : `Portal link is still unopened. Reminder ${nextCount} of 3 sent via SMS.`,
            linkPath: `/suppliers/${invite.supplierId}`,
            dedupeKey: inviteDedupeKey(invite.supplierId, nextCount),
          });

          remindersSent += 1;
          if (becomesUnresponsive) {
            unresponsiveCount += 1;
          }
        }
      } catch (err) {
        this.logger.error(
          `Invite reminder check failed for org ${org.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return { remindersSent, unresponsiveCount };
  }

  async runMonthlySummaryJob(now: Date = new Date(), onlyOrgId?: string): Promise<number> {
    const currentMonth = nairobiMonthRange(now);
    const prevMonth = nairobiMonthRange(new Date(currentMonth.startUtc.getTime() - 1000));
    const range = validateDateRange(prevMonth.from, prevMonth.to, 366);

    const orgs = await this.prisma.organization.findMany({
      where: onlyOrgId ? { id: onlyOrgId } : undefined,
      select: { id: true, corporateTaxRate: true },
    });

    let createdCount = 0;
    for (const org of orgs) {
      try {
        const rows = await this.prisma.expense.findMany({
          where: {
            orgId: org.id,
            deletedAt: null,
            date: { gte: range.fromUtcDate, lte: range.toUtcDate },
          },
          select: { amount: true, docStatus: true },
        });
        const metrics = calcExposure(rows, org.corporateTaxRate.toString());

        const res = await this.notifications.createDeduplicated({
          orgId: org.id,
          userId: null,
          type: 'MONTHLY_SUMMARY',
          title: `${prevMonth.label} tax exposure summary`,
          body: `Total spend KES ${metrics.total} (${metrics.compliantPct}% compliant). Estimated at-risk exposure: KES ${metrics.exposureAtRisk}.`,
          linkPath: `/dashboard?from=${prevMonth.from}&to=${prevMonth.to}`,
          dedupeKey: summaryDedupeKey(org.id, prevMonth.key),
        });
        if (res.created) {
          createdCount += 1;
        }
      } catch (err) {
        this.logger.error(
          `Monthly summary failed for org ${org.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return createdCount;
  }

  async runDemoRemindersForOrg(
    orgId: string,
    now: Date = new Date(),
  ): Promise<RunRemindersResult> {
    const staleNotificationsCreated = await this.runStaleAtRiskJob(now, orgId);
    const inviteRes = await this.runInviteRemindersJob(now, orgId);
    return {
      staleNotificationsCreated,
      inviteRemindersSent: inviteRes.remindersSent,
      suppliersMarkedUnresponsive: inviteRes.unresponsiveCount,
    };
  }
}
