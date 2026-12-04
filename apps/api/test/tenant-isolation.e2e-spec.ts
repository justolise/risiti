import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { toNairobiDateString } from '../src/common/dates';
import { env } from '../src/config/env';
import type { PrismaService } from '../src/prisma/prisma.service';
import {
  createE2eApp,
  registerTwoOrgs,
  truncateDatabase,
  type E2eOrgContext,
} from './bootstrap';

describe('Tenant isolation (e2e)', () => {
  const api = `/${env.API_PREFIX}`;
  let app: INestApplication;
  let prisma: PrismaService;
  let orgA: E2eOrgContext;
  let orgB: E2eOrgContext;

  let supplierId: string;
  let expenseId: string;
  let paymentId: string;
  let voucherId: string;
  let attachmentId: string;
  let notificationId: string;

  beforeAll(async () => {
    const setup = await createE2eApp();
    app = setup.app;
    prisma = setup.prisma;
    await truncateDatabase(prisma);

    const orgs = await registerTwoOrgs(app, 'iso');
    orgA = orgs.orgA;
    orgB = orgs.orgB;

    const today = toNairobiDateString(new Date());

    const supRes = await request(app.getHttpServer())
      .post(`${api}/suppliers`)
      .set('Authorization', `Bearer ${orgA.ownerToken}`)
      .send({
        name: 'Org A Hardware',
        phone: '0712345678',
        kraPin: 'P051234567Z',
      })
      .expect(201);
    supplierId = supRes.body.id as string;

    const expRes = await request(app.getHttpServer())
      .post(`${api}/expenses`)
      .set('Authorization', `Bearer ${orgA.ownerToken}`)
      .send({
        supplierId,
        date: today,
        description: 'Timber delivery',
        category: 'Materials',
        amount: '5000.00',
      })
      .expect(201);
    expenseId = expRes.body.id as string;

    const payRes = await request(app.getHttpServer())
      .post(`${api}/expenses/${expenseId}/payments`)
      .set('Authorization', `Bearer ${orgA.ownerToken}`)
      .send({
        method: 'MPESA_MANUAL',
        amount: '5000.00',
        paidAt: new Date().toISOString(),
        mpesaReceipt: 'QK12345678',
      })
      .expect(201);
    paymentId = payRes.body.id as string;

    const vchRes = await request(app.getHttpServer())
      .post(`${api}/expenses/${expenseId}/voucher`)
      .set('Authorization', `Bearer ${orgA.ownerToken}`)
      .expect(201);
    voucherId = vchRes.body.id as string;

    const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
    const attRes = await request(app.getHttpServer())
      .post(`${api}/expenses/${expenseId}/attachments`)
      .set('Authorization', `Bearer ${orgA.ownerToken}`)
      .attach('file', pdfBuf, { filename: 'proof.pdf', contentType: 'application/pdf' })
      .field('kind', 'PAYMENT_PROOF')
      .expect(201);
    attachmentId = attRes.body.id as string;

    const notif = await prisma.notification.create({
      data: {
        orgId: orgA.orgId,
        userId: null,
        type: 'SYSTEM',
        title: 'Org A internal notice',
        body: 'Visible only to Org A owners',
        dedupeKey: `e2e-iso-${orgA.orgId}`,
      },
    });
    notificationId = notif.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 404 for Org B on GET/PATCH/DELETE across all Org A resources', async () => {
    const authB = { Authorization: `Bearer ${orgB.ownerToken}` };

    await request(app.getHttpServer()).get(`${api}/suppliers/${supplierId}`).set(authB).expect(404);
    await request(app.getHttpServer())
      .patch(`${api}/suppliers/${supplierId}`)
      .set(authB)
      .send({ name: 'Hijacked' })
      .expect(404);
    await request(app.getHttpServer()).delete(`${api}/suppliers/${supplierId}`).set(authB).expect(404);

    await request(app.getHttpServer()).get(`${api}/expenses/${expenseId}`).set(authB).expect(404);
    await request(app.getHttpServer())
      .patch(`${api}/expenses/${expenseId}`)
      .set(authB)
      .send({ description: 'Hijacked' })
      .expect(404);
    await request(app.getHttpServer()).delete(`${api}/expenses/${expenseId}`).set(authB).expect(404);

    await request(app.getHttpServer())
      .get(`${api}/expenses/${expenseId}/payments`)
      .set(authB)
      .expect(404);
    await request(app.getHttpServer()).delete(`${api}/payments/${paymentId}`).set(authB).expect(404);

    await request(app.getHttpServer()).get(`${api}/vouchers/${voucherId}`).set(authB).expect(404);
    await request(app.getHttpServer())
      .post(`${api}/vouchers/${voucherId}/void`)
      .set(authB)
      .send({ reason: 'Cross tenant void attempt' })
      .expect(404);

    await request(app.getHttpServer())
      .get(`${api}/attachments/${attachmentId}/url`)
      .set(authB)
      .expect(404);
    await request(app.getHttpServer())
      .delete(`${api}/attachments/${attachmentId}`)
      .set(authB)
      .expect(404);

    await request(app.getHttpServer())
      .patch(`${api}/notifications/${notificationId}/read`)
      .set(authB)
      .expect(404);
  });

  it('never leaks Org A records in Org B list endpoints and blocks creating an expense for Org A supplier', async () => {
    const authB = { Authorization: `Bearer ${orgB.ownerToken}` };

    const suppliers = await request(app.getHttpServer()).get(`${api}/suppliers`).set(authB).expect(200);
    expect(suppliers.body.data).toEqual([]);

    const expenses = await request(app.getHttpServer()).get(`${api}/expenses`).set(authB).expect(200);
    expect(expenses.body.data).toEqual([]);

    const vouchers = await request(app.getHttpServer()).get(`${api}/vouchers`).set(authB).expect(200);
    expect(vouchers.body.data).toEqual([]);

    const notifications = await request(app.getHttpServer())
      .get(`${api}/notifications`)
      .set(authB)
      .expect(200);
    expect(notifications.body.data).toEqual([]);

    await request(app.getHttpServer())
      .post(`${api}/expenses`)
      .set(authB)
      .send({
        supplierId,
        date: toNairobiDateString(new Date()),
        description: 'Cross-org expense attempt',
        category: 'Materials',
        amount: '1500.00',
      })
      .expect(404);
  });
});
