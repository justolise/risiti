import 'dotenv/config';
import {
  PrismaClient,
  Role,
  type DocStatus,
  type PaymentMethod,
  type SupplierStatus,
} from '@prisma/client';
import {
  computeDocStatus,
  DEFAULT_WHT_RATES,
  EXPENSE_CATEGORIES,
  hasActiveVoucherStatus,
  hasRecordedPaymentProof,
} from '@risiti/shared';
import * as bcrypt from 'bcryptjs';
import { encryptField } from '../src/common/crypto';
import { hashToken } from '../src/common/token';
import { formatVoucherNumber } from '../src/common/voucher-number';
import { calcWht } from '../src/common/wht';

const prisma = new PrismaClient();

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable for seeding: ${name}`);
  }
  return value;
}

const DEMO_SUPPLIERS: ReadonlyArray<{
  name: string;
  phone: string;
  email: string | null;
  kraPin: string | null;
  nationalId: string | null;
  category: string;
  status: SupplierStatus;
  etimsReady: boolean;
}> = [
  {
    name: 'Wanjiku Timber & Hardware',
    phone: '+254712340001',
    email: 'accounts@wanjikutimber.co.ke',
    kraPin: 'P051234001A',
    nationalId: '24560001',
    category: 'Materials',
    status: 'COMPLIANT',
    etimsReady: true,
  },
  {
    name: 'Kamau Tent & Chairs Hire',
    phone: '+254712340002',
    email: 'kamautents@example.com',
    kraPin: 'A012340002B',
    nationalId: '25670002',
    category: 'Rent',
    status: 'COMPLIANT',
    etimsReady: true,
  },
  {
    name: 'Otieno Sound & Stage Ltd',
    phone: '+254712340003',
    email: 'billing@otienosound.co.ke',
    kraPin: 'P051234003C',
    nationalId: null,
    category: 'Professional fees',
    status: 'COMPLIANT',
    etimsReady: true,
  },
  {
    name: 'Njeri Fresh Catering',
    phone: '+254712340004',
    email: 'njericatering@example.com',
    kraPin: 'A012340004D',
    nationalId: '26780004',
    category: 'Other',
    status: 'PENDING',
    etimsReady: false,
  },
  {
    name: 'Muthoni Transport Logistics',
    phone: '+254712340005',
    email: null,
    kraPin: 'A012340005E',
    nationalId: null,
    category: 'Transport',
    status: 'PENDING',
    etimsReady: false,
  },
  {
    name: 'Ochieng Event Electricals',
    phone: '+254712340006',
    email: null,
    kraPin: null,
    nationalId: '27890006',
    category: 'Utilities',
    status: 'PENDING',
    etimsReady: false,
  },
  {
    name: 'Kariuki Casual Crew',
    phone: '+254712340007',
    email: null,
    kraPin: null,
    nationalId: '28900007',
    category: 'Casual labour',
    status: 'INFORMAL',
    etimsReady: false,
  },
  {
    name: 'Achieng Venue Cleaners',
    phone: '+254712340008',
    email: null,
    kraPin: null,
    nationalId: '29010008',
    category: 'Casual labour',
    status: 'INFORMAL',
    etimsReady: false,
  },
  {
    name: 'Mwangi Boda Deliveries',
    phone: '+254712340009',
    email: null,
    kraPin: null,
    nationalId: null,
    category: 'Transport',
    status: 'INFORMAL',
    etimsReady: false,
  },
  {
    name: 'Chebet Florals & Decor',
    phone: '+254712340010',
    email: 'chebetflorals@example.com',
    kraPin: null,
    nationalId: null,
    category: 'Materials',
    status: 'INFORMAL',
    etimsReady: false,
  },
  {
    name: 'Hassan Event Photography',
    phone: '+254712340011',
    email: 'hassanphoto@example.com',
    kraPin: 'A012340011F',
    nationalId: null,
    category: 'Professional fees',
    status: 'UNRESPONSIVE',
    etimsReady: false,
  },
  {
    name: 'Kiprop Fuel & Generators',
    phone: '+254712340012',
    email: null,
    kraPin: null,
    nationalId: null,
    category: 'Utilities',
    status: 'UNRESPONSIVE',
    etimsReady: false,
  },
];

const EXPENSE_DESCRIPTIONS: Record<string, readonly string[]> = {
  'Casual labour': ['Stage rigging crew', 'Venue cleanup team', 'Chair loading helpers'],
  'Professional fees': ['MC & moderation fee', 'Sound engineering setup', 'Event photography'],
  Transport: ['Boda dispatch runs', 'Truck hire for marquee', 'Generator haulage'],
  Materials: ['Timber framing boards', 'Event banner printing', 'Floral centerpiece supplies'],
  Rent: ['Garden venue hire', '200-seater marquee hire', 'VIP lounge canopy'],
  Utilities: ['Diesel for backup generator', 'Temporary water supply', 'Extension cabling & power'],
  Other: ['Staff lunch boxes', 'Ice & cooler crates', 'First-aid supplies'],
};

function daysAgoUtcDate(daysAgo: number): Date {
  const nairobiNow = new Date(Date.now() + 3 * 3600_000);
  nairobiNow.setUTCDate(nairobiNow.getUTCDate() - daysAgo);
  const ymd = nairobiNow.toISOString().slice(0, 10);
  return new Date(`${ymd}T00:00:00.000Z`);
}

async function resetDemoOrgData(orgId: string): Promise<void> {
  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { orgId } }),
    prisma.auditLog.deleteMany({ where: { orgId } }),
    prisma.voucherOtp.deleteMany({ where: { voucher: { orgId } } }),
    prisma.voucher.deleteMany({ where: { orgId } }),
    prisma.payment.deleteMany({ where: { orgId } }),
    prisma.attachment.deleteMany({ where: { orgId } }),
    prisma.supplierInvite.deleteMany({ where: { orgId } }),
    prisma.expense.deleteMany({ where: { orgId } }),
    prisma.supplier.deleteMany({ where: { orgId } }),
    prisma.organization.update({
      where: { id: orgId },
      data: { voucherCounter: 0, counterYear: 0 },
    }),
  ]);
}

async function main() {
  const shouldReset = process.argv.includes('--reset');

  const orgId = requireEnv('SEED_ORG_ID');
  const orgName = requireEnv('SEED_ORG_NAME');
  const orgKraPin = requireEnv('SEED_ORG_KRA_PIN');
  const ownerEmail = requireEnv('SEED_OWNER_EMAIL');
  const ownerName = requireEnv('SEED_OWNER_NAME');
  const staffEmail = requireEnv('SEED_STAFF_EMAIL');
  const staffName = requireEnv('SEED_STAFF_NAME');
  const defaultPassword = requireEnv('SEED_DEFAULT_PASSWORD');

  const passwordHash = await bcrypt.hash(defaultPassword, 12);
  const org = await prisma.organization.upsert({
    where: { id: orgId },
    update: {},
    create: { id: orgId, name: orgName, kraPin: orgKraPin },
  });

  const owner = await prisma.user.upsert({
    where: { email: ownerEmail },
    update: shouldReset ? { passwordHash } : {},
    create: { email: ownerEmail, fullName: ownerName, role: Role.OWNER, passwordHash, orgId: org.id },
  });
  const staff = await prisma.user.upsert({
    where: { email: staffEmail },
    update: shouldReset ? { passwordHash } : {},
    create: { email: staffEmail, fullName: staffName, role: Role.STAFF, passwordHash, orgId: org.id },
  });

  const whtMap = new Map<string, { rate: string; thresholdKes: string }>();
  for (const rate of DEFAULT_WHT_RATES) {
    const saved = await prisma.whtRate.upsert({
      where: { orgId_category: { orgId: org.id, category: rate.category } },
      update: {},
      create: {
        orgId: org.id,
        category: rate.category,
        rate: rate.rate,
        thresholdKes: rate.thresholdKes,
        note: rate.note,
      },
    });
    whtMap.set(rate.category, {
      rate: saved.rate.toString(),
      thresholdKes: saved.thresholdKes.toString(),
    });
  }

  if (shouldReset) {
    await resetDemoOrgData(org.id);
    console.log(`Cleared existing demo data for ${org.name}`);
  } else {
    const existingSuppliers = await prisma.supplier.count({
      where: { orgId: org.id, deletedAt: null },
    });
    if (existingSuppliers > 0) {
      console.log('Demo organisation data already seeded (pass --reset to wipe & re-seed).');
      return;
    }
  }

  const now = new Date();
  const currentYear = Number(new Date(now.getTime() + 3 * 3600_000).toISOString().slice(0, 4));
  let voucherCounter = 0;

  // Create 12 suppliers
  const suppliers = [];
  for (let i = 0; i < DEMO_SUPPLIERS.length; i += 1) {
    const s = DEMO_SUPPLIERS[i]!;
    const created = await prisma.supplier.create({
      data: {
        orgId: org.id,
        name: s.name,
        phone: s.phone,
        email: s.email,
        kraPin: s.kraPin,
        nationalId: s.nationalId ? encryptField(s.nationalId) : null,
        category: s.category,
        status: s.status,
        etimsReady: s.etimsReady,
        consentAt: s.status === 'COMPLIANT' ? new Date(now.getTime() - 15 * 86_400_000) : null,
        lastReminderAt:
          s.status === 'UNRESPONSIVE' ? new Date(now.getTime() - 4 * 86_400_000) : null,
      },
    });
    suppliers.push(created);
  }

  // Partition 60 expenses over last 180 days: 15 COMPLIANT (25%), 18 SUPPORTED (30%), 27 AT_RISK (45%)
  const counts: Record<DocStatus, number> = { COMPLIANT: 0, SUPPORTED: 0, AT_RISK: 0 };
  const sampleExpenseIds: string[] = [];

  for (let i = 0; i < 60; i += 1) {
    const category = EXPENSE_CATEGORIES[i % EXPENSE_CATEGORIES.length]!;
    const descPool = EXPENSE_DESCRIPTIONS[category] ?? ['Supply purchase'];
    const baseDesc = descPool[i % descPool.length]!;
    const daysAgo = Math.min(175, Math.floor((i * 175) / 60) + (i >= 33 ? 10 : 1));
    const expDate = daysAgoUtcDate(daysAgo);
    const createdAt = new Date(expDate.getTime() + 9 * 3600_000);
    const amountNum = 2500 + (i % 12) * 1850;
    const amountStr = amountNum.toFixed(2);
    const creatorId = i % 3 === 0 ? owner.id : staff.id;

    let supplier = suppliers[i % suppliers.length]!;
    const targetBucket: 'COMPLIANT' | 'SUPPORTED' | 'AT_RISK' =
      i < 15 ? 'COMPLIANT' : i < 33 ? 'SUPPORTED' : 'AT_RISK';

    if (targetBucket === 'COMPLIANT') {
      supplier = suppliers[i % 3]!; // first 3 suppliers are COMPLIANT with KRA PIN
    } else if (targetBucket === 'SUPPORTED') {
      const idSuppliers = suppliers.filter((s) => Boolean(s.kraPin || s.nationalId));
      supplier = idSuppliers[i % idSuppliers.length]!;
    } else {
      // Ensure some AT_RISK come from missing-identity suppliers and some from missing payment/voucher
      if (i % 2 === 0) {
        const noIdSuppliers = suppliers.filter((s) => !s.kraPin && !s.nationalId);
        supplier = noIdSuppliers[i % noIdSuppliers.length]!;
      }
    }

    const etimsInvoiceNo = targetBucket === 'COMPLIANT' ? `INV-${currentYear}-${String(i + 101).padStart(4, '0')}` : null;
    const etimsVerifiedAt = targetBucket === 'COMPLIANT' ? createdAt : null;

    const expense = await prisma.expense.create({
      data: {
        orgId: org.id,
        supplierId: supplier.id,
        createdById: creatorId,
        date: expDate,
        description: `${baseDesc} #${i + 1}`,
        category,
        amount: amountStr,
        docStatus: 'AT_RISK',
        etimsInvoiceNo,
        etimsVerifiedAt,
        createdAt,
      },
    });
    sampleExpenseIds.push(expense.id);

    const recordedPayments: Array<{ mpesaReceipt: string | null }> = [];
    const activeVouchers: Array<{ status: 'ISSUED' | 'ACCEPTED' | 'VOIDED' }> = [];

    if (targetBucket === 'COMPLIANT' || targetBucket === 'SUPPORTED') {
      const method: PaymentMethod =
        i % 3 === 0 ? 'MPESA_MANUAL' : i % 3 === 1 ? 'MPESA_MANUAL' : 'MPESA_MANUAL';
      const mpesaReceipt = `DM${currentYear}${String(i + 1).padStart(4, '0')}`;
      await prisma.payment.create({
        data: {
          orgId: org.id,
          expenseId: expense.id,
          method,
          status: 'RECORDED',
          amount: amountStr,
          mpesaReceipt,
          paidAt: createdAt,
          createdById: creatorId,
        },
      });
      recordedPayments.push({ mpesaReceipt });

      // Optionally issue and void an earlier voucher for two SUPPORTED expenses
      if (i === 16 || i === 22) {
        voucherCounter += 1;
        const rule = whtMap.get(category) ?? { rate: '0.0000', thresholdKes: '0.00' };
        const calc = calcWht(amountStr, rule.rate, rule.thresholdKes);
        await prisma.voucher.create({
          data: {
            orgId: org.id,
            expenseId: expense.id,
            number: formatVoucherNumber(currentYear, voucherCounter),
            status: 'VOIDED',
            grossAmount: calc.gross.toFixed(2),
            whtRate: rule.rate,
            whtAmount: calc.wht.toFixed(2),
            netPayable: calc.net.toFixed(2),
            issuedAt: createdAt,
            issuedById: creatorId,
            voidedAt: new Date(createdAt.getTime() + 3600_000),
            voidedById: owner.id,
            voidReason: 'Superseded by corrected supplier invoice.',
          },
        });
      }

      voucherCounter += 1;
      const rule = whtMap.get(category) ?? { rate: '0.0000', thresholdKes: '0.00' };
      const calc = calcWht(amountStr, rule.rate, rule.thresholdKes);
      const isAccepted = targetBucket === 'COMPLIANT' || i % 2 === 0;
      const voucherStatus = isAccepted ? 'ACCEPTED' : 'ISSUED';
      await prisma.voucher.create({
        data: {
          orgId: org.id,
          expenseId: expense.id,
          number: formatVoucherNumber(currentYear, voucherCounter),
          status: voucherStatus,
          grossAmount: calc.gross.toFixed(2),
          whtRate: rule.rate,
          whtAmount: calc.wht.toFixed(2),
          netPayable: calc.net.toFixed(2),
          issuedAt: createdAt,
          issuedById: creatorId,
          acceptedAt: isAccepted ? new Date(createdAt.getTime() + 7200_000) : null,
          acceptedByName: isAccepted ? supplier.name : null,
        },
      });
      activeVouchers.push({ status: voucherStatus });
    }

    const computedStatus = computeDocStatus({
      etimsVerifiedAt,
      hasPaymentProof: hasRecordedPaymentProof({
        recordedPayments,
        hasPaymentProofAttachment: false,
      }),
      hasVoucher: hasActiveVoucherStatus(activeVouchers),
      supplierHasIdentity: Boolean(supplier.kraPin || supplier.nationalId),
    });

    await prisma.expense.update({
      where: { id: expense.id },
      data: { docStatus: computedStatus },
    });
    counts[computedStatus] += 1;
  }

  await prisma.organization.update({
    where: { id: org.id },
    data: { voucherCounter, counterYear: currentYear },
  });

  // Two supplier invites: 1 ACTIVE unopened (created 4 days ago), 1 OPENED
  const pendingSupplier = suppliers[3]!;
  const compliantSupplier = suppliers[0]!;
  const activeInvite = await prisma.supplierInvite.create({
    data: {
      supplierId: pendingSupplier.id,
      orgId: org.id,
      tokenHash: hashToken(`demo-active-invite-${org.id}`),
      expiresAt: new Date(now.getTime() + 10 * 86_400_000),
      openedAt: null,
      createdById: owner.id,
      createdAt: new Date(now.getTime() - 4 * 86_400_000),
    },
  });
  await prisma.supplierInvite.create({
    data: {
      supplierId: compliantSupplier.id,
      orgId: org.id,
      tokenHash: hashToken(`demo-opened-invite-${org.id}`),
      expiresAt: new Date(now.getTime() + 12 * 86_400_000),
      openedAt: new Date(now.getTime() - 2 * 86_400_000),
      createdById: owner.id,
      createdAt: new Date(now.getTime() - 5 * 86_400_000),
    },
  });

  // 5 Notifications (3 unread + 2 read)
  await prisma.notification.createMany({
    data: [
      {
        orgId: org.id,
        userId: null,
        type: 'AT_RISK_STALE',
        title: `${counts.AT_RISK} expenses need supporting documents`,
        body: 'Review oldest at-risk expenses and request supplier IDs or receipts.',
        linkPath: '/expenses?status=AT_RISK',
        dedupeKey: `seed-stale-${org.id}`,
        readAt: null,
      },
      {
        orgId: org.id,
        userId: null,
        type: 'INVITE_UNOPENED',
        title: `${pendingSupplier.name} has not opened their link`,
        body: 'Portal link sent 4 days ago. You can send an SMS reminder from their profile.',
        linkPath: `/suppliers/${pendingSupplier.id}`,
        dedupeKey: `seed-invite-pending-${org.id}`,
        readAt: null,
      },
      {
        orgId: org.id,
        userId: null,
        type: 'MONTHLY_SUMMARY',
        title: 'Monthly tax exposure summary ready',
        body: 'Compare compliant spend against estimated exposure on the dashboard.',
        linkPath: '/dashboard',
        dedupeKey: `seed-summary-${org.id}`,
        readAt: null,
      },
      {
        orgId: org.id,
        userId: null,
        type: 'INVITE_UNOPENED',
        title: `${suppliers[10]!.name} marked unresponsive`,
        body: 'No response after 3 reminders.',
        linkPath: `/suppliers/${suppliers[10]!.id}`,
        dedupeKey: `seed-unresp-${org.id}`,
        readAt: new Date(now.getTime() - 86_400_000),
      },
      {
        orgId: org.id,
        userId: owner.id,
        type: 'SYSTEM',
        title: 'Demo environment ready',
        body: '60 sample expenses, 12 suppliers, payments, and vouchers loaded.',
        linkPath: '/reports',
        dedupeKey: `seed-system-${org.id}`,
        readAt: new Date(now.getTime() - 2 * 86_400_000),
      },
    ],
  });

  // Audit entries
  await prisma.auditLog.createMany({
    data: [
      {
        orgId: org.id,
        actorType: 'USER',
        actorId: owner.id,
        action: 'supplier_invite.created',
        entity: 'SupplierInvite',
        entityId: activeInvite.id,
        after: { supplierId: pendingSupplier.id },
      },
      {
        orgId: org.id,
        actorType: 'SUPPLIER',
        actorId: compliantSupplier.id,
        action: 'etims.verified',
        entity: 'Expense',
        entityId: sampleExpenseIds[0]!,
        after: { docStatus: 'COMPLIANT' },
      },
      {
        orgId: org.id,
        actorType: 'USER',
        actorId: owner.id,
        action: 'REPORT_EXPORTED',
        entity: 'Report',
        entityId: org.id,
        after: { format: 'csv', rowCount: 60 },
      },
    ],
  });

  console.log(
    `Seeded ${org.name}: 12 suppliers, 60 expenses (${counts.COMPLIANT} COMPLIANT, ${counts.SUPPORTED} SUPPORTED, ${counts.AT_RISK} AT_RISK), ${voucherCounter} vouchers, 2 invites, 5 notifications, 3 audit entries.`,
  );
}

main().finally(() => prisma.$disconnect());
