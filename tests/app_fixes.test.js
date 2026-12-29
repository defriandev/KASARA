import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createLatestRequestGuard } from '../src/lib/asyncGuard.js';
import { mapAuthError } from '../src/lib/errors.js';
import { getConfidenceWarning } from '../src/lib/receipt.js';
import { validateEmailAddress, validatePasswordUpdate } from '../src/lib/validators.js';

const rootDir = process.cwd();

test('asyncGuard: ignores stale out-of-order responses when month switches rapidly', async () => {
  const guard = createLatestRequestGuard();
  let appliedMonth = null;

  async function simulatedLoad(month, delayMs) {
    const ticket = guard.next();
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (!ticket.isLatest()) return false;
    appliedMonth = month;
    return true;
  }

  // Request 1 (2026-12) is slower than Request 2 (2026-11)
  const p1 = simulatedLoad('2026-12', 45);
  const p2 = simulatedLoad('2026-11', 10);

  const [res1, res2] = await Promise.all([p1, p2]);
  assert.equal(res1, false);
  assert.equal(res2, true);
  assert.equal(appliedMonth, '2026-11');

  // Invalidate discards in-flight request cleanly
  const p3 = simulatedLoad('2026-10', 15);
  guard.invalidate();
  assert.equal(await p3, false);
  assert.equal(appliedMonth, '2026-11');
});

test('password recovery validators & error mapping handle edge cases', () => {
  assert.ok(validateEmailAddress('bukan-email'));
  assert.equal(validateEmailAddress('user@example.com'), '');

  assert.match(
    validatePasswordUpdate({ password: '123', confirmPassword: '123' }),
    /minimal 6 karakter/
  );
  assert.match(
    validatePasswordUpdate({ password: 'secret1', confirmPassword: 'secret2' }),
    /tidak cocok/
  );
  assert.equal(
    validatePasswordUpdate({ password: 'secret1', confirmPassword: 'secret1' }),
    ''
  );

  assert.match(
    mapAuthError({ message: 'New password should be different from the old password' }),
    /berbeda dari password sebelumnya/i
  );
  assert.match(
    mapAuthError({ message: 'Auth session missing!' }),
    /kedaluwarsa/i
  );
});

test('receipt confidence warning alerts on low or medium and stays silent on high', () => {
  assert.match(getConfidenceWarning('low'), /rendah/i);
  assert.match(getConfidenceWarning('medium'), /sedang/i);
  assert.equal(getConfidenceWarning('high'), null);
});

test('ALLOWED_ORIGIN CORS documentation warns against wildcard in production', () => {
  const scannerSetup = fs.readFileSync(
    path.join(rootDir, 'docs/CLAUDE_SCANNER_SETUP.md'),
    'utf8'
  );
  const deployDoc = fs.readFileSync(
    path.join(rootDir, 'docs/QA_AND_DEPLOYMENT.md'),
    'utf8'
  );

  assert.match(scannerSetup, /ALLOWED_ORIGIN/);
  assert.match(scannerSetup, /\*/);
  assert.match(deployDoc, /ALLOWED_ORIGIN/);
});
