import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { AttachmentsController } from './attachments.controller';
import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';

@Module({
  imports: [StorageModule],
  controllers: [ExpensesController, AttachmentsController],
  providers: [ExpensesService],
  exports: [ExpensesService],
})
export class ExpensesModule {}
