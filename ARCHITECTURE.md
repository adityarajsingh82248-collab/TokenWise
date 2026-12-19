# Architecture

```mermaid
flowchart LR
    Visitor[Browser] --> UI[React routes and workload form]
    UI <--> Draft[Browser localStorage]
    UI -->|GET /api/models| API[Express routes]
    UI -->|POST /api/calculate| API
    UI -->|Review then POST /api/optimize| API
    API --> Schema[Zod workload validation]
    Schema --> Engine[Pure cost engine]
    Schema --> Optimizer[Master optimization engine]
    Checked --> Optimizer
    Quality[Server quality tiers] --> Optimizer
    Optimizer -->|Public report fields| Results[Results route]
    Results <--> Session[Tab session storage tied to draft revision]
    Catalog[models.json] --> Checked[Zod catalog validation at startup]
    Checked --> API
    Checked --> Engine
    Engine -->|USD totals and breakdown| UI
    API --> Errors[Structured error middleware]
    Errors --> UI
```

## Boundaries

React components share navigation, field rendering and result views across screen sizes. Hooks handle catalog loading and local draft persistence. The API client owns HTTP requests. Vite compiles JavaScript and bundles local font assets. Browser routing provides direct links to the landing page and calculator.

Express keeps pricing authority and numerical logic on the server. The frontend can display catalog metadata, while the server independently resolves every submitted provider and model pair. Independent workspaces allow the static site and API to be built, tested and hosted separately.

JavaScript modules provide one language across the stack and a short edit-and-run cycle for the assignment. React supports repeated workload cards with stable identities and local state. Express supplies routing, JSON parsing and composable middleware for a small REST service.

## Request lifecycle

1. The form reads a versioned local draft and fetches the server catalog. Catalog options also supply task types, quality requirements and the maximum workload count.
2. Form values remain strings during editing so partial input and empty fields survive a refresh. On submission, the UI checks required fields, numeric bounds and model selection, then sends numeric JSON values and removes browser-only keys.
3. Zod validates a nonempty array with a strict object schema. Extra properties, including client prices, produce a validation error. The server checks the provider/model relationship, rate availability and applicable pricing band.
4. For each workload, the pure engine multiplies monthly requests by average input tokens and the input price per million, then divides by one million. It repeats that operation for output tokens. Adding the two charges yields monthly expenditure. Multiplying by twelve yields annual expenditure.
5. The API returns unrounded USD values. The UI formats amounts at display time and keeps sub-cent values visible. Editing workloads returns to the draft. The results view does not send model-provider requests or write workloads to a database.

## Backend recommendation service

Milestone 2.2 adds a JavaScript entry point, `modelDowngrade(workloads)`, in `backend/services/optimization/modelDowngrade.js`. It returns one result for each validated workload in input order. The existing HTTP calculator continues to return current expenditure.

At module load, Zod checks the local pricing and quality snapshots. Quality profiles cover the same stable IDs as the pricing catalog and use the workload schema’s task names. Each assessed cell links measured evidence to a separate task-specific tier judgment. Null cells record gaps in evidence.

The downgrade service obtains the baseline from `calculateCosts`. The recommendation engine filters alternatives using task quality, confidence, tool-use capability, token limits and active-band price availability. The same cost engine prices each remaining candidate. Stable ranking supplies up to three alternatives, and the downgrade service computes savings or retains the original model. Catalog inputs can be supplied explicitly for offline fixture tests. The [task matrix and methodology](MODEL_TIERS.md) explain eligibility and the limitations of the estimates.

## Pricing a workload segment

Milestone 2.3 adds two independent backend functions in `backend/services/optimization/`. Both accept `(workload, options = {}, catalog)`. The optional third argument is a trusted server-side catalog for offline tests. Each function can be called directly from JavaScript.

```js
const segment = { modelId: replacement.id, segmentRequests: 1000 }
const cacheEstimate = promptCaching(workload, { ...segment, cacheHitPercent: 65 })
const batchEstimate = batchPricing(workload, segment)
```

Omitting the segment options selects the workload’s model and full monthly volume. The shared helper validates the workload, resolves the chosen model, and obtains the standard baseline from `calculateCosts`. The full average input length selects the context band before requests or tokens are split. Overlarge segments, invalid percentages, missing standard pricing and published context-limit violations fail explicitly. Missing optimization rates preserve the baseline and produce a warning.

### Prompt caching

