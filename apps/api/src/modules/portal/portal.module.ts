import { Module } from '@nestjs/common';
import { ExpensesModule } from '../expenses/expenses.module';
import { StorageModule } from '../storage/storage.module';
import { VouchersModule } from '../vouchers/vouchers.module';
import { PortalTokenGuard } from './portal-token.guard';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

@Module({
  imports: [StorageModule, ExpensesModule, VouchersModule],
  controllers: [PortalController],
  providers: [PortalTokenGuard, PortalService],
})
export class PortalModule {}
