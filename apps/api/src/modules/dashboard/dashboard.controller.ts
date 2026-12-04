import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../common/current-user.decorator';
import { DashboardService } from './dashboard.service';
import {
  DashboardActionQueueQueryDto,
  DashboardRangeQueryDto,
  DashboardTopSuppliersQueryDto,
  DashboardTrendQueryDto,
} from './dto/dashboard.dto';

@UseGuards(JwtAuthGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  getSummary(@CurrentUser() user: AuthUser, @Query() query: DashboardRangeQueryDto) {
    return this.dashboard.getSummary(user.orgId, query);
  }

  @Get('trend')
  getTrend(@CurrentUser() user: AuthUser, @Query() query: DashboardTrendQueryDto) {
    return this.dashboard.getTrend(user.orgId, query.months ?? 6);
  }

  @Get('top-risk-suppliers')
  getTopRiskSuppliers(
    @CurrentUser() user: AuthUser,
    @Query() query: DashboardTopSuppliersQueryDto,
  ) {
    return this.dashboard.getTopRiskSuppliers(user.orgId, query);
  }

  @Get('action-queue')
  getActionQueue(
    @CurrentUser() user: AuthUser,
    @Query() query: DashboardActionQueueQueryDto,
  ) {
    return this.dashboard.getActionQueue(user.orgId, query.limit ?? 10);
  }
}
