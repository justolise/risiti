import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { toNairobiDateString } from '../src/common/dates';
import { hashToken } from '../src/common/token';
import { env } from '../src/config/env';
import type { PrismaService } from '../src/prisma/prisma.service';
import { createE2eApp, registerOrg, truncateDatabase } from './bootstrap';

describe('Supplier Portal (e2e)', () => {
  const api = `/${env.API_PREFIX}`;
  let app: INestApplication;
  let prisma: PrismaService;

  let orgId: string;
  let ownerUserId: string;
  let ownerToken: string;
  let supplierId: string;
  let voucherId: string;
  let validToken: string;

  beforeAll(async () => {
    const setup = await createE2eApp();
    app = setup.app;
    prisma = setup.prisma;
    await truncateDatabase(prisma);

    const org = await registerOrg(app, 'portal');
    orgId = org.orgId;
    ownerUserId = org.ownerUserId;
    ownerToken = org.ownerToken;

    const supRes = await request(app.getHttpServer())
      .post(`${api}/suppliers`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Portal Supplier', phone: '0733445566' })
      .expect(201);
    supplierId = supRes.body.id as string;

    const expRes = await request(app.getHttpServer())
      .post(`${api}/expenses`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        supplierId,
        date: toNairobiDateString(new Date()),
        description: 'Transport delivery',
        category: 'Transport',
        amount: '3500.00',
      })
      .expect(201);

    const vchRes = await request(app.getHttpServer())
      .post(`${api}/expenses/${expRes.body.id}/voucher`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    voucherId = vchRes.body.id as string;

    const inviteRes = await request(app.getHttpServer())
      .post(`${api}/suppliers/${supplierId}/invite`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ sendSms: false })
      .expect(201);

    const portalUrl = inviteRes.body.portalUrl as string;
    validToken = portalUrl.split('/portal/')[1]!;
  });

  afterAll(async () => {
    await app.close();
  });

  it('completes portal GET -> confirm profile + consent -> OTP -> accept voucher', async () => {
    const portalRes = await request(app.getHttpServer())
      .get(`${api}/portal/${validToken}`)
      .expect(200);
    expect(portalRes.body.supplier.id).toBe(supplierId);
    expect(portalRes.body.vouchers).toHaveLength(1);

    const profileRes = await request(app.getHttpServer())
      .patch(`${api}/portal/${validToken}/profile`)
      .send({
        kraPin: 'A012345678Z',
        nationalId: '28990011',
        consent: true,
      })
      .expect(200);
    expect(profileRes.body.supplier.kraPin).toBe('A012345678Z');
    expect(profileRes.body.supplier.nationalIdMasked).toBe('****0011');
    expect(profileRes.body.supplier.consentAt).toBeTruthy();

    const otpRes = await request(app.getHttpServer())
      .post(`${api}/portal/${validToken}/vouchers/${voucherId}/otp`)
      .expect(201);
    const devOtp = otpRes.body.devOtp as string;
    expect(devOtp).toMatch(/^[0-9]{6}$/);

    const acceptRes = await request(app.getHttpServer())
      .post(`${api}/portal/${validToken}/vouchers/${voucherId}/accept`)
      .send({
        code: devOtp,
        acceptedByName: 'Jane Wanjiku',
      })
      .expect(201);
    expect(acceptRes.body.voucher.status).toBe('ACCEPTED');
    expect(acceptRes.body.voucher.acceptedByName).toBe('Jane Wanjiku');
  });

  it('returns identical 404 body for invalid, expired, and revoked tokens', async () => {
    const invalidRes = await request(app.getHttpServer())
      .get(`${api}/portal/completely-nonexistent-token-123`)
      .set('x-request-id', 'portal-404-check')
      .expect(404);

    // Create an expired invite directly in DB
    const expiredRaw = 'expired-token-e2e-test-value-999999';
    await prisma.supplierInvite.create({
      data: {
        supplierId,
        orgId,
        tokenHash: hashToken(expiredRaw),
        expiresAt: new Date(Date.now() - 60_000),
        createdById: ownerUserId,
      },
    });
    const expiredRes = await request(app.getHttpServer())
      .get(`${api}/portal/${expiredRaw}`)
      .set('x-request-id', 'portal-404-check')
      .expect(404);

    // Revoke the valid invite and verify same 404 body
    await request(app.getHttpServer())
      .post(`${api}/suppliers/${supplierId}/invite/revoke`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);

    const revokedRes = await request(app.getHttpServer())
      .get(`${api}/portal/${validToken}`)
      .set('x-request-id', 'portal-404-check')
      .expect(404);

    expect(expiredRes.body).toEqual(invalidRes.body);
    expect(revokedRes.body).toEqual(invalidRes.body);
  });
});
