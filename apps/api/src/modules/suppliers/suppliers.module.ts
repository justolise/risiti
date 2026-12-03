import { Module } from '@nestjs/common';
import { ExpensesModule } from '../expenses/expenses.module';
import { StorageModule } from '../storage/storage.module';
import { SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';

@Module({
  imports: [StorageModule, ExpensesModule],
  controllers: [SuppliersController],
  providers: [SuppliersService],
  exports: [SuppliersService],
})
export class SuppliersModule {}
