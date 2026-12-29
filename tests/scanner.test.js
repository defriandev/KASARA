import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectImageMediaType,
  getJakartaDayStartIso,
  parseClaudeReceiptJson,
  uint8ArrayToBase64,
} from '../supabase/functions/scan-receipt/lib.ts';
import { normalizeExtractedReceipt, validateReceiptFile } from '../src/lib/receipt.js';
import {
  fetchRemainingScanQuota,
  scanReceiptImage,
} from '../src/services/receiptScanner.js';

test('edge lib.ts: detects magic bytes for JPEG, PNG, WEBP and rejects non-images', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const fakePdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0, 0, 0, 0]);

  assert.equal(detectImageMediaType(jpeg), 'image/jpeg');
  assert.equal(detectImageMediaType(png), 'image/png');
  assert.equal(detectImageMediaType(webp), 'image/webp');
  assert.equal(detectImageMediaType(fakePdf), null);
});

test('edge lib.ts: encodes large buffers cleanly to base64 and computes Jakarta day start', () => {
  const big = new Uint8Array(120 * 1024);
  for (let i = 0; i < big.length; i++) big[i] = i % 251;
  assert.equal(uint8ArrayToBase64(big), Buffer.from(big).toString('base64'));

  // 2026-12-30 01:00 WIB (2026-12-29 18:00 UTC) -> Jakarta day start is 2026-12-29T17:00:00.000Z
  const iso = getJakartaDayStartIso(new Date('2026-12-29T18:00:00Z'));
  assert.equal(iso, '2026-12-29T17:00:00.000Z');
});

test('edge lib.ts: parses and sanitizes Claude receipt JSON responses', () => {
  const fenced = [
    '```json',
    '{',
    '  "merchant_name": "Warung Mbak Sri",',
    '  "total_amount": "Rp 42.500",',
    '  "transaction_date": "2026-12-29",',
    '  "category": "Makanan",',
    '  "confidence": "high"',
    '}',
    '```',
  ].join('\n');

  assert.deepEqual(parseClaudeReceiptJson(fenced), {
    merchant_name: 'Warung Mbak Sri',
    total_amount: 42500,
    transaction_date: '2026-12-29',
    category: 'Makanan',
    confidence: 'high',
  });

  const unknownCat = parseClaudeReceiptJson(
    '{"merchant_name":"","total_amount":0,"transaction_date":"29-12-2026","category":"Investasi"}'
  );
  assert.equal(unknownCat.total_amount, null);
  assert.equal(unknownCat.transaction_date, null);
  assert.equal(unknownCat.category, 'Lainnya');
});

test('receipt.js: validates upload files and normalizes missing AI fields', () => {
  assert.match(validateReceiptFile({ type: 'application/pdf', size: 1000 }), /JPEG, PNG, atau WEBP/);
  assert.match(validateReceiptFile({ type: 'image/jpeg', size: 20 * 1024 * 1024 }), /15 MB/);
  assert.equal(validateReceiptFile({ type: 'image/jpeg', size: 500000 }), '');

  const normalized = normalizeExtractedReceipt(
    { merchant_name: '', total_amount: null, transaction_date: null, category: 'Belanja' },
    '2026-12-30'
  );
  assert.equal(normalized.transactionDate, '2026-12-30');
  assert.deepEqual(normalized.missingFields, ['nama toko', 'total pembayaran', 'tanggal struk']);
});

test('receiptScanner.js: fetches daily quota and handles Edge Function responses', async () => {
  const mockQuotaClient = {
    from() {
      const chain = {
        select: () => chain,
        eq: () => chain,
        in: () => chain,
        gte: () => Promise.resolve({ count: 3, error: null }),
      };
      return chain;
    },
  };

  const quota = await fetchRemainingScanQuota({
    userId: 'u1',
    dailyLimit: 10,
    client: mockQuotaClient,
  });
  assert.deepEqual(quota, { used: 3, limit: 10, remaining: 7 });

  const smallFile = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'struk.jpg', {
    type: 'image/jpeg',
  });
  const okClient = {
    functions: {
      async invoke(fnName, opts) {
        assert.equal(fnName, 'scan-receipt');
        assert.ok(opts.body instanceof FormData);
        return {
          data: {
            extracted: {
              merchant_name: 'Indomaret',
              total_amount: 55000,
              transaction_date: '2026-12-29',
              category: 'Belanja',
              confidence: 'high',
            },
            quota: { used: 4, limit: 10, remaining: 6 },
          },
          error: null,
        };
      },
    },
  };

  const scanned = await scanReceiptImage({ file: smallFile, client: okClient });
  assert.equal(scanned.extracted.merchantName, 'Indomaret');
  assert.equal(scanned.extracted.amountDisplay, '55.000');
  assert.equal(scanned.quota.remaining, 6);

  const errClient = {
    functions: {
      async invoke() {
        return {
          data: null,
          error: {
            message: 'Edge Function returned a non-2xx status code',
            context: {
              json: async () => ({ error: 'Kuota pemindaian struk harian telah habis.' }),
            },
          },
        };
      },
    },
  };

  await assert.rejects(
    scanReceiptImage({ file: smallFile, client: errClient }),
    /Kuota pemindaian struk harian telah habis/
  );
});
