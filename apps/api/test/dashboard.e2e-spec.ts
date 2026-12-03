import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { nairobiMonthRange, toNairobiDateString } from "../src/common/dates";
import { env } from "../src/config/env";
import type { PrismaService } from "../src/prisma/prisma.service";
import { createE2eApp, registerOrg, truncateDatabase } from "./bootstrap";

describe("Dashboard and Exposure Report (e2e)", () => {
  const api = `/${env.API_PREFIX}`;
  let app: INestApplication;
  let prisma: PrismaService;
  let ownerToken: string;

  const currentMonth = nairobiMonthRange();
  const today = toNairobiDateString(new Date());

  beforeAll(async () => {
    const setup = await createE2eApp();
    app = setup.app;
    prisma = setup.prisma;
    await truncateDatabase(prisma);

    const org = await registerOrg(app, "dash");
    ownerToken = org.ownerToken;
    const auth = { Authorization: `Bearer ${ownerToken}` };

    const supRes = await request(app.getHttpServer())
      .post(`${api}/suppliers`)
      .set(auth)
      .send({
        name: "Dashboard Timber Co",
        phone: "0744556677",
        kraPin: "P051234567Z",
      })
      .expect(201);
    const supplierId = supRes.body.id as string;

    // 1. COMPLIANT expense: KES 10,000.00
    const exp1 = await request(app.getHttpServer())
      .post(`${api}/expenses`)
      .set(auth)
      .send({
        supplierId,
        date: today,
        description: "Verified steel frames",
        category: "Materials",
        amount: "10000.00",
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`${api}/expenses/${exp1.body.id}/etims`)
      .set(auth)
      .send({ invoiceNo: "INV-DASH-001" })
      .expect(201);

    // 2. SUPPORTED expense: KES 5,000.00 (PIN + payment + voucher -> exposureDefensible = 1,500.00)
    const exp2 = await request(app.getHttpServer())
      .post(`${api}/expenses`)
      .set(auth)
      .send({
        supplierId,
        date: today,
        description: "Supported casual delivery",
        category: "Transport",
        amount: "5000.00",
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`${api}/expenses/${exp2.body.id}/payments`)
      .set(auth)
      .send({
        method: "MPESA_MANUAL",
        amount: "5000.00",
        paidAt: new Date().toISOString(),
        mpesaReceipt: "QK99887766",
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`${api}/expenses/${exp2.body.id}/voucher`)
      .set(auth)
      .expect(201);

    // 3. AT_RISK expense with formula injection description: KES 2,000.00 (exposureAtRisk = 600.00)
    await request(app.getHttpServer())
      .post(`${api}/expenses`)
      .set(auth)
      .send({
        supplierId,
        date: today,
        description: '=CMD|"calc"!A0',
        category: "Other",
        amount: "2000.00",
      })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns accurate KPI metrics, trend, top-risk suppliers, and action queue", async () => {
    const auth = { Authorization: `Bearer ${ownerToken}` };

    const summary = await request(app.getHttpServer())
      .get(
        `${api}/dashboard/summary?from=${currentMonth.from}&to=${currentMonth.to}`,
      )
      .set(auth)
      .expect(200);

    expect(summary.body).toMatchObject({
      total: "17000.00",
      compliantValue: "10000.00",
      supportedValue: "5000.00",
      atRiskValue: "2000.00",
      compliantPct: "58.82",
      exposureAtRisk: "600.00",
      exposureDefensible: "1500.00",
      expenseCount: 3,
    });

    const trend = await request(app.getHttpServer())
      .get(`${api}/dashboard/trend?months=6`)
      .set(auth)
      .expect(200);
    expect(trend.body).toHaveLength(6);
    expect(trend.body[5].totalSpend).toBe("17000.00");

    const topRisk = await request(app.getHttpServer())
      .get(
        `${api}/dashboard/top-risk-suppliers?from=${currentMonth.from}&to=${currentMonth.to}`,
      )
      .set(auth)
      .expect(200);
    expect(topRisk.body).toHaveLength(1);
    expect(topRisk.body[0].atRiskAmount).toBe("2000.00");

    const queue = await request(app.getHttpServer())
      .get(`${api}/dashboard/action-queue?limit=10`)
      .set(auth)
      .expect(200);
    expect(queue.body).toHaveLength(1);
    expect(queue.body[0].nextAction).toBe("Record payment");
  });

  it("exports UTF-8 BOM CSV with header row, totals row, and formula injection neutralisation", async () => {
    const auth = { Authorization: `Bearer ${ownerToken}` };

    const res = await request(app.getHttpServer())
      .get(
        `${api}/reports/exposure?from=${currentMonth.from}&to=${currentMonth.to}&format=csv`,
      )
      .set(auth)
      .expect(200);

    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toContain(
      `risiti-exposure-${currentMonth.from}-${currentMonth.to}.csv`,
    );

    const csvText = res.text;
    const lines = csvText.replace(/^\uFEFF/, "").split("\r\n");
    expect(lines[0]).toBe(
      "Date,Supplier,Supplier KRA PIN,Category,Description,Amount (KES),Status,Estimated exposure (KES),Voucher number,M-Pesa code(s),eTIMS invoice number",
    );
    expect(csvText).toContain("'=CMD");
    expect(lines[lines.length - 1]).toContain(
      ",TOTAL,,,3 expenses,17000.00,,2100.00,,,",
    );
  });
});
