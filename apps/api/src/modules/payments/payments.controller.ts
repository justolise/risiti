import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { CurrentUser, type AuthUser } from '../../common/current-user.decorator';
import { CreatePaymentDto } from './dto/payment.dto';
import { PaymentsService } from './payments.service';

@UseGuards(JwtAuthGuard)
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('expenses/:id/payments')
  listForExpense(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) expenseId: string) {
    return this.payments.listForExpense(user.orgId, expenseId);
  }

  @Post('expenses/:id/payments')
  createForExpense(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) expenseId: string,
    @Body() dto: CreatePaymentDto,
  ) {
    return this.payments.createForExpense(user.orgId, expenseId, user.id, dto);
  }

  @UseGuards(RolesGuard)
  @Roles('OWNER')
  @Delete('payments/:id')
  voidPayment(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) paymentId: string) {
    return this.payments.voidPayment(user.orgId, paymentId);
  }
}
