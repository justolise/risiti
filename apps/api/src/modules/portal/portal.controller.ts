import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { memoryStorage } from 'multer';
import { getRequestIp } from '../../common/request-ip';
import { MAX_ATTACHMENT_BYTES } from '../storage/file-validation';
import {
  AcceptPortalVoucherDto,
  SubmitPortalEtimsDto,
  UpdatePortalProfileDto,
  UploadPortalDocumentDto,
} from './dto/portal.dto';
import { type PortalContext, PortalCtx, PortalTokenGuard } from './portal-token.guard';
import { PortalService } from './portal.service';

@UseGuards(PortalTokenGuard)
@Throttle({ default: { limit: 30, ttl: 60_000 } })
@Controller('portal/:token')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get()
  getPortal(@PortalCtx() ctx: PortalContext) {
    return this.portal.getPortalData(ctx);
  }

  @Patch('profile')
  updateProfile(
    @PortalCtx() ctx: PortalContext,
    @Body() dto: UpdatePortalProfileDto,
    @Req() req: Request,
  ) {
    return this.portal.updateProfile(ctx, dto, getRequestIp(req));
  }

  @Post('documents')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_ATTACHMENT_BYTES + 1 },
    }),
  )
  uploadDocument(
    @PortalCtx() ctx: PortalContext,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: UploadPortalDocumentDto,
    @Req() req: Request,
  ) {
    if (!body?.kind) {
      throw new BadRequestException('Document type is required.');
    }
    return this.portal.uploadDocument(ctx, file, body.kind, getRequestIp(req));
  }

  @Throttle({ default: { limit: 3, ttl: 600_000 } })
  @Post('vouchers/:id/otp')
  requestOtp(
    @PortalCtx() ctx: PortalContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.portal.requestVoucherOtp(ctx, id, getRequestIp(req));
  }

  @Post('vouchers/:id/accept')
  acceptVoucher(
    @PortalCtx() ctx: PortalContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptPortalVoucherDto,
    @Req() req: Request,
  ) {
    return this.portal.acceptVoucher(ctx, id, dto, getRequestIp(req));
  }

  @Post('etims')
  submitEtims(
    @PortalCtx() ctx: PortalContext,
    @Body() dto: SubmitPortalEtimsDto,
    @Req() req: Request,
  ) {
    return this.portal.submitEtims(ctx, dto, getRequestIp(req));
  }
}
