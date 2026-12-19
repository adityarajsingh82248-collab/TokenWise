# Testing TokenWise

Run the following commands from the TokenWise project root after `npm install`.

| Command | Coverage |
| --- | --- |
| `npm test` | All backend suites, including HTTP regressions, pricing, quality and optimization |
| `node --test backend/tests/optimizer.test.js` | Master optimizer and ledger reconciliation |
| `npm run lint` | JavaScript source checks across workspaces |
| `npm run build` | Frontend production bundle |
| `node --test backend/tests/optimizationApi.test.js` | Public optimization endpoint, schema limits, server-owned pricing and reconciled responses |
| `npm run test:browser` | Browser journeys against the local API and built frontend. Run `npm run build` first. |

## Day 2 verification

The backend suite includes baseline cost arithmetic, pricing bands, API errors, task quality and recommendation ranking, model downgrade, cache, batch, routing, hypothetical capacity, master-ledger reconciliation and optimization HTTP integration. The optimization endpoint tests cover single and multiple workloads, stable IDs, invalid and oversized input, unknown models, pricing injection, annualization, zero spend and already-efficient workloads. They use local fixtures and the checked-in catalog.

The browser suite uses Playwright Core with installed Edge on Windows or Chrome elsewhere. Set `BROWSER_PATH` for another Chromium executable. It starts an ephemeral Express listener and serves the production bundle with a local API proxy. Its four journeys cover landing, baseline calculation, review/edit, single and multiple workload submissions, API validation failure, network failure, loading, retry, report refresh, stale report invalidation and direct navigation. The 375-pixel viewport check verifies that the workload table scrolls within the page.

Day 2 verification passed all 115 backend tests and all four browser tests, with zero failures. ESLint and the Vite production build also passed.

## Milestone 2.5 cases

[The optimizer suite](backend/tests/optimizer.test.js) supplies deterministic rates, quality classifications and explicit policy inputs. It exercises the public JavaScript service without a provider connection.

| Area | Assertions |
| --- | --- |
| Baselines and allocation | Original input and output charges, untouched fallback, full replacement alone, routing alone, mutually exclusive strategies, zero requests, zero token costs and already-efficient workloads |
| Quality and constraints | Missing evidence excludes a migration and an unqualified baseline remains available only at its original price. Invalid workload, rate and policy inputs fail explicitly. Earlier recommendation and routing suites exercise tool use and context limits. |
| Segment billing | Isolated caching, isolated batch, replacement-model caching and batch rates, independent output charges, read and write quantities, long-context pricing and TTL-specific creation rates |
| Compatibility | Verified joint tariff, unknown or prohibited overlap, missing combined writes, disjoint standard-cache and batch pools, expensive writes, expensive batch, and a beneficial joint tariff with a costly standalone batch price |
| Capacity | Capacity alone, unknown or incompatible terms, partial component eligibility, eligible fractions, workload filters and discounting only the remaining spend |
| Plan selection | Final-price comparison, eligibility differences after capacity, stable tie order, deterministic reports, immutable source data and separate unselected recommendations |
| Reconciliation | Sequential before/after charges, per-step and annual savings, weighted multi-workload percentages, maximum safe request volume and floating-point reconciliation |

### Reproducible synthetic example

The test named `sequential waterfall reproduces the $1000 to $360 example with no overlapping claims` uses 1,000 requests with 1,000 input and 500 output tokens each. Full replacement costs $600 at standard rates. Batch output costs $300. At the assumed 50% hit rate the final ledger charges 500,000 cache-read tokens for $30 and 500,000 cache-write tokens for $120. Those three charges total $450. The test explicitly marks all remaining charges compatible with the hypothetical capacity offer, reducing the balance by $90. The four incremental reductions ($400, $60, $90 and $90) sum to $640. These figures are synthetic test data.
