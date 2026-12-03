import { PrismaClient, Role } from '@prisma/client';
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
  console.log('Seeded demo organisation and users');
}

main().finally(() => prisma.$disconnect());
