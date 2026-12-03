import { PrismaClient, Role } from '@prisma/client';
import { DEFAULT_WHT_RATES } from '@risiti/shared';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Demo#12345', 12);
  const org = await prisma.organization.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: { id: '00000000-0000-0000-0000-000000000001', name: 'Demo Events Ltd', kraPin: 'P051234567Z' },
  });
  const users = [
    { email: 'owner@demo.risiti.local', fullName: 'Wanjiru Demo', role: Role.OWNER },
    { email: 'staff@demo.risiti.local', fullName: 'Brian Demo', role: Role.STAFF },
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
