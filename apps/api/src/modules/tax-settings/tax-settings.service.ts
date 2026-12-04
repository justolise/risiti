import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { OrgSettings, WhtRateItem } from '@risiti/shared';
import Decimal from 'decimal.js';
import { normaliseKraPin } from '../../common/validators';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CreateWhtRateDto,
  UpdateOrgSettingsDto,
  UpdateWhtRateDto,
} from './dto/tax-settings.dto';

type WhtRateRow = Prisma.WhtRateGetPayload<Record<string, never>>;

function parseRate(raw: string, fieldName: string): Decimal {
  const trimmed = raw.trim();
  if (!/^\d+(?:\.\d{1,4})?$/.test(trimmed)) {
    throw new BadRequestException(`${fieldName} must be a decimal between 0 and 1 (up to 4 decimal places).`);
  }
  const value = new Decimal(trimmed);
  if (!value.isFinite() || value.lt(0) || value.gt(1)) {
    throw new BadRequestException(`${fieldName} must be between 0 and 1.`);
  }
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

function parseThreshold(raw: string): Decimal {
  const trimmed = raw.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    throw new BadRequestException('Threshold must be a non-negative amount with up to 2 decimal places.');
  }
  const value = new Decimal(trimmed);
  if (!value.isFinite() || value.lt(0)) {
    throw new BadRequestException('Threshold cannot be negative.');
  }
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

@Injectable()
export class TaxSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  private toWhtRateItem(row: WhtRateRow): WhtRateItem {
    return {
      id: row.id,
      category: row.category,
      rate: new Decimal(row.rate.toString()).toFixed(4),
      thresholdKes: new Decimal(row.thresholdKes.toString()).toFixed(2),
      note: row.note,
    };
  }

  async listWhtRates(orgId: string): Promise<WhtRateItem[]> {
    const rows = await this.prisma.whtRate.findMany({
      where: { orgId },
      orderBy: { category: 'asc' },
    });
    return rows.map((row) => this.toWhtRateItem(row));
  }

  async createWhtRate(orgId: string, dto: CreateWhtRateDto): Promise<WhtRateItem> {
    const rate = parseRate(dto.rate, 'WHT rate');
    const threshold = dto.thresholdKes ? parseThreshold(dto.thresholdKes) : new Decimal(0);

    const existing = await this.prisma.whtRate.findFirst({
      where: { orgId, category: dto.category },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('A WHT rate for this category already exists.');
    }

    const created = await this.prisma.whtRate.create({
      data: {
        orgId,
        category: dto.category,
        rate: rate.toFixed(4),
        thresholdKes: threshold.toFixed(2),
        note: dto.note ?? null,
      },
    });
    return this.toWhtRateItem(created);
  }

  async updateWhtRate(orgId: string, id: string, dto: UpdateWhtRateDto): Promise<WhtRateItem> {
    const existing = await this.prisma.whtRate.findFirst({
      where: { id, orgId },
    });
    if (!existing) {
      throw new NotFoundException('WHT rate not found');
    }

    if (dto.category && dto.category !== existing.category) {
      const duplicate = await this.prisma.whtRate.findFirst({
        where: { orgId, category: dto.category, id: { not: existing.id } },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException('A WHT rate for this category already exists.');
      }
    }

    const rate = dto.rate !== undefined ? parseRate(dto.rate, 'WHT rate') : undefined;
    const threshold =
      dto.thresholdKes !== undefined ? parseThreshold(dto.thresholdKes) : undefined;

    const updated = await this.prisma.whtRate.update({
      where: { id: existing.id },
      data: {
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(rate !== undefined ? { rate: rate.toFixed(4) } : {}),
        ...(threshold !== undefined ? { thresholdKes: threshold.toFixed(2) } : {}),
        ...(dto.note !== undefined ? { note: dto.note } : {}),
      },
    });
    return this.toWhtRateItem(updated);
  }

  async deleteWhtRate(orgId: string, id: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.whtRate.findFirst({
      where: { id, orgId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('WHT rate not found');
    }

    await this.prisma.whtRate.delete({ where: { id: existing.id } });
    return { deleted: true };
  }

  async getOrgSettings(orgId: string): Promise<OrgSettings> {
    const org = await this.prisma.organization.findFirst({
      where: { id: orgId },
      select: { id: true, name: true, kraPin: true, corporateTaxRate: true },
    });
    if (!org) {
      throw new NotFoundException('Organisation not found');
    }

    return {
      id: org.id,
      name: org.name,
      kraPin: org.kraPin,
      corporateTaxRate: new Decimal(org.corporateTaxRate.toString()).toFixed(4),
    };
  }

  async updateOrgSettings(orgId: string, dto: UpdateOrgSettingsDto): Promise<OrgSettings> {
    const existing = await this.prisma.organization.findFirst({
      where: { id: orgId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Organisation not found');
    }

    const corporateTaxRate =
      dto.corporateTaxRate !== undefined
        ? parseRate(dto.corporateTaxRate, 'Corporate tax rate')
        : undefined;

    const kraPin =
      dto.kraPin === undefined ? undefined : dto.kraPin ? normaliseKraPin(dto.kraPin) : null;

    const updated = await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(kraPin !== undefined ? { kraPin } : {}),
        ...(corporateTaxRate !== undefined
          ? { corporateTaxRate: corporateTaxRate.toFixed(4) }
          : {}),
      },
      select: { id: true, name: true, kraPin: true, corporateTaxRate: true },
    });

    return {
      id: updated.id,
      name: updated.name,
      kraPin: updated.kraPin,
      corporateTaxRate: new Decimal(updated.corporateTaxRate.toString()).toFixed(4),
    };
  }
}
