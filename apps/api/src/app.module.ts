import { Module, type ModuleMetadata } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdaptersModule } from './adapters/adapters.module';
import { AuthModule } from './auth/auth.module';
import { env } from './config/env';
import { HealthController } from './health/health.controller';
import { AuditModule } from './modules/audit/audit.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PortalModule } from './modules/portal/portal.module';
import { RemindersModule } from './modules/reminders/reminders.module';
import { ReportsModule } from './modules/reports/reports.module';
import { StorageModule } from './modules/storage/storage.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { TaxSettingsModule } from './modules/tax-settings/tax-settings.module';
import { VouchersModule } from './modules/vouchers/vouchers.module';
import { PrismaModule } from './prisma/prisma.module';

export function buildAppModuleMetadata(options?: {
  demoJobsEnabled?: boolean;
}): ModuleMetadata {
  const demoJobsEnabled = options?.demoJobsEnabled ?? (env.DEMO_JOBS_ENABLED || env.DEMO_MODE);
  return {
    imports: [
      ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
      ScheduleModule.forRoot(),
      PrismaModule,
      AdaptersModule,
      AuditModule,
      AuthModule,
      StorageModule,
      SuppliersModule,
      ExpensesModule,
      PaymentsModule,
      TaxSettingsModule,
      VouchersModule,
      PortalModule,
      DashboardModule,
      ReportsModule,
      NotificationsModule,
      RemindersModule.register(demoJobsEnabled),
    ],
    controllers: [HealthController],
    providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
  };
}

@Module(buildAppModuleMetadata())
export class AppModule {}
