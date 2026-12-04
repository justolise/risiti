import { Module } from '@nestjs/common';
import { ExpensesModule } from '../expenses/expenses.module';
import { StorageModule } from '../storage/storage.module';
import { VouchersController } from './vouchers.controller';
import { VouchersService } from './vouchers.service';

@Module({
  imports: [StorageModule, ExpensesModule],
  controllers: [VouchersController],
  providers: [VouchersService],
  exports: [VouchersService],
})
export class VouchersModule {}
