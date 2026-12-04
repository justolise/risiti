import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREENSHOT_DIR = path.resolve(__dirname, '../../../docs/screenshots');
const DEMO_EMAIL = process.env.SEED_OWNER_EMAIL || 'owner@demo.risiti.local';
const DEMO_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'Demo#12345';

async function assertNoSeriousOrCriticalA11yViolations(page: Page, routeLabel: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    blocking,
    `Axe serious/critical violations on ${routeLabel}: ${JSON.stringify(blocking, null, 2)}`,
  ).toEqual([]);
}

async function saveShot(page: Page, viewportLabel: string, name: string) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, `${name}-${viewportLabel}.png`),
    fullPage: true,
  });
}

test.describe('Accessibility and screenshot pass', () => {
  test('checks public routes, logs in as demo owner, audits protected pages, and captures screenshots', async ({
    page,
  }, testInfo) => {
    const viewportLabel = testInfo.project.name;

    await page.goto('/login');
    await page.waitForLoadState('networkidle');
    await assertNoSeriousOrCriticalA11yViolations(page, '/login');
    await saveShot(page, viewportLabel, 'login');

    await page.goto('/register');
    await page.waitForLoadState('networkidle');
    await assertNoSeriousOrCriticalA11yViolations(page, '/register');
    await saveShot(page, viewportLabel, 'register');

    await page.goto('/portal/invalid-token');
    await page.waitForLoadState('networkidle');
    await assertNoSeriousOrCriticalA11yViolations(page, '/portal/invalid-token');
    await saveShot(page, viewportLabel, 'portal-invalid');

    // Log in as demo owner
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(DEMO_EMAIL);
    await page.getByLabel(/password/i).fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: /log in/i }).click();
    await page.waitForURL('**/dashboard');
    await page.waitForLoadState('networkidle');

    const protectedRoutes = [
      { path: '/dashboard', name: 'dashboard' },
      { path: '/expenses', name: 'expenses' },
      { path: '/suppliers', name: 'suppliers' },
      { path: '/vouchers', name: 'vouchers' },
      { path: '/reports', name: 'reports' },
      { path: '/settings', name: 'settings' },
    ];

    for (const route of protectedRoutes) {
      await page.goto(route.path);
      await page.waitForLoadState('networkidle');
      await assertNoSeriousOrCriticalA11yViolations(page, route.path);
      await saveShot(page, viewportLabel, route.name);
    }

    // Dark theme screenshot for dashboard on desktop
    if (viewportLabel === 'desktop') {
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: /switch to dark theme/i }).click();
      await assertNoSeriousOrCriticalA11yViolations(page, '/dashboard (dark)');
      await saveShot(page, viewportLabel, 'dashboard-dark');
    }
  });
});
