/**
 * End-to-end smoke test of the Chorewheel web build in a phone-sized Chrome window.
 *
 * Expects:
 *   - the API on API_URL (default http://localhost:4000) with the demo seed loaded
 *   - the exported web app served on WEB_URL (default http://localhost:8080)
 *
 *   npm run smoke                 # run the flow, fail on any browser console error
 *   npm run screenshots           # same, and save README screenshots to docs/screenshots
 *
 * Set CHROME_PATH to use an installed Chrome instead of Playwright's Chromium.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const WEB_URL = process.env.WEB_URL ?? 'http://localhost:8080';
const SHOTS = process.env.SCREENSHOTS === '1';
const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/screenshots');

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({
  ...devices['Pixel 7'],
  // A phone-sized viewport; screenshots at 2x so they stay crisp in the README.
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: SHOTS ? 2 : 1,
});
const page = await context.newPage();
const problems = [];
// The wrong-password step deliberately triggers a 401, which Chrome logs as a resource error.
const expected = [/status of 401 \(Unauthorized\)/];
page.on('console', (msg) => {
  if (msg.type() === 'error' && !expected.some((re) => re.test(msg.text()))) {
    problems.push(`console error: ${msg.text()}`);
  }
});
const warnings = new Set();
page.on('console', (msg) => {
  if (msg.type() === 'warning') warnings.add(msg.text().slice(0, 200));
});
page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
page.on('response', (res) => {
  if (res.status() >= 500) problems.push(`HTTP ${res.status()} ${res.url()}`);
});

let step = 0;
const log = (msg) => console.info(`${String(++step).padStart(2, '0')}. ${msg}`);
const shot = async (name, fullPage = false) => {
  if (!SHOTS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage });
};
// Tab screens stay mounted; inactive ones are marked `inert`, so only target the active screen.
const live = (locator) => locator.and(page.locator(':not([inert] *)'));
const tab = (name) => page.getByRole('tab', { name }).or(page.getByRole('link', { name })).first();
const expectText = async (text) => page.getByText(text).first().waitFor({ timeout: 10_000 });

async function signInParent(email) {
  await page.goto(`${WEB_URL}/sign-in`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('chorewheel123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expectText('Today’s progress');
}

async function signInKid(name, pin) {
  await page.goto(`${WEB_URL}/sign-in`);
  await page.getByRole('tab', { name: 'I’m a kid' }).click();
  await page.getByLabel('Family code').fill('maple-2026');
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('PIN').fill(pin);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expectText('points to spend');
}

async function signOut() {
  await tab('Family').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expectText('I’m a parent');
}

try {
  if (SHOTS) await mkdir(outDir, { recursive: true });

  log('Sign-in screen renders');
  await page.goto(WEB_URL);
  await expectText('Fair chore rotations');
  await shot('sign-in');

  log('Wrong password shows an error');
  await page.getByLabel('Email').fill('mei@chorewheel.test');
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expectText('Those sign-in details do not match');

  log('Parent signs in and sees family progress');
  await signInParent('mei@chorewheel.test');
  await expectText('Catch up');
  await shot('parent-today');

  log('Parent reviews the approvals queue');
  await tab('Approvals').click();
  await expectText('Chores to check');
  await expectText('Reward requests');
  await shot('approvals');
  const approveButtons = live(page.getByRole('button', { name: /^Approve .* for / }));
  const before = await approveButtons.count();
  await approveButtons.first().click();
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll('[aria-label^="Approve "][role="button"]')].filter(
        (el) => !el.closest('[inert]'),
      ).length ===
      n - 1,
    before,
  );

  log('Parent sends a chore back with a note');
  await live(page.getByRole('button', { name: 'Send back' })).first().click();
  await page.getByLabel('What needs fixing?').fill('Plates are still wet — dry them first');
  await live(page.getByRole('button', { name: 'Send back' })).last().click();
  await page.waitForTimeout(800);

  log('Parent creates a weekly rotating chore');
  await tab('Chores').click();
  await expectText('Each chore rotates');
  await shot('chores');
  await page.getByRole('button', { name: 'New chore' }).click();
  await page.getByLabel('What needs doing?').fill('Fold the laundry');
  await page.getByLabel('Points').fill('12');
  await page.getByRole('tab', { name: 'Weekly' }).click();
  await page.getByRole('checkbox', { name: 'Wed' }).click();
  await page.getByRole('checkbox', { name: 'Sat' }).click();
  await page.getByRole('checkbox', { name: /^Leo/ }).click();
  await page.getByRole('checkbox', { name: /^Ethan/ }).click();
  await page.getByRole('checkbox', { name: /^Sofia/ }).click();
  await shot('chore-form');
  await page.getByRole('button', { name: 'Add chore' }).click();
  await expectText('Fold the laundry');
  await expectText('Wed & Sat');

  log('Parent sees the family code');
  await tab('Family').click();
  await page.getByTestId('invite-code').waitFor();
  await shot('family');
  await signOut();

  log('Child signs in with family code and PIN');
  await signInKid('Sofia', '2222');
  await shot('kid-today');

  log('Child marks a chore done');
  const doneButton = live(page.getByRole('button', { name: /^Mark .* as done$/ })).first();
  await doneButton.click();
  await expectText('Waiting for approval');

  log('Child asks for a reward');
  await tab('Rewards').click();
  await expectText('My requests');
  await page.getByRole('button', { name: 'Ask for Pick the Friday movie' }).click();
  await page.getByText('Waiting').nth(1).waitFor();
  await shot('kid-rewards');
  await signOut();

  log('Parent approves the new request and the balance drops');
  await signInParent('daniel@chorewheel.test');
  await tab('Approvals').click();
  const approveReward = live(
    page.getByRole('button', { name: 'Approve Pick the Friday movie for Sofia' }),
  );
  await approveReward.click();
  await approveReward.waitFor({ state: 'detached' });
  await tab('Family').click();
  await page.getByRole('button', { name: "Sofia's points history" }).click();
  await expectText('Reward: Pick the Friday movie');
  await shot('points-history');

  if (problems.length > 0) throw new Error(`Browser problems:\n${problems.join('\n')}`);
  if (warnings.size) console.info(`Console warnings:\n- ${[...warnings].join('\n- ')}`);
  console.info(`\n✔ Smoke test passed (${step} steps, no console errors)`);
} catch (err) {
  await page.screenshot({ path: 'failure.png', fullPage: true }).catch(() => {});
  console.error(`\n✘ Smoke test failed at step ${step}: ${err.message}`);
  if (problems.length) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
