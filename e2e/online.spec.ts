import { test, type Page } from '@playwright/test';
import { expect, fade, newPlayer, open, picture, VETERAN } from './helpers';

test('a whole match between two devices, with a dropped connection', async ({ browser }) => {
  const [host, guest] = [await newPlayer(browser), await newPlayer(browser)];
  const errors = [await open(host, { save: VETERAN }), await open(guest, { save: VETERAN })];
  await host.getByRole('button', { name: 'Continue' }).click();
  await host.getByRole('button', { name: 'Menu' }).click();
  await host.getByRole('button', { name: 'Open a room' }).click();
  const code = (await host.locator('.code').textContent())!;
  expect(code).toMatch(/^[A-Z]{5}$/);
  await expect(host.getByText('Your friend types this code')).toBeVisible();
  await picture(host, 'online-room');

  await guest.getByRole('button', { name: 'Continue' }).click();
  await guest.getByRole('button', { name: 'Menu' }).click();
  await guest.getByLabel('Or enter a room code').fill(code.toLowerCase());
  await guest.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(host.locator('.score')).toBeVisible();
  await expect(guest.locator('.score')).toBeVisible();
  await fade(host);

  const state = (p: Page) => p.evaluate(() => JSON.stringify(window.saltwick.match.state));
  const done = (p: Page) => p.getByRole('button', { name: 'Rematch' }).isVisible();
  for (let i = 0; i < 400 && !((await done(host)) && (await done(guest))); i++) {
    for (const p of [host, guest]) await p.evaluate(() => { window.playOn(90); });
    if (i === 12) await guest.evaluate(() => window.saltwick.online.socket.close());
    if (i === 14) await picture(guest, 'online-play');
    await host.waitForTimeout(25);
  }
  expect(await state(host)).toBe(await state(guest)); // both devices agree on every ball
  await picture(host, 'online-result');
  await host.getByRole('button', { name: 'Rematch' }).click();
  await guest.getByRole('button', { name: 'Rematch' }).click();
  await fade(host);
  await expect(host.locator('.score')).toBeVisible();
  await expect(guest.locator('.score')).toBeVisible();
  expect(errors.flat()).toEqual([]);
});

test('unknown rooms are explained', async ({ page }) => {
  await open(page, { save: VETERAN, hash: '#join-ZZZZZ' });
  await page.getByRole('button', { name: 'Join your friend’s match' }).click();
  await expect(page.getByText('There is no room with that code.')).toBeVisible();
});

test('cloud save moves progress to another device', async ({ browser }) => {
  const [one, two] = [await newPlayer(browser), await newPlayer(browser)];
  await open(one, { save: { ...VETERAN, coins: 321 } });
  await one.getByRole('button', { name: 'Continue' }).click();
  await one.getByRole('button', { name: 'Menu' }).click();
  await one.getByRole('button', { name: 'Settings' }).click();
  await one.getByRole('button', { name: 'Turn on', exact: true }).click();
  const code = (await one.locator('.code').textContent())!;
  await open(two);
  await two.getByRole('button', { name: 'Play', exact: true }).click();
  await two.getByRole('button', { name: 'Menu' }).click();
  await two.getByRole('button', { name: 'Settings' }).click();
  await two.getByLabel('Already have a code?').fill(code);
  await two.getByRole('button', { name: 'Use it' }).click();
  await expect(two.locator('.chip').first()).toHaveText('321');
});

test('daily leaderboard accepts a win', async ({ page }) => {
  await open(page, { save: VETERAN });
  for (let i = 0; i < 40; i++) {
    await page.evaluate(() => { const s = window.saltwick; s.match.prepare('daily'); s.setMode(s.match); });
    if (await page.evaluate(() => { window.playOn(30_000); return window.saltwick.match.state.status === 'won'; })) break;
    await page.evaluate(() => { const s = window.saltwick; s.returnToTown = () => {}; });
    await page.getByRole('button', { name: 'Back to town' }).click();
  }
  await page.getByRole('button', { name: /Post my score as/ }).click();
  await expect(page.getByRole('dialog')).toContainText('You’re number');
});
