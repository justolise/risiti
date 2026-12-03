import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ATTACHMENT_KINDS,
  EXPENSE_ATTACHMENT_KINDS,
  type AttachmentCounts,
  type AttachmentItem,
  type AttachmentKind,
  type AuditActorType,
  type DocStatus,
  type EtimsLinkResult,
  type ExpenseDetail,
  type ExpenseListItem,
  type KraVerifyStatus,
  type PaginatedResult,
} from '@risiti/shared';
import type { Readable } from 'node:stream';
import {
  KRA_ADAPTER_TOKEN,
  toKraVerifyResult,
  type KraAdapter,
} from '../../adapters/kra/kra.adapter';
import {
  computeDocStatus,
  hasActiveVoucherStatus,
  hasRecordedPaymentProof,
} from '../../common/doc-status';
import { validateInvoiceNo } from '../../common/etims';
import { parseAmount, toMoneyString } from '../../common/money';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { buildStorageKey, validateAttachmentFile } from '../storage/file-validation';
import { STORAGE_SERVICE, type StorageService } from '../storage/storage.interface';
import type { CreateExpenseDto, ListExpensesQueryDto, UpdateExpenseDto } from './dto/expense.dto';

type ExpenseRow = Prisma.ExpenseGetPayload<{
  include: {
    supplier: {
      select: { id: true; name: true; status: true; kraPin: true; nationalId: true };
    };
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
    payments: {
      where: { status: 'RECORDED' };
      select: { mpesaReceipt: true };
    };
    vouchers: {
      where: { status: { in: ['ISSUED', 'ACCEPTED'] } };
      select: { status: true };
    };
  };
}>;

export type AttachmentAccessResult =
  | {
      mode: 'stream';
      stream: Readable;
      attachment: { fileName: string; mimeType: string; sizeBytes: number };
    }
  | {
      mode: 'url';
      url: string;
      attachment: { fileName: string; mimeType: string; sizeBytes: number };
    };

function parseExpenseDate(raw: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (!match) {
    throw new BadRequestException('Enter a valid date.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new BadRequestException('Enter a valid calendar date.');
  }

  const todayInKenya = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
  }).format(new Date());
  const dateOnly = `${match[1]}-${match[2]}-${match[3]}`;
  if (dateOnly > todayInKenya) {
    throw new BadRequestException('Expense date cannot be in the future.');
  }

  return parsed;
}

function emptyAttachmentCounts(): AttachmentCounts {
  return ATTACHMENT_KINDS.reduce((acc, kind) => {
    acc[kind] = 0;
    return acc;
  }, {} as AttachmentCounts);
}

function countAttachments(rows: ReadonlyArray<{ kind: AttachmentKind }>): AttachmentCounts {
  const counts = emptyAttachmentCounts();
  for (const row of rows) {
    counts[row.kind] = (counts[row.kind] ?? 0) + 1;
  }
  return counts;
}

