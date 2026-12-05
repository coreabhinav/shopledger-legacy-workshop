const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

function riceLine(price, qty = 1) {
  return {
    id: 1,
    name: 'Indrayani Basmati Rice 5kg',
    sku: 'GRN-001',
    hsn: '1006',
    price,
    qty
  };
}

test('CURRENT BEHAVIOUR: order pricing applies the HSN 1006 five percent slab', () => {
  const totals = pricing.computeTotals([riceLine(640)], '');

  assert.deepEqual(
    {
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxable: totals.taxable,
      tax: totals.tax,
      cgst: totals.cgst,
      sgst: totals.sgst,
      total: totals.total,
      lineGstPercent: totals.lines[0].gstPercent
    },
    {
      subtotal: 640,
      discount: 0,
      taxable: 640,
      tax: 32,
      cgst: 16,
      sgst: 16,
      total: 672,
      lineGstPercent: 5
    }
  );
});

test('CORRECT BEHAVIOUR: invoice calculation uses the HSN 1006 five percent GST slab', () => {
  const order = { items: [riceLine(640)], coupon: '' };
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    {
      subtotal: figures.subtotal,
      discount: figures.discount,
      tax: figures.tax,
      cgst: figures.cgst,
      sgst: figures.sgst,
      total: figures.total,
      lineGstPercent: figures.rows[0].gstPercent
    },
    {
      subtotal: 640,
      discount: 0,
      tax: 32,
      cgst: 16,
      sgst: 16,
      total: 672,
      lineGstPercent: 5
    }
  );
});

test('CORRECT BEHAVIOUR: invoice coupon math matches the capped ledger discount', () => {
  const items = [riceLine(2240)];
  const ledgerTotals = pricing.computeTotals(items, 'SAVE10');
  const invoiceFigures = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10' });

  assert.deepEqual(
    {
      ledgerDiscount: ledgerTotals.discount,
      ledgerTax: ledgerTotals.tax,
      ledgerTotal: ledgerTotals.total,
      invoiceDiscount: invoiceFigures.discount,
      invoiceTax: invoiceFigures.tax,
      invoiceTotal: invoiceFigures.total
    },
    {
      ledgerDiscount: 150,
      ledgerTax: 104.5,
      ledgerTotal: 2194.5,
      invoiceDiscount: 150,
      invoiceTax: 104.5,
      invoiceTotal: 2194.5
    }
  );
});

test('CORRECT BEHAVIOUR: reconciliation matches an in-memory order to its ledger totals', () => {
  const items = [riceLine(640)];
  const ledgerTotals = pricing.computeTotals(items, '');
  const db = {
    orders: [{
      id: 9001,
      date: '01/01/2022',
      customer: 'In-memory customer',
      coupon: '',
      items,
      subtotal: ledgerTotals.subtotal,
      discount: ledgerTotals.discount,
      tax: ledgerTotals.tax,
      total: ledgerTotals.total,
      status: 'completed'
    }]
  };

  const result = reports.getGstReconciliation(db);

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.deepEqual(result.rows[0], {
    orderId: 9001,
    date: '01/01/2022',
    customer: 'In-memory customer',
    coupon: '',
    ledgerSubtotal: 640,
    ledgerDiscount: 0,
    ledgerTax: 32,
    ledgerTotal: 672,
    invoiceDiscount: 0,
    invoiceTax: 32,
    invoiceTotal: 672,
    delta: 0,
    matched: true
  });
});

