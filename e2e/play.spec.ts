import { test } from '@playwright/test';
import { expect, matchOpen, open, picture, VETERAN } from './helpers';

test('daily challenge, from the title to a result', async ({ page }, { project }) => {
  const errors = await open(page);
  await page.evaluate(() => window.go(3));
  await picture(page, `${project.name}-title`);
  await page.getByRole('button', { name: 'Daily challenge' }).click();
  await matchOpen(page);
  expect(await page.evaluate(() => window.playOn(30_000))).toBe('waiting');
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(errors).toEqual([]);
});

test('cup match: set a field, bowl, see a replay, swap over and bat', async ({ page }, { project }) => {
  const errors = await open(page, { save: VETERAN });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.evaluate(() => window.saltwick.playMatch(0));
  await matchOpen(page);
  await page.evaluate(() => window.go(160));
  await page.getByRole('button', { name: 'Field' }).click();
  const use = page.getByRole('button', { name: 'Use this field' });
  // Pushing close fielders out past the circle has to be refused in the end.
  await page.getByRole('button', { name: 'Close in' }).click();
  for (let i = 1; i <= 6; i++) for (let k = 0; k < 14; k++) await page.getByRole('button', { name: `Fielder ${i}`, exact: true }).press(i % 2 ? 'ArrowLeft' : 'ArrowRight');
  await expect(use).toBeDisabled();
  await picture(page, `${project.name}-field`);
  await page.getByRole('button', { name: 'Close in' }).click();
  await use.click();
  expect(await page.evaluate(() => window.saltwick.match.stage.field.filter((s: { x: number; z: number }) => Math.hypot(s.x, s.z) > 30).length)).toBe(2);
  await page.getByRole('button', { name: 'Yorker' }).click();
  await page.evaluate(() => window.go(10));
  await picture(page, `${project.name}-bowl`);

  // Bowl until somebody is bowled or caught, or a six goes in, then look at the replay.
  const replayed = await page.evaluate(() => {
    const m = window.saltwick.match;
    for (let i = 0; i < 40; i++) {
      window.go(4000, () => { if (m.phase.name === 'ready' && m.clock > 0) m.pressBowl(); return m.phase.name === 'replay' || m.phase.name === 'waiting'; });
      if (m.phase.name === 'replay') { window.go(55); return m.phase.name === 'replay'; }
      m.exit(); m.prepare(0); m.enter();
      document.querySelector<HTMLButtonElement>('[role=dialog] button')?.click();
    }
    return false;
  });
  expect(replayed).toBe(true);
  await expect(page.getByText('Replay', { exact: true })).toBeVisible();
  await picture(page, `${project.name}-replay`);
  await page.evaluate(() => window.playOn(60_000));
  await page.getByRole('button', { name: 'Go and bat' }).click();
  await matchOpen(page);
  await page.evaluate(() => window.playOn(60_000));
  await expect(page.getByRole('button', { name: 'Back to town' })).toBeVisible();
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('saltwick-sixes')!).stats);
  expect(stats.matches).toBe(1);
  expect(stats.balls).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('two players on one phone', async ({ page }) => {
  const errors = await open(page, { save: VETERAN });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByLabel('Bats first').fill('Asha');
  await page.getByLabel('Bats second').fill('Ben');
  await page.getByRole('button', { name: '1 over' }).click();
  await page.getByRole('button', { name: 'Start the match' }).click();
  await matchOpen(page);
  const plans = () => page.evaluate(() => { const m = window.saltwick.match; window.go(900, () => m.phase.name === 'flight'); return JSON.stringify(m.phase.plan); });
  const first = await plans();
  await page.evaluate(() => window.playOn(30_000));
  await expect(page.getByRole('dialog')).toContainText('Pass the phone to Ben');
  await page.getByRole('button', { name: 'Ben is ready' }).click();
  await matchOpen(page);
  expect(await plans()).toBe(first); // both players face the same first ball
  await page.evaluate(() => window.playOn(30_000));
  await expect(page.getByRole('dialog')).toContainText(/Asha made \d+, Ben made \d+/);
  expect(errors).toEqual([]);
});

test('every errand can be finished, and trophies arrive', async ({ page }) => {
  page.on('console', (m) => { if (m.text().endsWith('seconds')) console.log(m.text()); });
  const errors = await open(page, { save: VETERAN });
  await page.getByRole('button', { name: 'Continue' }).click();
  for (const id of ['bread', 'dash', 'gull', 'post', 'shells', 'dog']) {
    // Run there from the person who asked, stepping sideways round buildings, so the time limits are tested too.
    const finished = await page.evaluate((errand) => {
      const e = window.saltwick.explore;
      const giver = { bread: 'mabel', dash: 'gus', gull: 'tam', post: 'reggie', shells: 'poppy', dog: 'dot' }[errand];
      const from = e.folk.find((f: any) => f.data.id === giver).person.position;
      const p = e.me.position;
      p.x = from.x; p.z = from.z + 1;
      e.errands.start(errand);
      let detour = 0;
      let side = 1;
      let frames = 0;
      for (; frames < 60 * 180 && e.errands.busy; frames++) {
        const { spot } = e.errands.goal(p);
        const d = Math.hypot(spot.x - p.x, spot.z - p.z) || 1;
        const step = Math.min(d, 8.6 / 60);
        let [dx, dz] = [(spot.x - p.x) / d, (spot.z - p.z) / d];
        if (detour > 0) { detour--; [dx, dz] = [dx * 0.2 - dz * side, dz * 0.2 + dx * side]; }
        const [x, z] = [p.x, p.z];
        p.x += dx * step; p.z += dz * step;
        window.go(1);
        if (!detour && Math.hypot(p.x - x, p.z - z) < step * 0.4) { detour = 55; if (frames % 3 === 0) side = -side; }
      }
      console.info(`${errand}: ${Math.round(frames / 60)} seconds`);
      return JSON.parse(localStorage.getItem('saltwick-sixes')!).errands.includes(errand);
    }, id);
    expect(finished, id).toBe(true);
    await page.getByRole('dialog').getByRole('button').first().click();
  }
  await page.waitForTimeout(3200);
  await page.evaluate(() => window.go(200));
  await expect(page.getByText('Good neighbour')).toBeVisible();
  expect(errors).toEqual([]);
});

test('works offline after the first visit', async ({ page, context }) => {
  await open(page, { save: VETERAN });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
});
