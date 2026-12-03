import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { CurrentUser, type AuthUser } from '../../common/current-user.decorator';
import { ListVouchersQueryDto, VoidVoucherDto } from './dto/voucher.dto';
import { VouchersService } from './vouchers.service';

@UseGuards(JwtAuthGuard)
@Controller()
export class VouchersController {
  constructor(private readonly vouchers: VouchersService) {}

  @Get('expenses/:id/voucher-preview')
  preview(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) expenseId: string) {
    return this.vouchers.preview(user.orgId, expenseId);
  }

  @Post('expenses/:id/voucher')
  issue(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) expenseId: string) {
    return this.vouchers.issue(user.orgId, expenseId, user.id);
  }

  @Get('vouchers')
  list(@CurrentUser() user: AuthUser, @Query() query: ListVouchersQueryDto) {
    return this.vouchers.list(user.orgId, query);
  }

  @Get('vouchers/:id')
  getOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.vouchers.getById(user.orgId, id);
  }

  @Post('vouchers/:id/regenerate-pdf')
  regeneratePdf(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.vouchers.regeneratePdf(user.orgId, id);
  }

  @Get('vouchers/:id/pdf')
  async getPdf(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const access = await this.vouchers.getPdfAccess(user.orgId, id);
    if (access.mode === 'url') {
      return { url: access.url };
    }

    const safeFileName = access.fileName.replace(/["\r\n\\]/g, '_');
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${safeFileName}"`,
    });
    return new StreamableFile(access.stream);
  }

  @UseGuards(RolesGuard)
  @Roles('OWNER')
  @Post('vouchers/:id/void')
  voidVoucher(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidVoucherDto,
  ) {
    return this.vouchers.voidVoucher(user.orgId, id, user.id, dto.reason);
  }
}
