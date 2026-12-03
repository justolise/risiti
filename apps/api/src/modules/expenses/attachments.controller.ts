import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../common/current-user.decorator';
import { ExpensesService } from './expenses.service';

@UseGuards(JwtAuthGuard)
@Controller('attachments')
export class AttachmentsController {
  constructor(private readonly expenses: ExpensesService) {}

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.deleteAttachment(user.orgId, id);
  }

  @Get(':id/url')
  async getUrl(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const access = await this.expenses.getAttachmentAccess(user.orgId, id);
    if (access.mode === 'url') {
      return { url: access.url };
    }

    const safeFileName = access.attachment.fileName.replace(/["\r\n\\]/g, '_');
    res.set({
      'Content-Type': access.attachment.mimeType,
      'Content-Disposition': `inline; filename="${safeFileName}"`,
      'Content-Length': String(access.attachment.sizeBytes),
    });
    return new StreamableFile(access.stream);
  }
}
