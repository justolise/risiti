import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { buildAppModuleMetadata } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/all-exceptions.filter';
import { requestIdMiddleware } from '../src/common/request-id.middleware';
import { env } from '../src/config/env';
import { PrismaService } from '../src/prisma/prisma.service';

export interface E2eOrgContext {
  orgId: string;
  ownerUserId: string;
  ownerToken: string;
  ownerEmail: string;
}

export async function createE2eApp(options?: {
  demoJobsEnabled?: boolean;
}): Promise<{ app: INestApplication; prisma: PrismaService }> {
  const moduleRef = await Test.createTestingModule(buildAppModuleMetadata(options)).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.use(requestIdMiddleware);
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '1mb', extended: true });
  app.setGlobalPrefix(env.API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  const prisma = app.get(PrismaService);
  return { app, prisma };
}

export async function truncateDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.voucherOtp.deleteMany(),
    prisma.voucher.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.attachment.deleteMany(),
    prisma.supplierInvite.deleteMany(),
    prisma.expense.deleteMany(),
    prisma.supplier.deleteMany(),
    prisma.whtRate.deleteMany(),
    prisma.user.deleteMany(),
    prisma.organization.deleteMany(),
  ]);
}

export async function registerOrg(
  app: INestApplication,
  label: string,
  kraPin = 'P051234567Z',
): Promise<E2eOrgContext> {
  const email = `${label}-${Date.now()}@e2e.risiti.local`.toLowerCase();
  const res = await request(app.getHttpServer())
    .post(`/${env.API_PREFIX}/auth/register`)
    .send({
      fullName: `Owner ${label}`,
      email,
      password: 'Password#12345',
      businessName: `${label} Business Ltd`,
      kraPin,
    })
    .expect(201);

  return {
    orgId: res.body.user.orgId as string,
    ownerUserId: res.body.user.id as string,
    ownerToken: res.body.accessToken as string,
    ownerEmail: email,
  };
}

export async function registerTwoOrgs(
  app: INestApplication,
  suffix = 'e2e',
): Promise<{ orgA: E2eOrgContext; orgB: E2eOrgContext }> {
  const orgA = await registerOrg(app, `org-a-${suffix}`, 'P051234567A');
  const orgB = await registerOrg(app, `org-b-${suffix}`, 'P051234567B');
  return { orgA, orgB };
}

export async function createStaffUser(
  app: INestApplication,
  prisma: PrismaService,
  orgId: string,
  label: string,
): Promise<{ userId: string; token: string; email: string }> {
  const email = `staff-${label}-${Date.now()}@e2e.risiti.local`.toLowerCase();
  const password = 'StaffPassword#12345';
  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      fullName: `Staff ${label}`,
      role: 'STAFF',
      orgId,
    },
  });

  const loginRes = await request(app.getHttpServer())
    .post(`/${env.API_PREFIX}/auth/login`)
    .send({ email, password })
    .expect(200);

  return {
    userId: user.id,
    token: loginRes.body.accessToken as string,
    email,
  };
}
