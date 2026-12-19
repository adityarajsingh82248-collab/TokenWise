import test from 'node:test'
import assert from 'node:assert/strict'
import { committedCapacity } from '../services/optimization/committedCapacity.js'

const remaining = { totalMonthlyCost: 500, eligibleMonthlyCost: 500, compatibility: 'compatible' }
const estimate = overrides => committedCapacity({ ...remaining, ...overrides })

test('assignment default applies to an explicitly supplied remaining balance', () => {
  const r = estimate({})
  assert.deepEqual([r.discountRate, r.monthlySavings, r.annualSavings, r.optimizedMonthlyCost], [0.2, 100, 1200, 400])
  assert.equal(r.eligible, true)
  assert.match(r.assumptions[0], /hypothetical Meterline/i)
})

test('partial eligibility preserves ineligible spend at configurable rates including 0 and 100%', () => {
  for (const rate of [0, 0.1, 0.25, 1]) {
    const r = estimate({ eligibleMonthlyCost: 200, discountRate: rate })
    assert.equal(r.ineligibleMonthlyCost, 300)
    assert.equal(r.monthlySavings, 200 * rate)
    assert.equal(r.optimizedMonthlyCost, 500 - 200 * rate)
  }
})

test('unconfirmed, omitted or incompatible terms never contribute savings', () => {
  for (const compatibility of [undefined, 'unknown', 'incompatible']) {
    const r = estimate({ compatibility })
    assert.equal(r.eligible, false)
    assert.equal(r.discountableCost, 0)
    assert.equal(r.monthlySavings, 0)
    assert.equal(r.optimizedMonthlyCost, 500)
    assert.ok(r.warnings.length)
  }
})

test('zero eligible or total expenditure gives zero savings', () => {
  for (const totalMonthlyCost of [0, 50]) {
    const r = estimate({ totalMonthlyCost, eligibleMonthlyCost: 0 })
    assert.equal(r.optimizedMonthlyCost, totalMonthlyCost)
    assert.equal(r.annualSavings, 0)
  }
})

test('requires explicit compatible amounts and finite bounded rates', () => {
  for (const overrides of [{ eligibleMonthlyCost: undefined }, { totalMonthlyCost: undefined }, { totalMonthlyCost: -1 },
    { eligibleMonthlyCost: 501 }, { eligibleMonthlyCost: -1 }, { totalMonthlyCost: Infinity },
    { discountRate: -0.01 }, { discountRate: 1.01 }, { discountRate: NaN }, { compatibility: 'always' }]) {
    assert.throws(() => estimate(overrides))
  }
})

test('sub-cent values are preserved and annual overflow fails explicitly', () => {
  const r = estimate({ eligibleMonthlyCost: 0.001, discountRate: 0.25 })
  assert.equal(r.monthlySavings, 0.00025)
  assert.equal(r.annualSavings, 0.003)
  assert.throws(() => estimate({ totalMonthlyCost: Number.MAX_VALUE, eligibleMonthlyCost: Number.MAX_VALUE }), RangeError)
})
