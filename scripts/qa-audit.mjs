import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function check(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name} -> ${err.message}`);
    process.exitCode = 1;
  }
}

check('Build output dist/ exists', () => {
  assert.ok(fs.existsSync(distDir), 'dist/ directory missing. Run `npm run build` first.');
  for (const rel of [
    'index.html',
    'manifest.webmanifest',
    'sw.js',
    '_redirects',
    '_headers',
    'favicon.svg',
    'favicon.ico',
    'icons/apple-touch-icon.png',
    'icons/icon-192.png',
    'icons/icon-512.png',
  ]) {
    assert.ok(fs.existsSync(path.join(distDir, rel)), `Missing dist/${rel}`);
  }
});

check('No server secrets or private keys leaked into src/ or dist/', () => {
  const forbiddenPatterns = [
    /ANTHROPIC_API_KEY/,
    /GEMINI_API_KEY/,
    /SUPABASE_SERVICE_ROLE_KEY/,
    /sk-ant-[a-zA-Z0-9_-]{10,}/,
    /AIza[0-9A-Za-z_-]{20,}/,
    /AQ\.[A-Za-z0-9_-]{20,}/,
  ];
  const filesToScan = [
    ...walkFiles(path.join(rootDir, 'src')),
    ...walkFiles(distDir).filter((f) => /\.(js|css|html|webmanifest)$/.test(f)),
  ];

  for (const filePath of filesToScan) {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden secret pattern ${pattern} found in ${path.relative(rootDir, filePath)}`
      );
    }
  }
});

check('No offline transaction localStorage persistence in src/ (out of scope V1)', () => {
  for (const filePath of walkFiles(path.join(rootDir, 'src'))) {
    const content = fs.readFileSync(filePath, 'utf8');
    const codeOnly = content.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.equal(
      /\blocalStorage\b/.test(codeOnly),
      false,
      `localStorage usage found in ${path.relative(rootDir, filePath)}`
    );
  }
});

check('Database schema enables RLS on all tables and locks UPDATE + PIN privacy cleanly', () => {
  const sql001 = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/001_initial_schema.sql'),
    'utf8'
  );
  for (const table of ['profiles', 'incomes', 'expenses', 'receipt_scan_logs']) {
    assert.match(sql001, new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`, 'i'));
  }

  const sql004 = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/004_v1_1_features.sql'),
    'utf8'
  );
  assert.match(sql004, /ALTER TABLE public\.budgets ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql004, /REVOKE ALL ON TABLE private\.user_security_pins FROM PUBLIC, anon, authenticated/i);
  for (const policy of [
    'profiles_update_own',
    'incomes_update_own',
    'expenses_update_own',
    'budgets_update_own',
  ]) {
    assert.match(
      sql004,
      new RegExp(`CREATE POLICY "${policy}"[\\s\\S]*?FOR UPDATE[\\s\\S]*?USING[\\s\\S]*?WITH CHECK`, 'i')
    );
  }
});

check('PRD design tokens & mobile responsiveness rules are preserved', () => {
  const tokens = fs.readFileSync(path.join(rootDir, 'src/styles/tokens.css'), 'utf8');
  for (const hex of [
    '#142D4E',
    '#3975D7',
    '#F6F8FB',
    '#FFFFFF',
    '#172638',
    '#8491A2',
    '#169B62',
    '#DC5353',
    '#E5EAF0',
  ]) {
    assert.ok(tokens.toUpperCase().includes(hex), `Missing brand token ${hex}`);
  }
  assert.match(tokens, /--touch-min:\s*44px/);

  const componentsCss = fs.readFileSync(path.join(rootDir, 'src/styles/components.css'), 'utf8');
  assert.match(componentsCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(componentsCss, /font-size:\s*16px/);
  for (const selector of [
    '.app-page-enter',
    '.t-tabs',
    '.t-tabs-pill',
    '.t-icon-swap',
    '.t-success-check',
    '.t-shimmer',
    '.t-subtle-number',
    '.filter-grid',
    'minmax(0, 1fr)',
    'input[type="date"].field__input',
    'select.field__input',
  ]) {
    assert.ok(componentsCss.includes(selector), `Missing motion selector ${selector}`);
  }
});

check('Hosting configs (vercel.json, _redirects, _headers) are valid', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8'));
  assert.ok(Array.isArray(vercel.rewrites) && vercel.rewrites.length > 0);
  assert.ok(vercel.rewrites[0].source.includes('sw\\.js'));
  assert.ok(Array.isArray(vercel.headers) && vercel.headers.length >= 3);
});

check('Migrations 001-003 and Edge Function scan-receipt hardening are in place', () => {
  for (const mig of [
    'supabase/migrations/001_initial_schema.sql',
    'supabase/migrations/002_monthly_summary_rpc.sql',
    'supabase/migrations/003_claim_receipt_scan_rpc.sql',
  ]) {
    assert.ok(fs.existsSync(path.join(rootDir, mig)), `Missing ${mig}`);
  }

  const sql003 = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/003_claim_receipt_scan_rpc.sql'),
    'utf8'
  );
  assert.match(sql003, /pg_advisory_xact_lock/);
  assert.match(sql003, /REVOKE ALL ON FUNCTION public\.claim_receipt_scan.*FROM authenticated/i);
  assert.match(sql003, /GRANT EXECUTE ON FUNCTION public\.claim_receipt_scan.*TO service_role/i);

  const edgeIndex = fs.readFileSync(
    path.join(rootDir, 'supabase/functions/scan-receipt/index.ts'),
    'utf8'
  );
  assert.match(edgeIndex, /max_tokens:\s*4096/);
  assert.match(edgeIndex, /effort:\s*'low'/);
  assert.match(edgeIndex, /claim_receipt_scan/);
});

if (process.exitCode && process.exitCode !== 0) {
  process.exit(process.exitCode);
}
console.log('KASARA_QA_AUDIT_OK');
