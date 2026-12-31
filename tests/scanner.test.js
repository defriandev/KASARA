import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkClaudeStopReason,
  checkGeminiFinishReason,
  detectImageMediaType,
  extractGeminiResponseText,
  getJakartaDayStartIso,
  isValidCalendarDate as isValidServerCalendarDate,
  parseClaudeReceiptJson,
  parseReceiptAmount,
  resolveAiProvider,
  uint8ArrayToBase64,
} from '../supabase/functions/scan-receipt/lib.ts';
import { parseRupiahInput } from '../src/lib/currency.js';
import { isValidCalendarDate as isValidClientCalendarDate } from '../src/lib/date.js';
import { normalizeExtractedReceipt, validateReceiptFile } from '../src/lib/receipt.js';
import { validateTransactionInput } from '../src/lib/validators.js';
import {
  fetchRemainingScanQuota,
  scanReceiptImage,
} from '../src/services/receiptScanner.js';
import { createExpense } from '../src/services/transactions.js';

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

test('edge lib.ts: handles Claude stop_reason max_tokens, refusal, and end_turn', () => {
  assert.equal(checkClaudeStopReason('end_turn').ok, true);

  const maxTokens = checkClaudeStopReason('max_tokens');
  assert.equal(maxTokens.ok, false);
  assert.equal(maxTokens.status, 502);

  const refusal = checkClaudeStopReason('refusal');
  assert.equal(refusal.ok, false);
  assert.equal(refusal.status, 422);
});

test('nominal parser (server & client): accepts valid IDR formats and turns ambiguous formats to null', () => {
  const accepted = [
    [45000, 45000],
    ['45000', 45000],
    ['45.000', 45000],
    ['Rp 45.000', 45000],
    ['Rp45.000', 45000],
    ['45.000,00', 45000],
    ['Rp 45.000,00', 45000],
    ['45000,00', 45000],
    ['1.250.000,00', 1250000],
  ];

  for (const [input, expected] of accepted) {
    assert.equal(parseReceiptAmount(input), expected, `server parseReceiptAmount(${String(input)})`);
    assert.equal(parseRupiahInput(input), expected, `client parseRupiahInput(${String(input)})`);
  }

  const ambiguousOrInvalid = [
    '45,000',
    '45.00',
    '45.5',
    '45,5',
    '45.000,50',
    '45 000',
    '1.23.456',
    'Rp ',
    '0',
    '0,00',
    '-45000',
    45000.5,
    0,
    -100,
    null,
    '',
  ];

  for (const bad of ambiguousOrInvalid) {
    assert.equal(parseReceiptAmount(bad), null, `server should reject ${String(bad)}`);
    assert.equal(parseRupiahInput(bad), null, `client should reject ${String(bad)}`);
  }
});

test('calendar date validator (server & client): rejects impossible dates like 2026-02-31', async () => {
  const validDates = ['2026-02-28', '2024-02-29', '2026-04-30', '2026-12-31'];
  for (const d of validDates) {
    assert.equal(isValidServerCalendarDate(d), true, `server should accept ${d}`);
    assert.equal(isValidClientCalendarDate(d), true, `client should accept ${d}`);
  }

  const impossibleDates = [
    '2026-02-31',
    '2026-02-29',
    '2026-04-31',
    '2026-06-31',
    '2026-11-31',
    '2026-13-01',
    '2026-00-10',
    '2026-02-00',
    '29-12-2026',
  ];

  for (const bad of impossibleDates) {
    assert.equal(isValidServerCalendarDate(bad), false, `server should reject ${bad}`);
    assert.equal(isValidClientCalendarDate(bad), false, `client should reject ${bad}`);

    const parsed = parseClaudeReceiptJson(
      JSON.stringify({
        merchant_name: 'Toko Contoh',
        total_amount: '45.000,00',
        transaction_date: bad,
        category: 'Belanja',
      })
    );
    assert.equal(parsed.transaction_date, null, `Claude parser must nullify ${bad}`);
    assert.equal(parsed.total_amount, 45000);

    const normalized = normalizeExtractedReceipt(
      { merchant_name: 'Toko', total_amount: '45.000', transaction_date: bad, category: 'Belanja' },
      '2026-12-30'
    );
    assert.equal(normalized.transactionDate, '2026-12-30');
    assert.ok(normalized.missingFields.includes('tanggal struk'));

    const formValidation = validateTransactionInput({
      amountRaw: '45.000',
      description: 'Toko',
      transactionDate: bad,
      category: 'Belanja',
      requireCategory: true,
    });
    assert.match(formValidation.error, /Tanggal transaksi tidak valid/);

    await assert.rejects(
      createExpense({
        userId: 'u1',
        amount: 45000,
        description: 'Toko',
        category: 'Belanja',
        transactionDate: bad,
        client: {},
      }),
      /Tanggal transaksi tidak valid/
    );
  }
});

