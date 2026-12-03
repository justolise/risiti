import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import { DEFAULT_WHT_RATES } from '@risiti/shared';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable for seeding: ${name}`);
  }
  return value;
}

async function main() {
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
  const users = [
    { email: ownerEmail, fullName: ownerName, role: Role.OWNER },
    { email: staffEmail, fullName: staffName, role: Role.STAFF },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash, orgId: org.id },
    });
  }
  for (const rate of DEFAULT_WHT_RATES) {
    await prisma.whtRate.upsert({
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
  }
  console.log('Seeded demo organisation, users, and default WHT rates');
}

main().finally(() => prisma.$disconnect());
