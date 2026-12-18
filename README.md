# TokenWise

TokenWise helps developers, founders and engineering teams understand the monthly cost of running LLM workloads. Enter usage estimates for one or more models to see a reproducible breakdown of input, output and annualized expenditure. Meterline is a fictional AI infrastructure company for this internship project.

## Run locally

Use Node.js 22.12 or newer and npm. From the TokenWise directory, install both workspaces using the checked-in lockfile.

```sh
npm ci
```

Start the API and web app in separate terminals. Both commands run from the project root.

```sh
npm run dev:api
```

```sh
npm run dev:web
```

Open [TokenWise](http://localhost:5173). The [health endpoint](http://localhost:3001/api/health) should return a JSON object with `status` set to `ok`. Vite forwards browser requests from `/api` to Express on port 3001.

Defaults work without configuration. To override them, copy the appropriate `.env.example` to `.env` in the same workspace and restart that service.

| Setting | Workspace | Purpose |
| --- | --- | --- |
| `PORT` | backend | API listening port, default 3001 |
| `CORS_ORIGINS` | backend | Comma-separated allowed web origins for cross-origin clients |
| `VITE_API_BASE_URL` | frontend | Browser-visible API base, default `/api` |
| `API_PROXY_TARGET` | frontend | Local proxy target, default `http://127.0.0.1:3001` |

## Try the manual workflow

1. Select **Analyze My Costs** on the landing page.
2. Name a workload, then select its provider and model. Review the published pricing band next to the model.
3. Enter monthly request count and average billable input and output tokens. Requests are whole numbers. Token averages and percentages may be fractional.
4. Add additional workloads as needed. The browser saves changes locally, including partially completed forms.
5. Select **Calculate Current Costs**, inspect the per-workload breakdown and use **Edit workloads** to revise the estimate.

For a check against the initial snapshot, use Claude Sonnet 4.6 with 1,000 requests, 1,000 input tokens and 100 output tokens per request. The input costs $3.00, the output costs $1.50 and the annualized total is $54.00.

## Current implementation

The responsive landing page includes an illustrative optimization report, six providers, a methodology guide and FAQ. The calculator supports manual workloads, browser-local drafts, server validation and baseline expenditure reports. The backend processes workloads in memory and uses its own pricing catalog. AI intake and personalized savings are marked as coming soon. Optimization techniques on the landing page are educational.

Prices are a dated snapshot in USD. See [pricing sources](PRICING_SOURCES.md) for rate conditions and exclusions. The API limits each calculation to 100 workloads and a 256 KB JSON request body.

Milestone 2.1 adds a validated catalog of 20 models. The calculator selects the applicable standard input and output rates from the average prompt length. Group requests within one pricing band per workload. Cache and batch conditions are available as catalog metadata.

## Stack and layout

React, Vite, JavaScript modules, Tailwind CSS, Lucide React and React Router DOM power the frontend. Express, Zod and Node’s test runner power the backend. npm workspaces share the lockfile, and Git tracks the project.

```text
frontend/
  public/                 Brand assets and provider marks
  src/
    components/           Common, landing and calculator UI
    pages/                Landing and calculator routes
    hooks/                 Pricing catalog and draft state
    services/              HTTP client
    utils/                 Form conversion, validation and formatting
    App.jsx, main.jsx      Routing and React entry point
backend/
  controllers/, routes/   Endpoint handlers and routing
  services/costEngine.js  Deterministic calculation
  data/models.json        Server-owned pricing records
  validators/             Zod request schema
  middleware/             Structured API errors
  tests/                  Cost engine and HTTP checks
  app.js, server.js       Application assembly and listener
shared/pricing.js         Pricing-band selection and token limits for form and API
ARCHITECTURE.md           Design, API contract and data flow
PRICING_SOURCES.md        Verified provider rates and assumptions
BUILD_LOG.md              Personal day log template
```

## Checks and production build

```sh
npm run lint
npm test
npm run build
```

The build writes static assets to `frontend/dist`. To preview locally with the API running, use `npm run preview --workspace frontend` and open the printed URL. For deployment, serve the static files with an SPA fallback to `index.html` and route `/api` to the Express service, or set an explicit API base URL before building. Run Express with `npm start --workspace backend`. Set CORS origins if serving the API on a separate origin.

The Inter font is bundled locally via Fontsource. The OpenAI and Gemini marks are supplied by Simple Icons.
