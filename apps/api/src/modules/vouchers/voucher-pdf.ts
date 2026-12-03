import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { formatKesAmount } from '../../common/money';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfmake = require('pdfmake') as typeof import('pdfmake');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const helveticaFonts = require('pdfmake/standard-fonts/Helvetica') as Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const courierFonts = require('pdfmake/standard-fonts/Courier') as Record<string, unknown>;

const ALLOWED_STANDARD_FONTS = new Set([
  'Helvetica',
  'Helvetica-Bold',
  'Helvetica-Oblique',
  'Helvetica-BoldOblique',
  'Courier',
  'Courier-Bold',
  'Courier-Oblique',
  'Courier-BoldOblique',
]);

let fontsConfigured = false;
function ensureFonts() {
  if (!fontsConfigured) {
    pdfmake.setFonts({
      ...(helveticaFonts as Parameters<typeof pdfmake.setFonts>[0]),
      ...(courierFonts as Parameters<typeof pdfmake.setFonts>[0]),
    });
    pdfmake.setUrlAccessPolicy(() => false);
    pdfmake.setLocalAccessPolicy((resourcePath) => ALLOWED_STANDARD_FONTS.has(resourcePath));
    fontsConfigured = true;
  }
}

export interface VoucherPdfPayment {
  method: string;
  mpesaReceipt: string | null;
  paidAt: Date;
  amount: string;
}

export interface VoucherPdfData {
  orgName: string;
  voucherNumber: string;
  issuedAt: Date;
  supplierName: string;
  supplierPhone: string;
  supplierKraPin: string | null;
  supplierHasNationalId: boolean;
  expenseDescription: string;
  expenseCategory: string;
  expenseDate: Date;
  grossAmount: string;
  whtRate: string;
  whtAmount: string;
  netPayable: string;
  payments: VoucherPdfPayment[];
  acceptedAt: Date | null;
  acceptedByName: string | null;
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatMethodLabel(method: string): string {
  if (method === 'MPESA_MANUAL') return 'M-Pesa';
  if (method === 'BANK') return 'Bank transfer';
  if (method === 'CASH') return 'Cash';
  return method;
}

function formatPercent(rate: string): string {
  const pct = Number(rate) * 100;
  return `${pct.toFixed(2)}%`;
}

export async function generateVoucherPdf(data: VoucherPdfData): Promise<Buffer> {
  ensureFonts();

  const supplierTaxIdentity = data.supplierKraPin
    ? `KRA PIN: ${data.supplierKraPin}`
    : data.supplierHasNationalId
      ? 'National ID on file'
      : 'No KRA PIN or ID on file';

  const paymentRows =
    data.payments.length > 0
      ? data.payments.map((p) => [
          formatMethodLabel(p.method),
          { text: p.mpesaReceipt ?? '—', font: 'Courier' },
          formatIsoDate(p.paidAt),
          { text: formatKesAmount(p.amount), alignment: 'right' as const },
        ])
      : [[{ text: 'No payments recorded yet.', colSpan: 4, color: '#64748B' }, '', '', '']];

  const acceptanceText = data.acceptedAt
    ? `Accepted by ${data.acceptedByName ?? 'supplier'} on ${formatIsoDate(data.acceptedAt)}`
    : 'Not yet accepted';

  // TODO(Day 4+): Embed QR verification link pointing to the public supplier acceptance endpoint.

  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [40, 44, 40, 56],
    defaultStyle: {
      font: 'Helvetica',
      fontSize: 10,
      color: '#0F172A',
    },
    footer: {
      margin: [40, 12, 40, 0],
      text: 'This voucher supports your records. It does not replace an eTIMS invoice.',
      fontSize: 8.5,
      color: '#64748B',
      alignment: 'center',
    },
    content: [
      {
        columns: [
          {
            stack: [
              { text: data.orgName, fontSize: 16, bold: true, color: '#0F766E' },
              { text: 'Payment voucher', fontSize: 12, bold: true, margin: [0, 2, 0, 0] },
            ],
          },
          {
            alignment: 'right',
            stack: [
              { text: data.voucherNumber, font: 'Courier', fontSize: 13, bold: true },
              { text: `Issued: ${formatIsoDate(data.issuedAt)}`, fontSize: 9, color: '#64748B' },
            ],
          },
        ],
        margin: [0, 0, 0, 18],
      },
      {
        columns: [
          {
            width: '*',
            stack: [
              { text: 'SUPPLIER', fontSize: 8, bold: true, color: '#64748B', margin: [0, 0, 0, 4] },
              { text: data.supplierName, bold: true },
              { text: data.supplierPhone, color: '#334155', margin: [0, 2, 0, 0] },
              { text: supplierTaxIdentity, color: '#334155', margin: [0, 2, 0, 0] },
            ],
          },
          {
            width: '*',
            stack: [
              { text: 'EXPENSE', fontSize: 8, bold: true, color: '#64748B', margin: [0, 0, 0, 4] },
              { text: data.expenseDescription, bold: true },
              { text: `Category: ${data.expenseCategory}`, color: '#334155', margin: [0, 2, 0, 0] },
              { text: `Date: ${formatIsoDate(data.expenseDate)}`, color: '#334155', margin: [0, 2, 0, 0] },
            ],
          },
        ],
        margin: [0, 0, 0, 18],
      },
      {
        text: 'AMOUNTS SUMMARY',
        fontSize: 8,
        bold: true,
        color: '#64748B',
        margin: [0, 0, 0, 6],
      },
      {
        table: {
          widths: ['*', 140],
          body: [
            [
              { text: 'Gross amount', fillColor: '#F8FAFC' },
              { text: formatKesAmount(data.grossAmount), alignment: 'right', fillColor: '#F8FAFC' },
            ],
            [
              `Withholding tax (${formatPercent(data.whtRate)})`,
              { text: formatKesAmount(data.whtAmount), alignment: 'right' },
            ],
            [
              { text: 'Net payable', bold: true, fillColor: '#F1F5F9' },
              {
                text: formatKesAmount(data.netPayable),
                bold: true,
                alignment: 'right',
                fillColor: '#F1F5F9',
              },
            ],
          ],
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 18],
      },
      {
        text: 'RECORDED PAYMENTS',
        fontSize: 8,
        bold: true,
        color: '#64748B',
        margin: [0, 0, 0, 6],
      },
      {
        table: {
          widths: ['*', 110, 80, 110],
          body: [
            [
              { text: 'Method', bold: true, fillColor: '#F8FAFC' },
              { text: 'M-Pesa code', bold: true, fillColor: '#F8FAFC' },
              { text: 'Date', bold: true, fillColor: '#F8FAFC' },
              { text: 'Amount', bold: true, alignment: 'right', fillColor: '#F8FAFC' },
            ],
            ...paymentRows,
          ],
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 18],
      },
      {
        text: 'SUPPLIER ACCEPTANCE',
        fontSize: 8,
        bold: true,
        color: '#64748B',
        margin: [0, 0, 0, 4],
      },
      {
        text: acceptanceText,
        color: '#334155',
      },
    ],
  };

  const created = pdfmake.createPdf(docDefinition);
  return created.getBuffer();
}