1. Multiply average input length by the repeated-prefix fraction. Exclude any mandatory recomputed suffix, round the reusable portion down to a whole cache block, and check the model’s minimum. This conservative screen requires the reusable prefix itself to reach the floor.
2. Estimate read volume using `cacheHitPercent` (0–100, default 50). This is a scenario input for the fraction of requests hitting within retention. Reserve at least one initial miss per nonempty segment. Every other miss represents a cold, changed, evicted or expired prefix and incurs a new write. Fractional hit counts represent expected volumes. The repeated-prefix percentage measures length and does not predict hit frequency.
3. Price disjoint monthly input buckets: ordinary tokens at standard input rates, hits at cache-read rates, and missed prefixes at their full creation rate. For a TTL-priced cache, use the shortest published retention unless `ttlMinutes` selects another published policy. For implicit caching, a known write surcharge is added to standard input pricing. Each result carries provider retention conditions. Output tokens keep their full baseline charge.
4. `optimizedInputCost = standardInputCost + read + write + storage`. The `cacheRelatedCharges` fields contain full charges in USD. In particular, missed prefix tokens already contribute their input cost through the write bucket. An uneconomic plan exposes its candidate input cost and returns standard accounting with zero savings.

The default prefix mode models either retention paid through the write tariff or implicit caching with a documented surcharge. Gemini 4 excludes its recomputed trailing window. Set `pricingDate` to check the snapshot against a known write-price change. By default the function prices the catalog snapshot. Annual savings extrapolate twelve identical months at that snapshot’s prices.

For a separately stored cache object use `cacheMode: 'stored-object'`. Flash-Lite has a published hourly storage price. Given `storedTokenHours` (the monthly sum of object token counts times billed hours, including renewals), the service reports `conditionalStorageCost` separately. Object creation billing is unverified in the snapshot, so a net stored-object estimate is unavailable. Ordinary workload inputs do not identify object counts, lifetime or renewal frequency.

### Batch pricing

Allocate `floor(segmentRequests × batchCompatiblePercent / 100)` whole requests to batch inference. The remainder uses standard rates. Each group retains its own request count, input tokens, output tokens, input cost, output cost and total. Only batch requests use the selected band’s published batch input and output prices. If the estimate costs at least as much as the baseline, all requests retain standard pricing. Annual savings equal twelve times the positive monthly difference. Machine-precision ties yield zero savings. Financial values remain unrounded.

The compatible percentage assumes the selected requests can use the provider’s asynchronous endpoint and tolerate its completion window. The service returns those conditions and a latency warning. Set `endpointEligible: false` to exclude an incompatible segment. If the caller specifies an exact `endpoint` or `completionWindowHours`, it must match a machine-readable rule in the catalog. A provider’s target turnaround time alone cannot establish a configurable completion window.

### Segment accounting

Each estimate returns USD totals, a model ID, assumptions, warnings and a status. `conditional` describes a positive estimate under the stated conditions, `ineligible` an empty or too-short allocation, `unavailable` a missing or incompatible rule and `no-savings` an uneconomic scenario. The amounts and counts on fallback describe the standard plan.

The optimizer passes each allocated model and its request volume to the segment services. Percentages and average token counts must describe **that segment**. For an already isolated all-batch-compatible segment, pass 100 as its compatible percentage. Both standalone estimates start from standard pricing. Overlapping cache and batch use requires an explicit `combinesWithCaching: true` in the active band and verified rates for each overlapping read and write.

## Routing scenarios and committed capacity

`intelligentRouting(workloads, options)` evaluates one allocation scenario for each workload and returns results in input order. The default assumes 25% of requests can go to a cheaper model. This deliberately keeps most requests on the baseline while the complexity distribution is unknown. Callers can compare other shares by passing `{ routedPercent: 50 }` or `{ routedPercent: 75 }`. An optional `retainedPercent` must complete the distribution to 100%. Each call evaluates only its selected share.

The service prices the baseline with the same model and segment overrides as caching and batching. Both models must meet the workload’s task-specific evidence, quality, capability and context requirements. The recommendation engine ranks cheaper eligible models at standard rates with a stable model-ID tie break. The router allocates whole requests to the lowest-cost candidate, rounding down and assigning the remainder to the baseline. A segment records its actual share of traffic, request count, average input and output lengths, separate standard charges, and the applied context-band rates. An unpriceable baseline raises the existing pricing error. Insufficient task evidence or an uneconomic allocation retains the baseline at zero savings.

For example, `intelligentRouting([workload], { modelId: replacement.id, segmentRequests: 1000, routedPercent: 25 })` starts from the replacement’s price for those 1,000 requests. When workloads have different replacement baselines or scenario assumptions, evaluate them separately. The master optimizer compares routing and full replacement as alternative allocations of the same traffic. The assumed split requires evaluation on representative requests, a complexity classifier and continued quality monitoring. Token lengths, retries and router overhead can differ in production.

