import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { CurrentUser, type AuthUser } from '../../common/current-user.decorator';
import {
  CreateWhtRateDto,
  UpdateOrgSettingsDto,
  UpdateWhtRateDto,
} from './dto/tax-settings.dto';
import { TaxSettingsService } from './tax-settings.service';

@UseGuards(JwtAuthGuard)
@Controller()
export class TaxSettingsController {
  constructor(private readonly settings: TaxSettingsService) {}

  @Get('wht-rates')
  listWhtRates(@CurrentUser() user: AuthUser) {
    return this.settings.listWhtRates(user.orgId);
  }

  @UseGuards(RolesGuard)
  @Roles('OWNER')
  @Post('wht-rates')
  createWhtRate(@CurrentUser() user: AuthUser, @Body() dto: CreateWhtRateDto) {
    return this.settings.createWhtRate(user.orgId, dto);
  }

  @UseGuards(RolesGuard)
  @Roles('OWNER')
  @Patch('wht-rates/:id')
  updateWhtRate(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWhtRateDto,
  ) {
    return this.settings.updateWhtRate(user.orgId, id, dto);
  }

  @UseGuards(RolesGuard)
  @Roles('OWNER')
  @Delete('wht-rates/:id')
  deleteWhtRate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.settings.deleteWhtRate(user.orgId, id);
  }

  @Get('org/settings')
  getOrgSettings(@CurrentUser() user: AuthUser) {
    return this.settings.getOrgSettings(user.orgId);
  }

  @UseGuards(RolesGuard)
  @Roles('OWNER')
  @Patch('org/settings')
  updateOrgSettings(@CurrentUser() user: AuthUser, @Body() dto: UpdateOrgSettingsDto) {
    return this.settings.updateOrgSettings(user.orgId, dto);
  }
}