const KRA_FAIL_MESSAGES: Record<Exclude<KraVerifyStatus, 'VERIFIED'>, string> = {
  NOT_FOUND: 'KRA eTIMS could not find that invoice number. Double-check the number and try again.',
  AMOUNT_MISMATCH: 'The invoice amount on KRA eTIMS does not match this expense amount.',
  PIN_MISMATCH: "The supplier's KRA PIN does not match the issuer PIN on that eTIMS invoice.",
};

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Optional() @Inject(KRA_ADAPTER_TOKEN) private readonly kraAdapter?: KraAdapter,
    @Optional() private readonly audit?: AuditService,
  ) {}

  private toListItem(row: ExpenseRow): ExpenseListItem {
    const attachmentCounts = countAttachments(row.attachments);
    const hasPaymentProof = hasRecordedPaymentProof({
      recordedPayments: row.payments ?? [],
      hasPaymentProofAttachment: (attachmentCounts.PAYMENT_PROOF ?? 0) > 0,
    });
    const hasVoucher = hasActiveVoucherStatus(row.vouchers ?? []);

    return {
      id: row.id,
      supplierId: row.supplierId,
      date: row.date.toISOString().slice(0, 10),
      description: row.description,
      category: row.category,
      amount: toMoneyString(row.amount.toString()),
      docStatus: row.docStatus,
      etimsInvoiceNo: row.etimsInvoiceNo,
      etimsVerifiedAt: row.etimsVerifiedAt ? row.etimsVerifiedAt.toISOString() : null,
      supplier: {
        id: row.supplier.id,
        name: row.supplier.name,
        status: row.supplier.status,
        hasIdentity: Boolean(row.supplier.kraPin || row.supplier.nationalId),
      },
      attachmentCounts,
      hasPaymentProof,
      hasVoucher,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toDetail(row: ExpenseRow): ExpenseDetail {
    const attachments: AttachmentItem[] = row.attachments.map((att) => ({
      id: att.id,
      kind: att.kind,
      fileName: att.fileName,
      mimeType: att.mimeType,
      sizeBytes: att.sizeBytes,
      createdAt: att.createdAt.toISOString(),
    }));
    return {
      ...this.toListItem(row),
      attachments,
    };
  }

  private parseAmountOrThrow(raw: string): string {
    try {
      return parseAmount(raw).toFixed(2);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Invalid amount');
    }
  }

  async list(orgId: string, query: ListExpensesQueryDto): Promise<PaginatedResult<ExpenseListItem>> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 25, 100);
    const skip = (page - 1) * pageSize;

    const dateFilter: Prisma.DateTimeFilter<'Expense'> = {};
    if (query.from) {
      dateFilter.gte = new Date(query.from.slice(0, 10));
    }
    if (query.to) {
      dateFilter.lte = new Date(query.to.slice(0, 10));
    }

    const where: Prisma.ExpenseWhereInput = {
      orgId,
      deletedAt: null,
      ...(query.status ? { docStatus: query.status } : {}),
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.from || query.to ? { date: dateFilter } : {}),
      ...(query.q
        ? {
            OR: [
              { description: { contains: query.q, mode: 'insensitive' } },
              { etimsInvoiceNo: { contains: query.q, mode: 'insensitive' } },
              { supplier: { name: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.expense.findMany({
        where,
        include: {
          supplier: {
            select: { id: true, name: true, status: true, kraPin: true, nationalId: true },
          },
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
          payments: {
            where: { status: 'RECORDED' },
            select: { mpesaReceipt: true },
          },
          vouchers: {
            where: { status: { in: ['ISSUED', 'ACCEPTED'] } },
            select: { status: true },
          },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.expense.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.toListItem(row)),
      page,
      pageSize,
      total,
    };
  }

  async create(orgId: string, userId: string, dto: CreateExpenseDto): Promise<ExpenseDetail> {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: dto.supplierId, orgId, deletedAt: null },
      select: { id: true, kraPin: true, nationalId: true },
    });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const date = parseExpenseDate(dto.date);
    const amount = this.parseAmountOrThrow(dto.amount);

    const created = await this.prisma.expense.create({
      data: {
        orgId,
        supplierId: supplier.id,
        createdById: userId,
        date,
        description: dto.description,
        category: dto.category,
        amount,
        etimsInvoiceNo: dto.etimsInvoiceNo ?? null,
      },
      select: { id: true },
    });

    await this.recomputeExpenseStatus(created.id, orgId);
    return this.getById(orgId, created.id);
  }

  async getById(orgId: string, id: string): Promise<ExpenseDetail> {
    const row = await this.prisma.expense.findFirst({
      where: { id, orgId, deletedAt: null },
      include: {
        supplier: {
          select: { id: true, name: true, status: true, kraPin: true, nationalId: true },
        },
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
        payments: {
          where: { status: 'RECORDED' },
          select: { mpesaReceipt: true },
        },
        vouchers: {
          where: { status: { in: ['ISSUED', 'ACCEPTED'] } },
          select: { status: true },
        },
      },
    });
    if (!row) {
      throw new NotFoundException('Expense not found');
    }
    return this.toDetail(row);
  }

  async update(orgId: string, id: string, dto: UpdateExpenseDto): Promise<ExpenseDetail> {
    const existing = await this.prisma.expense.findFirst({
      where: { id, orgId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Expense not found');
    }

    if (dto.supplierId) {
      const supplier = await this.prisma.supplier.findFirst({
        where: { id: dto.supplierId, orgId, deletedAt: null },
        select: { id: true },
      });
      if (!supplier) {
        throw new NotFoundException('Supplier not found');
      }
    }

    await this.prisma.expense.update({
      where: { id: existing.id },
      data: {
        ...(dto.supplierId !== undefined ? { supplierId: dto.supplierId } : {}),
        ...(dto.date !== undefined ? { date: parseExpenseDate(dto.date) } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.amount !== undefined ? { amount: this.parseAmountOrThrow(dto.amount) } : {}),
        ...(dto.etimsInvoiceNo !== undefined ? { etimsInvoiceNo: dto.etimsInvoiceNo } : {}),
      },
    });

    await this.recomputeExpenseStatus(id, orgId);
    return this.getById(orgId, id);
  }

  async softDelete(orgId: string, id: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.expense.findFirst({
      where: { id, orgId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Expense not found');
    }

    await this.prisma.expense.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    return { deleted: true };
  }

  async recomputeExpenseStatus(expenseId: string, orgId?: string): Promise<DocStatus> {
    const expense = await this.prisma.expense.findFirst({
      where: {
        id: expenseId,
        ...(orgId ? { orgId } : {}),
        deletedAt: null,
      },
      include: {
        supplier: { select: { kraPin: true, nationalId: true } },
        attachments: {
          where: { kind: 'PAYMENT_PROOF' },
          select: { id: true },
        },
        payments: {
          where: { status: 'RECORDED' },
          select: { mpesaReceipt: true },
        },
        vouchers: {
          where: { status: { in: ['ISSUED', 'ACCEPTED'] } },
          select: { status: true },
        },
      },
    });

    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    const hasPaymentProof = hasRecordedPaymentProof({
      recordedPayments: expense.payments ?? [],
      hasPaymentProofAttachment: expense.attachments.length > 0,
    });
    const hasVoucher = hasActiveVoucherStatus(expense.vouchers ?? []);
    const supplierHasIdentity = Boolean(expense.supplier.kraPin || expense.supplier.nationalId);

    const nextStatus = computeDocStatus({
      etimsVerifiedAt: expense.etimsVerifiedAt,
      hasPaymentProof,
      hasVoucher,
      supplierHasIdentity,
    });

    if (nextStatus !== expense.docStatus) {
      await this.prisma.expense.update({
        where: { id: expense.id },
        data: { docStatus: nextStatus },
      });
    }

    return nextStatus;
  }

  async recomputeStatusesForSupplier(supplierId: string, orgId: string): Promise<void> {
    const expenses = await this.prisma.expense.findMany({
      where: { supplierId, orgId, deletedAt: null },
      select: { id: true },
    });
    for (const expense of expenses) {
      await this.recomputeExpenseStatus(expense.id, orgId);
    }
  }

  async recomputeExpensesForSupplier(supplierId: string, orgId: string): Promise<void> {
    await this.recomputeStatusesForSupplier(supplierId, orgId);
  }

  async verifyAndLinkEtims(params: {
    orgId: string;
    expenseId: string;
    invoiceNo: string;
    actorType: AuditActorType;
    actorId: string;
    expectedSupplierId?: string;
    ip?: string | null;
  }): Promise<EtimsLinkResult> {
    if (!this.kraAdapter) {
      throw new InternalServerErrorException('KRA adapter is not configured');
    }

    let normalizedInvoiceNo: string;
    try {
      normalizedInvoiceNo = validateInvoiceNo(params.invoiceNo);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Enter a valid eTIMS invoice number.',
      );
    }

    const expense = await this.prisma.expense.findFirst({
      where: {
        id: params.expenseId,
        orgId: params.orgId,
        deletedAt: null,
        ...(params.expectedSupplierId ? { supplierId: params.expectedSupplierId } : {}),
      },
      include: {
        supplier: {
          select: { id: true, kraPin: true, etimsReady: true, status: true },
        },
      },
    });
    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    if (!expense.supplier.kraPin) {
      throw new BadRequestException(
        'Add the supplier KRA PIN before verifying an eTIMS invoice.',
      );
    }

    const duplicate = await this.prisma.expense.findFirst({
      where: {
        orgId: params.orgId,
        supplierId: expense.supplierId,
        etimsInvoiceNo: normalizedInvoiceNo,
        id: { not: expense.id },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException(
        'This eTIMS invoice number is already linked to another expense for this supplier.',
      );
    }

    const verification = await this.kraAdapter.verifyInvoice({
      supplierPin: expense.supplier.kraPin,
      invoiceNo: normalizedInvoiceNo,
      amount: expense.amount.toString(),
    });

    if (verification.status !== 'VERIFIED') {
      if (this.audit) {
        await this.audit.log({
          orgId: params.orgId,
          actorType: params.actorType,
          actorId: params.actorId,
          action: 'etims.verification_failed',
          entity: 'Expense',
          entityId: expense.id,
          after: {
            invoiceNo: normalizedInvoiceNo,
            status: verification.status,
          },
          ip: params.ip ?? null,
        });
      }
      throw new UnprocessableEntityException(KRA_FAIL_MESSAGES[verification.status]);
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.expense.update({
          where: { id: expense.id },
          data: {
            etimsInvoiceNo: normalizedInvoiceNo,
            etimsVerifiedAt: verification.checkedAt,
            docStatus: 'COMPLIANT',
          },
        });

        if (!expense.supplier.etimsReady || expense.supplier.status !== 'COMPLIANT') {
          await tx.supplier.update({
            where: { id: expense.supplier.id },
            data: {
              etimsReady: true,
              status: 'COMPLIANT',
            },
          });
        }

        if (this.audit) {
          await this.audit.log(
            {
              orgId: params.orgId,
              actorType: params.actorType,
              actorId: params.actorId,
              action: 'etims.verified',
              entity: 'Expense',
              entityId: expense.id,
              before: {
                etimsInvoiceNo: expense.etimsInvoiceNo,
                etimsVerifiedAt: expense.etimsVerifiedAt?.toISOString() ?? null,
                docStatus: expense.docStatus,
              },
              after: {
                etimsInvoiceNo: normalizedInvoiceNo,
                etimsVerifiedAt: verification.checkedAt.toISOString(),
                docStatus: 'COMPLIANT',
              },
              ip: params.ip ?? null,
            },
            tx,
          );
        }
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException(
          'This eTIMS invoice number is already linked to another expense for this supplier.',
        );
      }
      throw err;
    }

    await this.recomputeExpenseStatus(expense.id, params.orgId);
    const updated = await this.getById(params.orgId, expense.id);

    return {
      expense: updated,
      verification: toKraVerifyResult(verification),
    };
  }

  async unlinkEtims(
    orgId: string,
    expenseId: string,
    userId: string,
    ip?: string | null,
  ): Promise<ExpenseDetail> {
    const existing = await this.prisma.expense.findFirst({
      where: { id: expenseId, orgId, deletedAt: null },
      select: {
        id: true,
        etimsInvoiceNo: true,
        etimsVerifiedAt: true,
        docStatus: true,
      },
    });
    if (!existing) {
      throw new NotFoundException('Expense not found');
    }

    await this.prisma.expense.update({
      where: { id: existing.id },
      data: {
        etimsInvoiceNo: null,
        etimsVerifiedAt: null,
      },
    });

    const nextStatus = await this.recomputeExpenseStatus(existing.id, orgId);

    if (this.audit) {
      await this.audit.log({
        orgId,
        actorType: 'USER',
        actorId: userId,
        action: 'etims.unlinked',
        entity: 'Expense',
        entityId: existing.id,
        before: {
          etimsInvoiceNo: existing.etimsInvoiceNo,
          etimsVerifiedAt: existing.etimsVerifiedAt?.toISOString() ?? null,
          docStatus: existing.docStatus,
        },
        after: {
          etimsInvoiceNo: null,
          etimsVerifiedAt: null,
          docStatus: nextStatus,
        },
        ip: ip ?? null,
      });
    }

    return this.getById(orgId, existing.id);
  }

  async addAttachment(
    orgId: string,
    expenseId: string,
    userId: string,
    file: Express.Multer.File | undefined,
    kind: AttachmentKind,
  ): Promise<AttachmentItem> {
    if (!(EXPENSE_ATTACHMENT_KINDS as readonly string[]).includes(kind)) {
      throw new BadRequestException(
        `Expense attachments must be one of: ${EXPENSE_ATTACHMENT_KINDS.join(', ')}`,
      );
    }

    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, orgId, deletedAt: null },
      select: { id: true },
    });
    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    const validated = validateAttachmentFile(file);
    const storageKey = buildStorageKey(orgId, 'expenses', expenseId, validated.ext);

    await this.storage.put({
      key: storageKey,
      body: file!.buffer,
      contentType: validated.mimeType,
    });

    const created = await this.prisma.attachment.create({
      data: {
        orgId,
        expenseId,
        kind,
        storageKey,
        fileName: file!.originalname || `attachment.${validated.ext}`,
        mimeType: validated.mimeType,
        sizeBytes: file!.size,
        uploadedBy: userId,
      },
    });

    await this.recomputeExpenseStatus(expenseId, orgId);

    return {
      id: created.id,
      kind: created.kind,
      fileName: created.fileName,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async deleteAttachment(orgId: string, attachmentId: string): Promise<{ deleted: true }> {
    const attachment = await this.prisma.attachment.findFirst({
      where: { id: attachmentId, orgId },
      select: { id: true, storageKey: true, expenseId: true },
    });
    if (!attachment) {
      throw new NotFoundException('Attachment not found');
    }

    await this.storage.delete(attachment.storageKey);
    await this.prisma.attachment.delete({ where: { id: attachment.id } });

    if (attachment.expenseId) {
      await this.recomputeExpenseStatus(attachment.expenseId, orgId);
    }

    return { deleted: true };
  }

  async getAttachmentAccess(orgId: string, attachmentId: string): Promise<AttachmentAccessResult> {
    const attachment = await this.prisma.attachment.findFirst({
      where: { id: attachmentId, orgId },
      select: { storageKey: true, fileName: true, mimeType: true, sizeBytes: true },
    });
    if (!attachment) {
      throw new NotFoundException('Attachment not found');
    }

    if (this.storage.driver === 'local' && this.storage.getStream) {
      const stream = await this.storage.getStream(attachment.storageKey);
      return {
        mode: 'stream',
        stream,
        attachment: {
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
        },
      };
    }

    const url = await this.storage.getSignedUrl(attachment.storageKey);
    return {
      mode: 'url',
      url,
      attachment: {
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
      },
    };
  }
}