`committedCapacity({ totalMonthlyCost, eligibleMonthlyCost, discountRate, compatibility })` takes a remaining monthly balance in USD and the explicitly identified eligible portion. The assignment defines a hypothetical Meterline rate of 0.20. Rates from zero through one are valid. Eligibility above the remaining balance is an error. The caller must establish which cost components qualify and whether they are compatible with the scenario before grouping them into the eligible amount. Only `compatible` applies the discount. Both `unknown` (the default) and `incompatible` preserve the balance with a warning.

For a $500 remaining balance with $300 of compatible eligible charges, the default scenario saves $60 per month, leaving $440, including all $200 of ineligible charges. Annual savings of $720 assume twelve identical months. This offer is fictional and carries no independently verified commercial terms.

## Master optimization report

The pure backend entry point is `optimizeWorkloads(workloads, options = {}, catalog?, quality?)` in `backend/services/optimization/optimizer.js`. Its optional data arguments are trusted, server-owned snapshots for offline simulation. The report assigns IDs in input order and omits workload names. The existing HTTP calculator still returns current expenditure.

```mermaid
flowchart TD
  W[Validated workloads] --> O[Original cost and untouched ledger]
  O --> A[Retain original model]
  O --> B[Cheapest eligible full replacement]
  O --> C[Conservative routing allocation]
  A --> S[Partition requests by allocated model]
  B --> S
  C --> S
  S --> Q[Quote standard, cached, batch and disjoint segments]
  Q --> J[Check active-band joint read and write tariffs]
  J --> L[Disjoint token charges per segment]
  L --> H[Apply hypothetical capacity to eligible remaining charges]
  H --> P[Compare final costs and select one allocation]
  O --> P
  P --> R[Reconcile selected deltas and aggregate workloads]
```

**Strategy comparison.** Model downgrade and routing supply competing allocations of the same traffic. The default routing share is 25%. Both use task evidence, context and capability checks. An existing deployment without qualifying evidence remains available at its original cost. Set `allowFullReplacement: false` to simulate a deployment that requires incremental migration. Every eligible allocation is priced to completion before comparison. Ties within machine precision favor retain, full replacement, then a two-model router. Within an allocation, standard billing wins a price tie. The separate `unoptimizedLedger` preserves the original deployment even when the retain strategy benefits from discounts.

**Segment pricing.** The cache-hit assumption defaults to 50%. Each independent cache pool reserves at least one cold miss. The batch-compatible and repeated-prefix fractions apply within each model segment. Routing can therefore lose a fractional batch request when whole counts are allocated. The optimizer compares whole-segment caching, batch pricing, and caching on the non-batch remainder. For compatible models it also tests cache use on batch requests, independently of caching on the remainder. The existing cache service receives the active band's batch input, output, cache-read and TTL-specific write tariff, or its documented write surcharge. Missing or incompatible joint pricing disables overlap. Cache hits in a batch job are conditional on reuse within retention. Actual provider scheduling, workload complexity and token lengths need measurement.

**Ledger and incremental savings.** A row identifies a workload, model and standard or batch request pool. Input tokens occupy exactly one of four buckets: standard input, batch input, cache read or cache write. Output tokens are charged once on their request channel. USD charges, unit rates, storage and hypothetical discounts have separate fields. Baseline and final rows reconcile token volumes and spend. A batch charge that is expensive alone can enter comparison only as a verified, net-saving combined tariff and receives one joint savings entry. Monthly savings follow the sequence allocation, batch, cache, capacity. Each applied delta uses the previous cost as its denominator. The standalone module savings estimates are never summed across overlapping plans.

**Capacity policy.** The default eligible pool is empty with unknown compatibility. A caller may specify components, a fraction from zero to one, optional model and workload ID filters, and a compatibility decision. Only explicit compatible remaining spend receives the assignment's hypothetical discount. For example, the following prices half of remaining ordinary input under the hypothetical 20% offer:

```js
const report = optimizeWorkloads(workloads, {
  cache: { cacheHitPercent: 50 },
  capacity: { components: ['standardInput'], eligibleFraction: 0.5, compatibility: 'compatible' },
})
```

**Report accounting.** The optimizer separately reports the provider-priced subtotal and final cost after Meterline. Model-only recommendations from Milestone 2.2 and alternative strategy results remain available for inspection. Only the selected waterfall contributes to savings. The top three actions rank monthly impact across workloads and flag mutually exclusive migration alternatives. Their inclusion flags identify which actions belong to the selected plan. Overall percentage reduction divides total savings by total original expenditure. Annual estimates use twelve identical months. Request counts reconcile exactly for each workload. Monetary comparisons use relative floating-point tolerance with no currency rounding.

