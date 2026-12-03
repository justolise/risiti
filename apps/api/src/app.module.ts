import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdaptersModule } from './adapters/adapters.module';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health/health.controller';
import { AuditModule } from './modules/audit/audit.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PortalModule } from './modules/portal/portal.module';
import { StorageModule } from './modules/storage/storage.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { TaxSettingsModule } from './modules/tax-settings/tax-settings.module';
import { VouchersModule } from './modules/vouchers/vouchers.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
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
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
