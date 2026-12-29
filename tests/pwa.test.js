import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  isIosSafari,
  isStandaloneMode,
  shouldRegisterServiceWorker,
} from '../src/lib/pwa.js';

const rootDir = process.cwd();

test('PWA manifest.webmanifest is valid and all declared icons exist', () => {
  const raw = fs.readFileSync(path.join(rootDir, 'public/manifest.webmanifest'), 'utf8');
  const manifest = JSON.parse(raw);

  assert.equal(manifest.short_name, 'KASARA');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.theme_color, '#142D4E');
  assert.equal(manifest.background_color, '#F6F8FB');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  for (const icon of manifest.icons) {
    const filePath = path.join(rootDir, 'public', icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing icon file: ${icon.src}`);
  }
  assert.ok(fs.existsSync(path.join(rootDir, 'public/icons/apple-touch-icon.png')));
});

test('index.html includes iOS Safari PWA tags and manifest link', () => {
  const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /name="apple-mobile-web-app-capable"\s+content="yes"/);
  assert.match(html, /rel="apple-touch-icon"/);
  assert.match(html, /href="\/manifest\.webmanifest"/);
});

test('public/sw.js is valid JS and skips non-GET and cross-origin API requests', () => {
  const swSource = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8');
  new vm.Script(swSource);
  assert.match(swSource, /request\.method !== 'GET'/);
  assert.match(swSource, /url\.origin !== self\.location\.origin/);
});

test('pwa.js detects standalone mode, iOS Safari, and production SW eligibility', () => {
  assert.equal(
    isStandaloneMode({
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: true },
    }),
    true
  );
  assert.equal(
    isStandaloneMode({
      matchMedia: () => ({ matches: true }),
      navigator: { standalone: false },
    }),
    true
  );
  assert.equal(
    isStandaloneMode({
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: false },
    }),
    false
  );

  assert.equal(
    isIosSafari({
      navigator: {
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      },
    }),
    true
  );
  assert.equal(
    isIosSafari({
      navigator: {
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1',
      },
    }),
    false
  );

  assert.equal(
    shouldRegisterServiceWorker(
      { PROD: true },
      { navigator: { serviceWorker: {} }, location: { protocol: 'https:', hostname: 'kasara.app' } }
    ),
    true
  );
  assert.equal(
    shouldRegisterServiceWorker(
      { PROD: false },
      { navigator: { serviceWorker: {} }, location: { protocol: 'http:', hostname: 'localhost' } }
    ),
    false
  );
});
