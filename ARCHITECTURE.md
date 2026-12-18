# Architecture

```mermaid
flowchart LR
    Visitor[Browser] --> UI[React routes and workload form]
    UI <--> Draft[Browser localStorage]
    UI -->|GET /api/models| API[Express routes]
    UI -->|POST /api/calculate| API
    API --> Schema[Zod workload validation]
    Schema --> Engine[Pure cost engine]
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

## HTTP contract

| Method and path | Request | Response |
| --- | --- | --- |
| GET `/api/health` | None | Status and service name |
| GET `/api/models` | None | Providers, model metadata, currency, rate unit, task and quality options, workload limit |
| POST `/api/calculate` | JSON array of workload objects | Currency, workload count, input/output costs, monthly/annual totals and ordered workload breakdowns |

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

Zod enforces runtime types and constraints at the API boundary, including finite numeric values, nonnegative usage, percentage bounds and enumerated options. JSDoc records the engine’s expected inputs, price units and precision contract. Tests exercise deterministic fixture prices, fractional costs, totals, missing rates, invalid pricing bands and the HTTP validation path. These checks complement ESLint and the production build.

The server validates the snapshot once at startup. The form and engine share a pure selector for exclusive input thresholds and a check for exact published token limits. The server resolves rates independently from its validated copy and returns both applied rates for each workload. Missing standard pricing blocks calculation. Annualization assumes constant usage and a constant rate over twelve months. Caching and batch metadata are reserved for later milestones.
