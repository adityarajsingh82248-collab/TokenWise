import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { app } from '../../backend/app.js'

let server, site, browser, origin
before(async () => {
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  site = await preview({ root: fileURLToPath(new URL('../', import.meta.url)), logLevel: 'error',
    preview: { host: '127.0.0.1', port: 0, proxy: { '/api': 'http://127.0.0.1:' + server.address().port } } })
  origin = 'http://127.0.0.1:' + site.httpServer.address().port
  browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome',
    executablePath: process.env.BROWSER_PATH || undefined, headless: true })
})
after(async () => {
  await browser?.close()
  await site?.close()
  if (server) await new Promise(resolve => server.close(resolve))
})

async function openPage(t, width = 1200) {
  const context = await browser.newContext({ viewport: { width, height: 840 } })
  t.after(() => context.close())
  const page = await context.newPage()
  page.setDefaultTimeout(7500)
  return page
}
async function fill(page, index, name, requests = '1000') {
  const card = page.getByRole('region', { name: 'Workload ' + index, exact: true })
  await card.getByLabel('Workload name').fill(name)
  await card.getByLabel('Current AI provider').selectOption('Anthropic')
  await card.getByLabel('Current AI model').selectOption('claude-opus-5-5')
  await card.getByLabel('Monthly requests').fill(requests)
  await card.getByLabel('Average input tokens per request', { exact: true }).fill('1000')
  await card.getByLabel('Average output tokens per request', { exact: true }).fill('500')
  await card.getByLabel('Task type').selectOption('Summarization')
}
const btn = (page, name) => page.getByRole('button', { name, exact: true })
async function checkFits(page) {
  assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth))
}

test('landing, baseline, edit/review, real single report, reload and recalculation', async t => {
  const p = await openPage(t)
  await p.goto(origin)
  await p.getByRole('main').getByRole('link', { name: 'Analyze My Costs' }).click()
  await fill(p, 1, 'Knowledge assistant')
  await btn(p,'Calculate Current Costs').click()
  await p.getByRole('heading',{name:'Current expenditure breakdown'}).waitFor()
  await btn(p,'Edit workloads').click()
  await btn(p,'Review Details').click()
  await btn(p,'Edit workload 1').click()
  await p.getByLabel('Monthly requests').fill('2000')
  await btn(p,'Review Details').click()
  await p.getByText('2,000', { exact:true }).waitFor()
  const response = p.waitForResponse(res => res.url().endsWith('/api/optimize'))
  await btn(p,'Find My Savings').click()
  const {summary} = await (await response).json()
  await p.waitForURL('**/results')
  await p.getByRole('heading',{name:'Savings report'}).waitFor()
  assert.equal(summary.currentMonthlyCost,28)
  assert.ok(await p.getByText('$28.00',{exact:true}).count())
  await p.reload()
  await p.getByRole('rowheader', {name:'Knowledge assistant'}).waitFor()
  await p.getByRole('link',{name:'Edit workloads'}).click()
  await p.getByLabel('Monthly requests').fill('3000')
  await p.goto(origin + '/results')
  await p.getByRole('heading',{name:'No current savings report'}).waitFor()
  await p.getByRole('link',{name:'Open calculator'}).click()
  await btn(p,'Review Details').click()
  await btn(p,'Find My Savings').click()
  await p.waitForURL('**/results')
  await p.getByText('$42.00',{exact:true}).first().waitFor()
})

test('mobile multi-workload submission preserves names and has no page overflow', async t => {
  const p = await openPage(t, 375)
  await p.goto(origin + '/calculator')
  await fill(p,1,'Support','100000')
  await btn(p,'Add workload').click()
  await fill(p,2,'Intake')
  await checkFits(p)
  await btn(p,'Review Details').click()
  await checkFits(p)
  await btn(p,'Find My Savings').click()
  await p.waitForURL('**/results')
  await p.getByRole('rowheader',{name:'Support'}).waitFor()
  await p.getByRole('rowheader',{name:'Intake'}).waitFor()
  await p.getByRole('heading',{name:'Enterprise cost optimization'}).waitFor()
  await checkFits(p)
})

test('validation, network failure, loading and retry allow only one pending submission', async t => {
  const p = await openPage(t)
  await p.goto(origin + '/calculator')
  await fill(p,1,'Retries')
  await btn(p,'Review Details').click()
  await p.route('**/api/optimize', route => {
    // Use the real API validation path with a rejected model.
    const rows = route.request().postDataJSON()
    rows[0].modelId = 'invalid-test-model'
    return route.continue({ postData: JSON.stringify(rows) })
  }, {times:1})
  await btn(p,'Find My Savings').click()
  await p.getByRole('alert').waitFor()
  assert.ok(await p.locator('[name=modelId][aria-invalid=true]').count())
  await btn(p,'Review Details').click()
  await p.route('**/api/optimize', route => route.abort(), {times:1})
  await btn(p,'Find My Savings').click()
  await p.getByText(/Could not reach the pricing API/).waitFor()
  let resume
  const gate = new Promise(resolve => { resume = resolve })
  let calls = 0
  await p.route('**/api/optimize', async route => { calls++; await gate; await route.continue() })
  await btn(p,'Retry Find My Savings').click()
  try {
    await p.getByRole('status').filter({ hasText: 'Comparing eligible pricing strategies' }).waitFor()
    assert.equal(await btn(p,'Finding savings…').isDisabled(), true)
  } finally { resume() }
  await p.waitForURL('**/results')
  assert.equal(calls,1)
})

test('direct navigation or a malformed tab report displays an actionable empty state', async t => {
  const p = await openPage(t)
  await p.goto(origin + '/results')
  await p.getByRole('heading',{name:'No current savings report'}).waitFor()
  await p.evaluate(() => sessionStorage.setItem('tokenwise.report.v1','{'))
  await p.reload()
  await p.getByRole('link',{name:'Open calculator'}).waitFor()
})
