import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  AttachmentItem,
  EtimsLinkResult,
  PortalAcceptVoucherResponse,
  PortalOtpResponse,
  PortalPayload,
  PortalVoucherItem,
} from '@risiti/shared';
import { SMS_PROVIDER_TOKEN, type SmsProvider } from '../../adapters/sms/sms.provider';
import { decryptField, encryptField, maskId, maskPhone } from '../../common/crypto';
import { toMoneyString } from '../../common/money';
import { generateOtp, hashOtp, verifyOtp } from '../../common/otp';
import { normaliseKraPin } from '../../common/validators';
import { env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ExpensesService } from '../expenses/expenses.service';
import { buildStorageKey, validateAttachmentFile } from '../storage/file-validation';
import { STORAGE_SERVICE, type StorageService } from '../storage/storage.interface';
import { VouchersService } from '../vouchers/vouchers.service';
import {
  PORTAL_DOCUMENT_KINDS,
  type AcceptPortalVoucherDto,
  type PortalDocumentKind,
  type SubmitPortalEtimsDto,
  type UpdatePortalProfileDto,
} from './dto/portal.dto';
import type { PortalContext } from './portal-token.guard';

const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject(SMS_PROVIDER_TOKEN) private readonly smsProvider: SmsProvider,
    private readonly expensesService: ExpensesService,
    private readonly vouchersService: VouchersService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  private maskStoredNationalId(encrypted: string | null): string | null {
    if (!encrypted) return null;
    try {
      return maskId(decryptField(encrypted));
    } catch {
      return '****';
    }
  }

  async getPortalData(ctx: PortalContext): Promise<PortalPayload> {
    const [supplier, invite, attachments, vouchers, expenses] = await Promise.all([
      this.prisma.supplier.findFirst({
        where: { id: ctx.supplierId, orgId: ctx.orgId, deletedAt: null },
        include: { org: { select: { name: true } } },
      }),
      this.prisma.supplierInvite.findFirst({
        where: { id: ctx.inviteId, orgId: ctx.orgId, supplierId: ctx.supplierId },
        select: { expiresAt: true, openedAt: true },
      }),
      this.prisma.attachment.findMany({
        where: {
          orgId: ctx.orgId,
          supplierId: ctx.supplierId,
          kind: { in: [...PORTAL_DOCUMENT_KINDS] },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          kind: true,
          fileName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      }),
      this.prisma.voucher.findMany({
        where: {
          orgId: ctx.orgId,
          status: { in: ['ISSUED', 'ACCEPTED'] },
          expense: { supplierId: ctx.supplierId, deletedAt: null },
        },
        include: {
          expense: { select: { description: true, date: true } },
        },
        orderBy: { issuedAt: 'desc' },
      }),
      this.prisma.expense.findMany({
        where: { orgId: ctx.orgId, supplierId: ctx.supplierId, deletedAt: null },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        take: 50,
        select: {
          id: true,
          description: true,
          date: true,
          amount: true,
          docStatus: true,
          etimsInvoiceNo: true,
          etimsVerifiedAt: true,
        },
      }),
    ]);

    if (!supplier || !invite) {
      throw new NotFoundException('This link is not valid or has expired.');
    }

    const demoMode = process.env.DEMO_MODE === 'true' || env.DEMO_MODE;
    return {
      demoMode,
      organization: {
        name: supplier.org.name,
      },
      supplier: {
        id: supplier.id,
        name: supplier.name,
        phone: maskPhone(supplier.phone),
        email: supplier.email,
        kraPin: supplier.kraPin,
        nationalIdMasked: this.maskStoredNationalId(supplier.nationalId),
        hasNationalId: Boolean(supplier.nationalId),
        etimsReady: supplier.etimsReady,
        consentAt: supplier.consentAt ? supplier.consentAt.toISOString() : null,
        status: supplier.status,
      },
      attachments: attachments.map((att) => ({
        id: att.id,
        kind: att.kind,
        fileName: att.fileName,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
        createdAt: att.createdAt.toISOString(),
      })),
      vouchers: vouchers.map((v) => ({
        id: v.id,
        number: v.number,
        status: v.status,
        grossAmount: toMoneyString(v.grossAmount.toString()),
        whtRate: v.whtRate.toString(),
        whtAmount: toMoneyString(v.whtAmount.toString()),
        netPayable: toMoneyString(v.netPayable.toString()),
        issuedAt: v.issuedAt.toISOString(),
        acceptedAt: v.acceptedAt ? v.acceptedAt.toISOString() : null,
        acceptedByName: v.acceptedByName,
        expenseDescription: v.expense.description,
        expenseDate: v.expense.date.toISOString().slice(0, 10),
      })),
      expenses: expenses.map((e) => ({
        id: e.id,
        description: e.description,
        date: e.date.toISOString().slice(0, 10),
        amount: toMoneyString(e.amount.toString()),
        docStatus: e.docStatus,
        etimsInvoiceNo: e.etimsInvoiceNo,
        etimsVerifiedAt: e.etimsVerifiedAt ? e.etimsVerifiedAt.toISOString() : null,
      })),
      invite: {
        expiresAt: invite.expiresAt.toISOString(),
        openedAt: invite.openedAt ? invite.openedAt.toISOString() : null,
      },
    };
  }

  async updateProfile(
    ctx: PortalContext,
    dto: UpdatePortalProfileDto,
    ip: string | null,
  ): Promise<PortalPayload> {
    const existing = await this.prisma.supplier.findFirst({
      where: { id: ctx.supplierId, orgId: ctx.orgId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('This link is not valid or has expired.');
    }

    const nextKraPin =
      dto.kraPin === undefined ? undefined : dto.kraPin ? normaliseKraPin(dto.kraPin) : null;
    const nextNationalId =
      dto.nationalId === undefined
        ? undefined
        : dto.nationalId
          ? encryptField(dto.nationalId.trim())
          : null;
    const nextConsentAt =
      dto.consent === true && !existing.consentAt ? new Date() : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.supplier.update({
        where: { id: existing.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.email !== undefined
            ? { email: dto.email ? dto.email.toLowerCase() : null }
            : {}),
          ...(nextKraPin !== undefined ? { kraPin: nextKraPin } : {}),
          ...(nextNationalId !== undefined ? { nationalId: nextNationalId } : {}),
          ...(dto.etimsReady !== undefined ? { etimsReady: dto.etimsReady } : {}),
          ...(nextConsentAt !== undefined ? { consentAt: nextConsentAt } : {}),
        },
      });

      if (this.audit) {
        await this.audit.log(
          {
            orgId: ctx.orgId,
            actorType: 'SUPPLIER',
            actorId: ctx.supplierId,
            action: 'supplier_portal.profile_updated',
            entity: 'Supplier',
            entityId: ctx.supplierId,
            before: {
              name: existing.name,
              email: existing.email,
              kraPin: existing.kraPin,
              hasNationalId: Boolean(existing.nationalId),
              etimsReady: existing.etimsReady,
              consentAt: existing.consentAt ? existing.consentAt.toISOString() : null,
            },
            after: {
              ...(dto.name !== undefined ? { name: dto.name } : {}),
              ...(dto.email !== undefined ? { email: dto.email } : {}),
              ...(nextKraPin !== undefined ? { kraPin: nextKraPin } : {}),
              ...(nextNationalId !== undefined ? { hasNationalId: Boolean(nextNationalId) } : {}),
              ...(dto.etimsReady !== undefined ? { etimsReady: dto.etimsReady } : {}),
              ...(nextConsentAt !== undefined ? { consentAt: nextConsentAt.toISOString() } : {}),
            },
            ip,
          },
          tx,
        );
      }
    });

    if (nextKraPin !== undefined || nextNationalId !== undefined) {
      await this.expensesService.recomputeStatusesForSupplier(ctx.supplierId, ctx.orgId);
    }

    return this.getPortalData(ctx);
  }

  async uploadDocument(
    ctx: PortalContext,
    file: Express.Multer.File | undefined,
    kind: PortalDocumentKind,
    ip: string | null,
  ): Promise<AttachmentItem> {
    if (!(PORTAL_DOCUMENT_KINDS as readonly string[]).includes(kind)) {
      throw new BadRequestException('Document type must be PIN_CERT or SUPPLIER_ID.');
    }

    const validated = validateAttachmentFile(file);
    const storageKey = buildStorageKey(ctx.orgId, 'suppliers', ctx.supplierId, validated.ext);

    await this.storage.put({
      key: storageKey,
      body: file!.buffer,
      contentType: validated.mimeType,
    });

    const created = await this.prisma.attachment.create({
      data: {
        orgId: ctx.orgId,
        supplierId: ctx.supplierId,
        kind,
        storageKey,
        fileName: file!.originalname || `document.${validated.ext}`,
        mimeType: validated.mimeType,
        sizeBytes: file!.size,
        uploadedBy: null,
      },
    });

    if (this.audit) {
      await this.audit.log({
        orgId: ctx.orgId,
        actorType: 'SUPPLIER',
        actorId: ctx.supplierId,
        action: 'supplier_portal.document_uploaded',
        entity: 'Attachment',
        entityId: created.id,
        after: {
          kind: created.kind,
          fileName: created.fileName,
          sizeBytes: created.sizeBytes,
        },
        ip,
      });
    }

    return {
      id: created.id,
      kind: created.kind,
      fileName: created.fileName,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async requestVoucherOtp(
    ctx: PortalContext,
    voucherId: string,
    ip: string | null,
  ): Promise<PortalOtpResponse> {
    const voucher = await this.prisma.voucher.findFirst({
      where: {
        id: voucherId,
        orgId: ctx.orgId,
        expense: { supplierId: ctx.supplierId, deletedAt: null },
      },
      select: {
        id: true,
        number: true,
        status: true,
        netPayable: true,
      },
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found');
    }
    if (voucher.status !== 'ISSUED') {
      throw new BadRequestException(
        'Only issued vouchers awaiting acceptance can request a verification code.',
      );
    }

    const supplier = await this.prisma.supplier.findFirst({
      where: { id: ctx.supplierId, orgId: ctx.orgId, deletedAt: null },
      select: { id: true, phone: true },
    });
    if (!supplier) {
      throw new NotFoundException('This link is not valid or has expired.');
    }

    const code = generateOtp(6);
    const codeHash = hashOtp(code);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

    await this.prisma.$transaction(async (tx) => {
      await tx.voucherOtp.updateMany({
        where: { voucherId: voucher.id, supplierId: ctx.supplierId, usedAt: null },
        data: { usedAt: now },
      });

      const createdOtp = await tx.voucherOtp.create({
        data: {
          voucherId: voucher.id,
          supplierId: ctx.supplierId,
          codeHash,
          expiresAt,
        },
      });

      if (this.audit) {
        await this.audit.log(
          {
            orgId: ctx.orgId,
            actorType: 'SUPPLIER',
            actorId: ctx.supplierId,
            action: 'voucher_otp.requested',
            entity: 'Voucher',
            entityId: voucher.id,
            after: {
              otpId: createdOtp.id,
              expiresAt: expiresAt.toISOString(),
            },
            ip,
          },
          tx,
        );
      }
    });

    const netAmount = toMoneyString(voucher.netPayable.toString());
    await this.smsProvider.send(
      supplier.phone,
      `Risiti: Your code to accept voucher ${voucher.number} (KES ${netAmount}) is ${code}. It expires in 10 minutes.`,
    );

    const demoMode = process.env.DEMO_MODE === 'true' || env.DEMO_MODE;
    const nodeEnv = process.env.NODE_ENV ?? env.NODE_ENV;
    const exposeDevOtp = demoMode || (nodeEnv !== 'production' && env.SMS_DRIVER === 'console');
    return {
      voucherId: voucher.id,
      expiresAt: expiresAt.toISOString(),
      ...(exposeDevOtp ? { devOtp: code } : {}),
    };
  }

  async acceptVoucher(
    ctx: PortalContext,
    voucherId: string,
    dto: AcceptPortalVoucherDto,
    ip: string | null,
  ): Promise<PortalAcceptVoucherResponse> {
    const voucher = await this.prisma.voucher.findFirst({
      where: {
        id: voucherId,
        orgId: ctx.orgId,
        expense: { supplierId: ctx.supplierId, deletedAt: null },
      },
      include: {
        expense: { select: { description: true, date: true } },
      },
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found');
    }
    if (voucher.status !== 'ISSUED') {
      throw new BadRequestException('This voucher cannot be accepted in its current status.');
    }

    const otp = await this.prisma.voucherOtp.findFirst({
      where: {
        voucherId: voucher.id,
        supplierId: ctx.supplierId,
        usedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp) {
      throw new BadRequestException('Request a 6-digit verification code first.');
    }
    if (otp.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('That verification code has expired. Request a new code.');
    }
    if (otp.attempts >= MAX_OTP_ATTEMPTS) {
      throw new BadRequestException(
        'Too many incorrect code attempts. Request a new verification code.',
      );
    }

    if (!verifyOtp(dto.code, otp.codeHash)) {
      const updatedOtp = await this.prisma.voucherOtp.update({
        where: { id: otp.id },
        data: { attempts: { increment: 1 } },
        select: { attempts: true },
      });

      if (this.audit) {
        await this.audit.log({
          orgId: ctx.orgId,
          actorType: 'SUPPLIER',
          actorId: ctx.supplierId,
          action: 'voucher_otp.failed',
          entity: 'Voucher',
          entityId: voucher.id,
          after: { attempts: updatedOtp.attempts },
          ip,
        });
      }

      if (updatedOtp.attempts >= MAX_OTP_ATTEMPTS) {
        throw new BadRequestException(
          'Too many incorrect code attempts. Request a new verification code.',
        );
      }
      throw new BadRequestException('That verification code is incorrect. Check and try again.');
    }

    const now = new Date();
    const updatedVoucher = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.voucherOtp.updateMany({
        where: { id: otp.id, usedAt: null },
        data: { usedAt: now },
      });
      if (consumed.count === 0) {
        throw new BadRequestException('This verification code has already been used.');
      }

      const nextVoucher = await tx.voucher.update({
        where: { id: voucher.id },
        data: {
          status: 'ACCEPTED',
          acceptedAt: now,
          acceptedByName: dto.acceptedByName,
          acceptedIp: ip,
        },
        include: {
          expense: { select: { description: true, date: true } },
        },
      });

      if (this.audit) {
        await this.audit.log(
          {
            orgId: ctx.orgId,
            actorType: 'SUPPLIER',
            actorId: ctx.supplierId,
            action: 'voucher.accepted',
            entity: 'Voucher',
            entityId: voucher.id,
            before: { status: voucher.status },
            after: {
              status: 'ACCEPTED',
              acceptedByName: dto.acceptedByName,
              acceptedAt: now.toISOString(),
            },
            ip,
          },
          tx,
        );
      }

      return nextVoucher;
    });

    await this.vouchersService.regeneratePdf(ctx.orgId, voucher.id);
    await this.expensesService.recomputeExpenseStatus(voucher.expenseId, ctx.orgId);

    const item: PortalVoucherItem = {
      id: updatedVoucher.id,
      number: updatedVoucher.number,
      status: updatedVoucher.status,
      grossAmount: toMoneyString(updatedVoucher.grossAmount.toString()),
      whtRate: updatedVoucher.whtRate.toString(),
      whtAmount: toMoneyString(updatedVoucher.whtAmount.toString()),
      netPayable: toMoneyString(updatedVoucher.netPayable.toString()),
      issuedAt: updatedVoucher.issuedAt.toISOString(),
      acceptedAt: updatedVoucher.acceptedAt ? updatedVoucher.acceptedAt.toISOString() : null,
      acceptedByName: updatedVoucher.acceptedByName,
      expenseDescription: updatedVoucher.expense.description,
      expenseDate: updatedVoucher.expense.date.toISOString().slice(0, 10),
    };

    return {
      voucher: item,
      otpUsedAt: now.toISOString(),
    };
  }

  async submitEtims(
    ctx: PortalContext,
    dto: SubmitPortalEtimsDto,
    ip: string | null,
  ): Promise<EtimsLinkResult> {
    return this.expensesService.verifyAndLinkEtims({
      orgId: ctx.orgId,
      expenseId: dto.expenseId,
      invoiceNo: dto.invoiceNo,
      actorType: 'SUPPLIER',
      actorId: ctx.supplierId,
      expectedSupplierId: ctx.supplierId,
      ip,
    });
  }
}
