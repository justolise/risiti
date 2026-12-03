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
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { CurrentUser, type AuthUser } from '../../common/current-user.decorator';
import { getRequestIp } from '../../common/request-ip';
import { MAX_ATTACHMENT_BYTES } from '../storage/file-validation';
import {
  CreateSupplierDto,
  CreateSupplierInviteDto,
  ListSuppliersQueryDto,
  UpdateSupplierDto,
  UploadSupplierAttachmentDto,
} from './dto/supplier.dto';
import { SuppliersService } from './suppliers.service';

@UseGuards(JwtAuthGuard)
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListSuppliersQueryDto) {
    return this.suppliers.list(user.orgId, query);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSupplierDto) {
    return this.suppliers.create(user.orgId, dto);
  }

  @Get(':id')
  getOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.suppliers.getById(user.orgId, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierDto,
  ) {
    return this.suppliers.update(user.orgId, id, dto);
  }

  @UseGuards(RolesGuard)
  @Roles('OWNER')
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.suppliers.softDelete(user.orgId, id);
  }

  @Get(':id/summary')
  summary(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.suppliers.getSummary(user.orgId, id);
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
    @Body() body: UploadSupplierAttachmentDto,
  ) {
    if (!body?.kind) {
      throw new BadRequestException('Attachment kind is required.');
    }
    return this.suppliers.addAttachment(user.orgId, id, user.id, file, body.kind);
  }

  @Post(':id/invite')
  createInvite(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('sendSms') sendSmsQuery: string | undefined,
    @Body() body: CreateSupplierInviteDto,
    @Req() req: Request,
  ) {
    const sendSms = sendSmsQuery === 'true' || Boolean(body?.sendSms);
    return this.suppliers.createInvite(user.orgId, id, user.id, {
      sendSms,
      ip: getRequestIp(req),
    });
  }

  @Post(':id/invite/revoke')
  revokeInvite(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.suppliers.revokeInvite(user.orgId, id, user.id, getRequestIp(req));
  }

  @Get(':id/invite')
  getInviteStatus(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.suppliers.getInviteStatus(user.orgId, id);
  }
}
