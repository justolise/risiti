import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { toNairobiDateString } from "../src/common/dates";
import { env } from "../src/config/env";
import type { PrismaService } from "../src/prisma/prisma.service";
import {
  createE2eApp,
  createStaffUser,
  registerOrg,
  truncateDatabase,
} from "./bootstrap";

describe("Role checks (e2e)", () => {
  const api = `/${env.API_PREFIX}`;
  let app: INestApplication;
  let prisma: PrismaService;

  let ownerToken: string;
  let staffToken: string;
  let supplierId: string;
  let expenseId: string;
  let paymentId: string;
  let voucherId: string;
  let whtRateId: string;

  beforeAll(async () => {
    const setup = await createE2eApp({ demoJobsEnabled: true });
    app = setup.app;
    prisma = setup.prisma;
    await truncateDatabase(prisma);

    const org = await registerOrg(app, "roles");
    ownerToken = org.ownerToken;
    const staff = await createStaffUser(app, prisma, org.orgId, "roles");
    staffToken = staff.token;

    const today = toNairobiDateString(new Date());

    const supRes = await request(app.getHttpServer())
      .post(`${api}/suppliers`)
      .set("Authorization", `Bearer ${staffToken}`)
      .send({
        name: "Roles Supplier",
        phone: "0722112233",
        kraPin: "P051234567Z",
      })
      .expect(201);
    supplierId = supRes.body.id as string;

    const expRes = await request(app.getHttpServer())
      .post(`${api}/expenses`)
      .set("Authorization", `Bearer ${staffToken}`)
      .send({
        supplierId,
        date: today,
        description: "Consulting work",
        category: "Professional fees",
        amount: "10000.00",
      })
      .expect(201);
    expenseId = expRes.body.id as string;

    await request(app.getHttpServer())
      .post(`${api}/expenses/${expenseId}/etims`)
      .set("Authorization", `Bearer ${staffToken}`)
      .send({ invoiceNo: "INV-ROLES-015" })
      .expect(201);

    const payRes = await request(app.getHttpServer())
      .post(`${api}/expenses/${expenseId}/payments`)
      .set("Authorization", `Bearer ${staffToken}`)
      .send({
        method: "CASH",
        amount: "2000.00",
        paidAt: new Date().toISOString(),
      })
      .expect(201);
    paymentId = payRes.body.id as string;

    const vchRes = await request(app.getHttpServer())
      .post(`${api}/expenses/${expenseId}/voucher`)
      .set("Authorization", `Bearer ${staffToken}`)
      .expect(201);
    voucherId = vchRes.body.id as string;

    const rates = await request(app.getHttpServer())
      .get(`${api}/wht-rates`)
      .set("Authorization", `Bearer ${staffToken}`)
      .expect(200);
    whtRateId = rates.body[0].id as string;
  });

  afterAll(async () => {
    await app.close();
  });

  it("denies STAFF with 403 on all OWNER-only routes", async () => {
    const authStaff = { Authorization: `Bearer ${staffToken}` };

    await request(app.getHttpServer())
      .delete(`${api}/suppliers/${supplierId}`)
      .set(authStaff)
      .expect(403);
    await request(app.getHttpServer())
      .delete(`${api}/expenses/${expenseId}`)
      .set(authStaff)
      .expect(403);
    await request(app.getHttpServer())
      .delete(`${api}/payments/${paymentId}`)
      .set(authStaff)
      .expect(403);
    await request(app.getHttpServer())
      .post(`${api}/vouchers/${voucherId}/void`)
      .set(authStaff)
      .send({ reason: "Unauthorized void attempt" })
      .expect(403);

    await request(app.getHttpServer())
      .post(`${api}/wht-rates`)
      .set(authStaff)
      .send({ category: "CustomCat", rate: "0.0500", thresholdKes: "0.00" })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`${api}/wht-rates/${whtRateId}`)
      .set(authStaff)
      .send({ rate: "0.0300" })
      .expect(403);
    await request(app.getHttpServer())
      .delete(`${api}/wht-rates/${whtRateId}`)
      .set(authStaff)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`${api}/org/settings`)
      .set(authStaff)
      .send({ name: "Renamed" })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`${api}/expenses/${expenseId}/etims`)
      .set(authStaff)
      .expect(403);
    await request(app.getHttpServer())
      .get(`${api}/audit-logs`)
      .set(authStaff)
      .expect(403);
    await request(app.getHttpServer())
      .post(`${api}/jobs/run-reminders`)
      .set(authStaff)
      .expect(403);
  });

  it("allows OWNER on all OWNER-only routes", async () => {
    const authOwner = { Authorization: `Bearer ${ownerToken}` };

    await request(app.getHttpServer())
      .get(`${api}/audit-logs`)
      .set(authOwner)
      .expect(200);
    await request(app.getHttpServer())
      .post(`${api}/jobs/run-reminders`)
      .set(authOwner)
      .expect(201);
    await request(app.getHttpServer())
      .patch(`${api}/org/settings`)
      .set(authOwner)
      .send({ corporateTaxRate: "0.3000" })
      .expect(200);

    const createdRate = await request(app.getHttpServer())
      .post(`${api}/wht-rates`)
      .set(authOwner)
      .send({ category: "Security", rate: "0.0500", thresholdKes: "24000.00" })
      .expect(201);
    const customRateId = createdRate.body.id as string;

    await request(app.getHttpServer())
      .patch(`${api}/wht-rates/${customRateId}`)
      .set(authOwner)
      .send({ rate: "0.1000" })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`${api}/wht-rates/${customRateId}`)
      .set(authOwner)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`${api}/expenses/${expenseId}/etims`)
      .set(authOwner)
      .expect(200);
    await request(app.getHttpServer())
      .delete(`${api}/payments/${paymentId}`)
      .set(authOwner)
      .expect(200);
    await request(app.getHttpServer())
      .post(`${api}/vouchers/${voucherId}/void`)
      .set(authOwner)
      .send({ reason: "Replaced by new voucher" })
      .expect(201);
    await request(app.getHttpServer())
      .delete(`${api}/expenses/${expenseId}`)
      .set(authOwner)
      .expect(200);
    await request(app.getHttpServer())
      .delete(`${api}/suppliers/${supplierId}`)
      .set(authOwner)
      .expect(200);
  });
});
function beforeAll(arg0: () => Promise<void>) {
  throw new Error("Function not implemented.");
}

function afterAll(arg0: () => Promise<void>) {
  throw new Error("Function not implemented.");
}
