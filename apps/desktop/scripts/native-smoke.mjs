/**
 * Native smoke test (Linux): drives the real LedgerLab binary (Tauri + WebKitGTK
 * + rusqlite) over WebDriver. It opens a prepared company file through the
 * recent-files list (native file dialogs cannot be automated), checks the
 * adjusted trial balance, posts an entry, and checks the cash ledger.
 *
 * Setup (Ubuntu): apt-get install xvfb webkit2gtk-driver; cargo install tauri-driver --locked
 * Run:
 *   pnpm tauri build --bundles deb
 *   LEDGERLAB_FIXTURE_PATH=/tmp/cedar.llco pnpm --filter @ledgerlab/db exec vitest run test/nativeFixture.test.ts
 *   Xvfb :99 & export DISPLAY=:99; tauri-driver &
 *   node scripts/native-smoke.mjs src-tauri/target/release/ledgerlab /tmp/cedar.llco /tmp
 * Afterwards, inspect the file (it should contain entry #20 and a valid audit chain).
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const [app, file, outDir] = process.argv.slice(2).map((a) => resolve(a));
const W = 'http://127.0.0.1:4444';
const call = async (method, path, body) => {
  const r = await fetch(W + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (j.value && j.value.error) throw new Error(`${path}: ${j.value.error} ${j.value.message}`);
  return j.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 50; i++) { try { await fetch(W + '/status'); break; } catch { await sleep(200); } }
const s = (await call('POST', '/session', { capabilities: { alwaysMatch: { 'tauri:options': { application: app } } } })).sessionId;
const S = `/session/${s}`;
const EL = 'element-6066-11e4-a52f-4a5b-a7d8-37e4dfc4a0b2'; // W3C element key
const find = async (xpath, tries = 40) => {
  for (let i = 0; i < tries; i++) {
    try { const v = await call('POST', `${S}/element`, { using: 'xpath', value: xpath }); return v[EL] ?? Object.values(v)[0]; } catch { await sleep(250); }
  }
  throw new Error('not found: ' + xpath);
};
const click = async (x) => call('POST', `${S}/element/${await find(x)}/click`, {});
const type = async (x, text) => call('POST', `${S}/element/${await find(x)}/value`, { text });
const text = async (x) => call('GET', `${S}/element/${await find(x)}/text`);
const js = (script, args = []) => call('POST', `${S}/execute/sync`, { script, args });
const shot = async (name) => writeFileSync(`${outDir}/${name}.png`, Buffer.from(await call('GET', `${S}/screenshot`), 'base64'));
const ENTER = '', CTRL = '';
const log = (...a) => console.log('•', ...a);
try {
  await find("//button[contains(., 'Create a company')]");
  log('isDesktop =', await js("return '__TAURI_INTERNALS__' in window"));
  await shot('n1-start');
  await js("localStorage.setItem('ledgerlab.recent', JSON.stringify([{ path: arguments[0], name: 'Cedar Lane Pet Grooming', openedAt: '2026-11-27' }])); location.reload();", [file]);
  await click(`//button[@title=${JSON.stringify(file)}]`);
  log('opened:', await text("//span[@class='company-name']"));
  const banner = await js("return document.querySelector('.banner') ? 'browser banner shown' : 'no browser banner (persistent file)'");
  log(banner);
  await shot('n2-overview');
  await click("//nav//button[contains(., 'Reports')]");
  const tb = await text("//*[@data-testid='tb-debit']");
  log('adjusted TB total (rusqlite):', tb);
  if (tb !== '$39,940.00') throw new Error('unexpected trial balance ' + tb);
  await click("//nav//button[contains(., 'Journal')]");
  await find("//label[span='Date']/input");
  await js("const i=[...document.querySelectorAll('label')].find(l=>l.querySelector('span')?.textContent==='Date').querySelector('input'); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i,'2026-02-02'); i.dispatchEvent(new Event('input',{bubbles:true}));");
  await type("//label[span='Explanation']/input", 'Paid February rent (native test)');
  await type("//input[@aria-label='Line 1 account']", '6020' + ENTER);
  await type("//input[@aria-label='Line 1 debit']", '1500');
  await type("//input[@aria-label='Line 2 account']", '1010' + ENTER);
  await type("//input[@aria-label='Line 2 credit']", '1500');
  await sleep(300);
  await shot('n3-before-post');
  await click("//button[contains(., 'Post entry')]");
  log('result:', await text("//li[contains(., 'was posted')]"));
  log('explanation after post:', JSON.stringify(await js("return [...document.querySelectorAll('label')].find(l=>l.querySelector('span')?.textContent==='Explanation').querySelector('input').value")));
  await shot('n3-posted');
  await click("//nav//button[contains(., 'Ledger')]");
  const cash = await text("//*[@data-testid='ledger-balance']");
  log('cash balance after posting:', cash);
  if (cash !== '15,800.00') throw new Error('unexpected cash balance ' + cash);
  await click("//button[contains(., 'Close company')]");
  await find("//button[contains(., 'Create a company')]");
  log('company closed');
  // Learn uses the second database connection (app.db in the app-data folder).
  await click("//button[contains(., 'Learn and practise')]");
  await click("//button[contains(@aria-label, 'Module 3:')]");
  await click("//button[contains(., 'Debit or credit?')]");
  const items = await js("return [...document.querySelectorAll('[role=group]')].map(g => g.getAttribute('aria-label'))");
  for (const label of items) {
    const side = /^(Increase|Decrease) (.*)$/.exec(label);
    const debitNormal = ['Cash', 'Rent Expense', 'Dividends', 'Accounts Receivable', 'Prepaid Insurance'].includes(side[2]);
    const answer = (side[1] === 'Increase') === debitNormal ? 'Debit' : 'Credit';
    await click(`//div[@role='group'][@aria-label=${JSON.stringify(label)}]//button[.=${JSON.stringify(answer)}]`);
  }
  await click("//button[contains(., 'Check answers')]");
  const result = await text("//*[@data-testid='result']");
  log('learn exercise result (app.db):', result.replace(/\s+/g, ' '));
  if (!result.includes('All correct')) throw new Error('learn exercise not graded as correct');
  if (await js("return document.body.innerText.includes('could not be loaded')")) throw new Error('app database failed to load');
} catch (e) {
  process.exitCode = 1;
  console.log('FAILED:', e.message);
  await shot('n-fail').catch(() => {});
  console.log('page text:', (await js('return document.body.innerText').catch(() => '')).slice(0, 1500));
} finally {
  await call('DELETE', S).catch(() => {});
}
