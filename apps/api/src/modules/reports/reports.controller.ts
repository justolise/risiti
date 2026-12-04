import {
  Controller,
  Get,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../common/current-user.decorator';
import { getRequestIp } from '../../common/request-ip';
import { ExposureReportQueryDto } from './dto/report.dto';
import { ReportsService } from './reports.service';

@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('exposure')
  async getExposureReport(
    @CurrentUser() user: AuthUser,
    @Query() query: ExposureReportQueryDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.reports.generateExposureReport({
      orgId: user.orgId,
      userId: user.id,
      from: query.from,
      to: query.to,
      format: query.format ?? 'json',
      ip: getRequestIp(req),
    });

    if (result.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${result.fileName}"`,
      );
      return new StreamableFile(result.buffer);
    }

    return result.data;
  }
}