test('edge lib.ts: parses and sanitizes Claude receipt JSON responses', () => {
  const fenced = [
    '```json',
    '{',
    '  "merchant_name": "Warung Mbak Sri",',
    '  "total_amount": "Rp 45.000,00",',
    '  "transaction_date": "2026-12-29",',
    '  "category": "Makanan",',
    '  "confidence": "high"',
    '}',
    '```',
  ].join('\n');

  assert.deepEqual(parseClaudeReceiptJson(fenced), {
    merchant_name: 'Warung Mbak Sri',
    total_amount: 45000,
    transaction_date: '2026-12-29',
    category: 'Makanan',
    confidence: 'high',
  });

  const ambiguousAmount = parseClaudeReceiptJson(
    '{"merchant_name":"","total_amount":"45.000,50","transaction_date":"2026-02-31","category":"Investasi"}'
  );
  assert.equal(ambiguousAmount.total_amount, null);
  assert.equal(ambiguousAmount.transaction_date, null);
  assert.equal(ambiguousAmount.category, 'Lainnya');
});

test('receipt.js: validates upload files and normalizes missing AI fields', () => {
  assert.match(validateReceiptFile({ type: 'application/pdf', size: 1000 }), /JPEG, PNG, atau WEBP/);
  assert.match(validateReceiptFile({ type: 'image/jpeg', size: 20 * 1024 * 1024 }), /15 MB/);
  assert.equal(validateReceiptFile({ type: 'image/jpeg', size: 500000 }), '');

  const normalized = normalizeExtractedReceipt(
    { merchant_name: '', total_amount: '45,000', transaction_date: null, category: 'Belanja' },
    '2026-12-30'
  );
  assert.equal(normalized.transactionDate, '2026-12-30');
  assert.equal(normalized.amountDisplay, '');
  assert.deepEqual(normalized.missingFields, ['nama toko', 'total pembayaran', 'tanggal struk']);
});

test('receiptScanner.js: fetches daily quota and handles Edge Function responses safely', async () => {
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
        assert.equal(opts.timeout, 100000);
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

  const rawInternalErrorClient = {
    functions: {
      async invoke() {
        return {
          data: null,
          error: {
            message: 'Internal SQL error: relation receipt_scan_logs failed',
          },
        };
      },
    },
  };

  await assert.rejects(
    scanReceiptImage({ file: smallFile, client: rawInternalErrorClient }),
    /Gagal memproses pemindaian struk/
  );
});

test('edge lib.ts: resolves AI provider safely between Gemini and Claude', () => {
  assert.equal(resolveAiProvider({ geminiApiKey: 'AIzaTest' }), 'gemini');
  assert.equal(resolveAiProvider({ anthropicApiKey: 'sk-ant-test' }), 'anthropic');
  assert.equal(
    resolveAiProvider({
      providerEnv: 'gemini',
      anthropicApiKey: 'sk-ant-test',
      geminiApiKey: 'AIzaTest',
    }),
    'gemini'
  );
  assert.equal(
    resolveAiProvider({ providerEnv: 'gemini', anthropicApiKey: 'sk-ant-test' }),
    null
  );
  assert.equal(resolveAiProvider({ providerEnv: 'unknown', geminiApiKey: 'AIzaTest' }), null);
  assert.equal(resolveAiProvider({}), null);
});

test('edge lib.ts: handles Gemini finishReason, blockReason, and thought-filtered response text', () => {
  assert.equal(checkGeminiFinishReason('STOP').ok, true);

  const maxTokens = checkGeminiFinishReason('MAX_TOKENS');
  assert.equal(maxTokens.ok, false);
  assert.equal(maxTokens.status, 502);

  const safety = checkGeminiFinishReason('SAFETY');
  assert.equal(safety.ok, false);
  assert.equal(safety.status, 422);

  const promptBlocked = checkGeminiFinishReason(undefined, 'PROHIBITED_CONTENT');
  assert.equal(promptBlocked.ok, false);
  assert.equal(promptBlocked.status, 422);

  const text = extractGeminiResponseText({
    candidates: [
      {
        content: {
          parts: [
            { thought: true, text: 'internal reasoning' },
            {
              text: '{"merchant_name":"Kopi Kenangan","total_amount":28000,"transaction_date":"2026-12-30","category":"Makanan","confidence":"high"}',
            },
          ],
        },
      },
    ],
  });

  const parsed = parseClaudeReceiptJson(text);
  assert.deepEqual(parsed, {
    merchant_name: 'Kopi Kenangan',
    total_amount: 28000,
    transaction_date: '2026-12-30',
    category: 'Makanan',
    confidence: 'high',
  });

  assert.throws(() => extractGeminiResponseText({ candidates: [] }), /tidak mengandung teks JSON/i);
});