**Search limits.** The comparison covers the cheapest qualifying full replacement, the configured routing share, and the entire eligible batch fraction or no batching on each allocation. It assumes uniform token averages within each segment and independent per-row capacity eligibility. Cross-workload caches, explicit stored objects with unknown creation fees, negotiated minimum commitments and routing overhead have no positive savings estimate in this model. Catalog version metadata identifies the latest verification date present in the snapshot.

## HTTP contract

| Method and path | Request | Response |
| --- | --- | --- |
| GET `/api/health` | None | Status and service name |
| GET `/api/models` | None | Providers, model metadata, currency, rate unit, task and quality options, workload limit |
| POST `/api/calculate` | JSON array of workload objects | Currency, workload count, input/output costs, monthly/annual totals and ordered workload breakdowns |
| POST `/api/optimize` | JSON array of workload objects with optional unique `id` | Reconciled summary, per-workload results, applied steps, recommendations, alternatives, assumptions, warnings and version metadata |

Example request body for `POST /api/calculate`

```json
[
  {
    "name": "Support assistant",
    "provider": "Anthropic",
    "modelId": "claude-sonnet-4-6",
    "monthlyRequests": 1000,
    "averageInputTokens": 1000,
    "averageOutputTokens": 100,
    "taskType": "Chat",
    "qualityRequirement": "Good enough is fine",
    "repeatedPrefixPercent": 10,
    "batchCompatiblePercent": 0
  }
]
```

A successful calculation returns HTTP 200. Errors use `{ "error": { "code": "...", "message": "...", "issues": [...] } }`. Validation issues carry a zero-based workload index and field path where applicable. Other errors omit the issues list. Invalid JSON returns 400, unknown routes 404, oversized payloads 413, unsupported request media types 415, and invalid workloads or unavailable rates 422. The centralized handler returns a generic message for unexpected failures.

## Reliability with JavaScript

### Optimization request boundary

The review step converts numeric form strings once and adds each row's stable draft ID. The strict optimization schema extends the existing workload schema. An optional ID accepts 1–64 ASCII letters, digits, underscores and hyphens and must be unique in a request. Missing IDs use the engine’s ordered `workload-N` identifiers. The controller returns the client ID alongside that engine identifier, so labels and recommendations remain connected even when workload names repeat.

Defaults of 25 workloads, one trillion monthly requests and ten million average input or output tokens bound per-request computation and reject accidental unit errors. The 256 KiB JSON parser limit applies before validation. The form reads optimization limits from the catalog endpoint. All three configurable limits must be positive safe integers. The workload-count setting cannot exceed the engine limit of 100. Exact model context constraints apply after schema validation. Standard-cost requests retain their existing limits.

The controller passes only validated usage fields into the master engine. Its server catalogs, quality data and scenario defaults determine financial results. Unknown rates or model/provider mismatches produce field-level validation errors. The public report omits internal ledgers and duplicate candidate accounting. It retains alternative allocations, prices, strategy status and explanations. Serialization checks all numbers for finiteness before sending a response with `Cache-Control: no-store`. The frontend formats USD and percentages and scales comparison bars from returned costs.

### Review, report state and errors

The calculator and results routes share a React workspace. A versioned local-storage draft holds the rows and a revision ID. Older row-array drafts are restored and migrated. Each edit changes the revision and invalidates the prior estimate. Local-storage changes from another tab also update the active workspace. Workload names come from the matching draft.

The browser keeps a validated projection of the display fields in memory and saves it with the matching revision in tab-scoped session storage. It omits request bodies, names, complete alternative lists and internal ledger rows. Refresh restores a matching projection. Missing, stale or malformed data displays a link back to the calculator. If storage is blocked, navigation still works in memory and refresh may require another calculation.

One in-flight request guard disables duplicate submissions. Leaving the page or changing the draft cancels the request. Optimization requests time out after 30 seconds. Field-level errors return the user to the form; a network or service error leaves the review available for retry. Result totals include only applied savings. Recommendations identify alternatives and mutually exclusive migration options.

Zod enforces runtime types and constraints at the API boundary, including finite numeric values, nonnegative usage, percentage bounds and enumerated options. JSDoc records the engine’s expected inputs, price units and precision contract. Tests exercise deterministic fixture prices, fractional costs, totals, missing rates, invalid pricing bands and the HTTP validation path. These checks complement ESLint and the production build.

The server validates the snapshot at startup. The form and engine share a pure selector for exclusive input thresholds and a check for exact published token limits. The server resolves rates independently from its validated copy and returns both applied rates for each workload. Missing standard pricing blocks calculation. Annualization assumes constant usage and a constant rate over twelve months.
