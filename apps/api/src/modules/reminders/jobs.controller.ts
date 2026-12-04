import { Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { CurrentUser, type AuthUser } from '../../common/current-user.decorator';
import { RemindersService } from './reminders.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
@Controller('jobs')
export class JobsController {
  constructor(private readonly reminders: RemindersService) {}

  @Post('run-reminders')
  runReminders(@CurrentUser() user: AuthUser) {
    return this.reminders.runDemoRemindersForOrg(user.orgId);
  }
}
