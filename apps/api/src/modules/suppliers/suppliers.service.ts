import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  SUPPLIER_ATTACHMENT_KINDS,
  type AttachmentItem,
  type AttachmentKind,
  type CreateInviteResponse,
  type InviteState,
  type PaginatedResult,
  type SupplierDetail,
  type SupplierInviteInfo,
  type SupplierListItem,
  type SupplierSummary,
} from '@risiti/shared';
import { SMS_PROVIDER_TOKEN, type SmsProvider } from '../../adapters/sms/sms.provider';
import { decryptField, encryptField, maskId, maskPhone } from '../../common/crypto';
import { sumMoney, toMoneyString } from '../../common/money';
import { generateToken, hashToken } from '../../common/token';
import { normaliseKenyanPhone, normaliseKraPin } from '../../common/validators';
import { env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ExpensesService } from '../expenses/expenses.service';
import { buildStorageKey, validateAttachmentFile } from '../storage/file-validation';
import { STORAGE_SERVICE, type StorageService } from '../storage/storage.interface';
import type {
  CreateSupplierDto,
  ListSuppliersQueryDto,
  UpdateSupplierDto,
} from './dto/supplier.dto';

type SupplierRecord = Prisma.SupplierGetPayload<Record<string, never>>;
type SupplierWithAttachments = Prisma.SupplierGetPayload<{
  include: {
    attachments: {
      select: {
        id: true;
        kind: true;
        fileName: true;
        mimeType: true;
        sizeBytes: true;
        createdAt: true;
      };
    };
  };
}>;

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly expensesService: ExpensesService,
    @Optional() @Inject(SMS_PROVIDER_TOKEN) private readonly smsProvider?: SmsProvider,
    @Optional() private readonly audit?: AuditService,
  ) {}

  private normalisePhoneOrThrow(raw: string): string {
    try {
      return normaliseKenyanPhone(raw);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Invalid phone number');
    }
  }

  private safeDecryptNationalId(encrypted: string | null): string | null {
    if (!encrypted) return null;
    return decryptField(encrypted);
  }

  private toListItem(row: SupplierRecord): SupplierListItem {
    const plainNationalId = this.safeDecryptNationalId(row.nationalId);
    return {
      id: row.id,
      name: row.name,
      phone: maskPhone(row.phone),
      email: row.email,
      kraPin: row.kraPin,
      nationalId: plainNationalId ? maskId(plainNationalId) : null,
      category: row.category,
      status: row.status,
      etimsReady: row.etimsReady,
      hasIdentity: Boolean(row.kraPin || row.nationalId),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toDetail(row: SupplierWithAttachments): SupplierDetail {
    const plainNationalId = this.safeDecryptNationalId(row.nationalId);
    const attachments: AttachmentItem[] = row.attachments.map((att) => ({
      id: att.id,
      kind: att.kind,
      fileName: att.fileName,
      mimeType: att.mimeType,
      sizeBytes: att.sizeBytes,
      createdAt: att.createdAt.toISOString(),
    }));
    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      kraPin: row.kraPin,
      nationalId: plainNationalId,
      category: row.category,
      status: row.status,
      etimsReady: row.etimsReady,
      hasIdentity: Boolean(row.kraPin || row.nationalId),
      notes: row.notes,
      consentAt: row.consentAt ? row.consentAt.toISOString() : null,
      attachments,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async assertPhoneAvailable(
    orgId: string,
    phone: string,
    excludeId?: string,
  ): Promise<void> {
    const existing = await this.prisma.supplier.findFirst({
      where: {
        orgId,
        phone,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('A supplier with this phone number already exists.');
    }
  }

  async list(orgId: string, query: ListSuppliersQueryDto): Promise<PaginatedResult<SupplierListItem>> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 25, 100);
    const skip = (page - 1) * pageSize;

    const where: Prisma.SupplierWhereInput = {
      orgId,
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { phone: { contains: query.q } },
              { email: { contains: query.q, mode: 'insensitive' } },
              { kraPin: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.supplier.findMany({
        where,
        orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.supplier.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.toListItem(row)),
      page,
      pageSize,
      total,
    };
  }

  async create(orgId: string, dto: CreateSupplierDto): Promise<SupplierDetail> {
    const phone = this.normalisePhoneOrThrow(dto.phone);
    await this.assertPhoneAvailable(orgId, phone);

    const kraPin = dto.kraPin ? normaliseKraPin(dto.kraPin) : null;
    const nationalId = dto.nationalId ? encryptField(dto.nationalId.trim()) : null;

    const created = await this.prisma.supplier.create({
      data: {
        orgId,
        name: dto.name,
        phone,
        email: dto.email?.toLowerCase() ?? null,
        kraPin,
        nationalId,
        category: dto.category ?? null,
        status: dto.status ?? 'INFORMAL',
        notes: dto.notes ?? null,
        etimsReady: dto.etimsReady ?? false,
      },
      include: {
        attachments: {
          select: {
            id: true,
            kind: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
        },
      },
    });

    return this.toDetail(created);
  }

  async getById(orgId: string, id: string): Promise<SupplierDetail> {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, orgId, deletedAt: null },
      include: {
        attachments: {
          select: {
            id: true,
            kind: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }
    return this.toDetail(supplier);
  }

  async update(orgId: string, id: string, dto: UpdateSupplierDto): Promise<SupplierDetail> {
    const existing = await this.prisma.supplier.findFirst({
      where: { id, orgId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Supplier not found');
    }

    let phone: string | undefined;
    if (dto.phone !== undefined) {
      phone = this.normalisePhoneOrThrow(dto.phone);
      if (phone !== existing.phone) {
        await this.assertPhoneAvailable(orgId, phone, existing.id);
      }
    }

    const nextKraPin =
      dto.kraPin === undefined ? undefined : dto.kraPin ? normaliseKraPin(dto.kraPin) : null;
    const nextNationalId =
      dto.nationalId === undefined
        ? undefined
        : dto.nationalId
          ? encryptField(dto.nationalId.trim())
          : null;

    const updated = await this.prisma.supplier.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(dto.email !== undefined ? { email: dto.email ? dto.email.toLowerCase() : null } : {}),
        ...(nextKraPin !== undefined ? { kraPin: nextKraPin } : {}),
        ...(nextNationalId !== undefined ? { nationalId: nextNationalId } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        ...(dto.etimsReady !== undefined ? { etimsReady: dto.etimsReady } : {}),
      },
      include: {
        attachments: {
          select: {
            id: true,
            kind: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    const identityChanged = dto.kraPin !== undefined || dto.nationalId !== undefined;
    if (identityChanged) {
      await this.expensesService.recomputeStatusesForSupplier(existing.id, orgId);
    }

    return this.toDetail(updated);
  }

  async softDelete(orgId: string, id: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.supplier.findFirst({
      where: { id, orgId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Supplier not found');
    }

    await this.prisma.supplier.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    return { deleted: true };
  }

  async getSummary(orgId: string, id: string): Promise<SupplierSummary> {
    const existing = await this.prisma.supplier.findFirst({
      where: { id, orgId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Supplier not found');
    }

    const expenses = await this.prisma.expense.findMany({
      where: { orgId, supplierId: id, deletedAt: null },
      select: { amount: true, docStatus: true },
    });

    const totalSpend = sumMoney(expenses.map((e) => e.amount.toString()));
    const atRiskAmount = sumMoney(
      expenses.filter((e) => e.docStatus === 'AT_RISK').map((e) => e.amount.toString()),
    );

    return {
      totalSpend: toMoneyString(totalSpend),
      atRiskAmount: toMoneyString(atRiskAmount),
      expenseCount: expenses.length,
    };
  }

  async addAttachment(
    orgId: string,
    supplierId: string,
    userId: string,
    file: Express.Multer.File | undefined,
    kind: AttachmentKind,
  ): Promise<AttachmentItem> {
    if (!(SUPPLIER_ATTACHMENT_KINDS as readonly string[]).includes(kind)) {
      throw new BadRequestException(
        `Supplier attachments must be one of: ${SUPPLIER_ATTACHMENT_KINDS.join(', ')}`,
      );
    }

    const supplier = await this.prisma.supplier.findFirst({
      where: { id: supplierId, orgId, deletedAt: null },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const validated = validateAttachmentFile(file);
    const storageKey = buildStorageKey(orgId, 'suppliers', supplierId, validated.ext);

    await this.storage.put({
      key: storageKey,
      body: file!.buffer,
      contentType: validated.mimeType,
    });

    const created = await this.prisma.attachment.create({
      data: {
        orgId,
        supplierId,
        kind,
        storageKey,
        fileName: file!.originalname || `attachment.${validated.ext}`,
        mimeType: validated.mimeType,
        sizeBytes: file!.size,
        uploadedBy: userId,
      },
    });

    return {
      id: created.id,
      kind: created.kind,
      fileName: created.fileName,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      createdAt: created.createdAt.toISOString(),
    };
  }

  private toInviteInfo(
    invite: {
      id: string;
      expiresAt: Date;
      openedAt: Date | null;
      revokedAt: Date | null;
      remindersSent: number;
      createdAt: Date;
    } | null,
  ): SupplierInviteInfo {
    if (!invite) {
      return {
        id: null,
        state: 'NONE',
        expiresAt: null,
        openedAt: null,
        revokedAt: null,
        remindersSent: 0,
        createdAt: null,
      };
    }

    let state: InviteState = 'ACTIVE';
    if (invite.revokedAt) {
      state = 'REVOKED';
    } else if (invite.expiresAt.getTime() <= Date.now()) {
      state = 'EXPIRED';
    }

    return {
      id: invite.id,
      state,
      expiresAt: invite.expiresAt.toISOString(),
      openedAt: invite.openedAt ? invite.openedAt.toISOString() : null,
      revokedAt: invite.revokedAt ? invite.revokedAt.toISOString() : null,
      remindersSent: invite.remindersSent,
      createdAt: invite.createdAt.toISOString(),
    };
  }

  async createInvite(
    orgId: string,
    supplierId: string,
    userId: string,
    options?: { sendSms?: boolean; ip?: string | null },
  ): Promise<CreateInviteResponse> {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: supplierId, orgId, deletedAt: null },
      select: {
        id: true,
        name: true,
        phone: true,
        status: true,
        org: { select: { name: true } },
      },
    });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const rawToken = generateToken(32);
    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const shouldSendSms = Boolean(options?.sendSms);

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.supplierInvite.updateMany({
        where: {
          supplierId,
          orgId,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now },
      });

      const invite = await tx.supplierInvite.create({
        data: {
          supplierId,
          orgId,
          tokenHash,
          expiresAt,
          createdById: userId,
          remindersSent: shouldSendSms ? 1 : 0,
        },
      });

      if (supplier.status === 'INFORMAL') {
        await tx.supplier.update({
          where: { id: supplierId },
          data: { status: 'PENDING' },
        });
      }

      if (this.audit) {
        await this.audit.log(
          {
            orgId,
            actorType: 'USER',
            actorId: userId,
            action: 'supplier_invite.created',
            entity: 'SupplierInvite',
            entityId: invite.id,
            after: {
              supplierId,
              expiresAt: invite.expiresAt.toISOString(),
              sendSms: shouldSendSms,
            },
            ip: options?.ip ?? null,
          },
          tx,
        );
      }

      return invite;
    });

    const portalBase = env.PORTAL_BASE_URL.replace(/\/+$/, '');
    const portalUrl = `${portalBase}/portal/${rawToken}`;

    let smsSent = false;
    if (shouldSendSms && this.smsProvider) {
      const smsText = `${supplier.org.name} invited you to confirm your supplier details and vouchers on Risiti: ${portalUrl}`;
      const smsRes = await this.smsProvider.send(supplier.phone, smsText);
      smsSent = smsRes.delivered;
    }

    return {
      invite: this.toInviteInfo(created),
      portalUrl,
      expiresAt: created.expiresAt.toISOString(),
      smsSent,
    };
  }

  async revokeInvite(
    orgId: string,
    supplierId: string,
    userId: string,
    ip?: string | null,
  ): Promise<SupplierInviteInfo> {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: supplierId, orgId, deletedAt: null },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.supplierInvite.updateMany({
        where: { supplierId, orgId, revokedAt: null },
        data: { revokedAt: now },
      });

      if (this.audit) {
        await this.audit.log(
          {
            orgId,
            actorType: 'USER',
            actorId: userId,
            action: 'supplier_invite.revoked',
            entity: 'Supplier',
            entityId: supplierId,
            after: { revokedAt: now.toISOString() },
            ip: ip ?? null,
          },
          tx,
        );
      }
    });

    return this.getInviteStatus(orgId, supplierId);
  }

  async getInviteStatus(orgId: string, supplierId: string): Promise<SupplierInviteInfo> {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: supplierId, orgId, deletedAt: null },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const latest = await this.prisma.supplierInvite.findFirst({
      where: { supplierId, orgId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        expiresAt: true,
        openedAt: true,
        revokedAt: true,
        remindersSent: true,
        createdAt: true,
      },
    });

    return this.toInviteInfo(latest);
  }
}
