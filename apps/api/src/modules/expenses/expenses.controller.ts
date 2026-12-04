import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { memoryStorage } from 'multer';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../common/current-user.decorator';
import { getRequestIp } from '../../common/request-ip';
import { MAX_ATTACHMENT_BYTES } from '../storage/file-validation';
import { VerifyEtimsDto } from './dto/etims.dto';
import {
  CreateExpenseDto,
  ListExpensesQueryDto,
  UpdateExpenseDto,
  UploadAttachmentBodyDto,
} from './dto/expense.dto';
import { ExpensesService } from './expenses.service';

@UseGuards(JwtAuthGuard)
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListExpensesQueryDto) {
    return this.expenses.list(user.orgId, query);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateExpenseDto) {
    return this.expenses.create(user.orgId, user.id, dto);
  }

  @Get(':id')
  getOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.getById(user.orgId, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpenseDto,
  ) {
    return this.expenses.update(user.orgId, id, dto);
  }

  @UseGuards(RolesGuard)
  @Roles('OWNER')
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.softDelete(user.orgId, id);
  }

  @Post(':id/attachments')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_ATTACHMENT_BYTES + 1 },
    }),
  )
  uploadAttachment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: UploadAttachmentBodyDto,
  ) {
    if (!body?.kind) {
      throw new BadRequestException('Attachment kind is required.');
    }
    return this.expenses.addAttachment(user.orgId, id, user.id, file, body.kind);
  }

  @Post(':id/etims')
  verifyAndLinkEtims(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyEtimsDto,
    @Req() req: Request,
  ) {
    return this.expenses.verifyAndLinkEtims({
      orgId: user.orgId,
      expenseId: id,
      invoiceNo: dto.invoiceNo,
      actorType: 'USER',
      actorId: user.id,
      ip: getRequestIp(req),
    });
  }

  @UseGuards(RolesGuard)
  @Roles('OWNER')
  @Delete(':id/etims')
  unlinkEtims(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.expenses.unlinkEtims(user.orgId, id, user.id, getRequestIp(req));
  }
}
