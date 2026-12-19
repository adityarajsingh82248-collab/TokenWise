# Pricing sources

Verified on **2026-12-19** in the project timezone, Asia/Kolkata. This snapshot covers 20 models from six providers. All monetary rates below use **USD per million billable text tokens**, except the explicitly identified hourly storage fee. A dash means unavailable or unverified. Zero is a verified numeric value. “0 extra” means a zero write surcharge on top of ordinary input charges.

## Baseline calculator assumptions

- Estimates use paid, uncached standard inference. Each submitted average represents requests within one price band. Split a mix of short and long requests into separate workloads so the calculator can apply both rates.
- The server selects a band per workload using average input length. An exact threshold uses the lower band. Output volume does not select the price band. The calculator charges input and output separately and sums unrounded costs.
- DeepSeek workloads use a peak-hour baseline because the form collects monthly volumes without timestamps. The estimate excludes free allowances, negotiated terms, regional premiums, storage, tools, taxes and discounts. Twelve identical months give the annual estimate.
- IDs are stable TokenWise lookup keys. Tier labels describe relative catalog positions. The DeepSeek offering lists Flash and Pro. Groq’s production GPT OSS family lists 20B and 120B. Neither family needs a synthetic middle model.
- Provider context limits and model-specific source links are available in [the catalog](backend/data/models.json). Numeric limits are enforced where confirmed exactly. Rounded labels such as 1M and 256K retain their published spelling.
- Cache and batch fields describe published capabilities. An unknown support flag or missing rate disables that optimization for estimates. A false stacking flag records a verified prohibition. The baseline calculator uses only standard input and output rates.

## OpenAI

Use the Standard text tier. The 272,000-token boundary counts all input tokens, including cached tokens. A larger prompt changes both input and output rates for the entire request. The cache floor is 1,024 visible input tokens. The two write rates buy different retention periods. Batch has a 24-hour window, and its table lists separate cache prices. [Pricing and context bands](https://developers.openai.com/api/docs/pricing) · [Prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) · [Batch API](https://developers.openai.com/api/docs/guides/batch)

| Model and stable ID | Input band | Standard in / out | Cache read | Cache write | Cache floor | Batch in / out | Batch cache read |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |
| GPT-6.3 Astra · `gpt-6.3-astra` | Up to 272,000 | 8 / 40 | 0.4 | 30m 10, 720m 20 | 1024 | 4 / 20 | 0.2 |
| GPT-6.3 Astra · `gpt-6.3-astra` | Above 272,000 | 16 / 60 | 0.8 | 30m 20, 720m 40 | 1024 | 8 / 30 | 0.4 |
| GPT-6.2 Sol · `gpt-6.2-sol` | Up to 272,000 | 2 / 10 | 0.1 | 30m 2.5, 720m 5 | 1024 | 1 / 5 | 0.05 |
| GPT-6.2 Sol · `gpt-6.2-sol` | Above 272,000 | 4 / 15 | 0.2 | 30m 5, 720m 10 | 1024 | 2 / 7.5 | 0.1 |
| GPT-6 Luna · `gpt-6-luna` | Up to 272,000 | 0.1 / 0.5 | 0.01 | 30m 0.125, 720m 0.25 | 1024 | 0.05 / 0.25 | 0.005 |
| GPT-6 Luna · `gpt-6-luna` | Above 272,000 | 0.2 / 0.75 | 0.02 | 30m 0.25, 720m 0.5 | 1024 | 0.1 / 0.375 | 0.01 |

## Anthropic

Prices are for the direct global Claude API. Cache breakpoints require a qualifying prefix. The table gives minimum lengths and both five-minute and one-hour write rates. Reads refresh cache lifetime. Message Batches discounts can combine with prompt caching. Haiku 5.5 changes band above 100,000 input tokens, including cached input. The other listed Claude models have one standard rate across their supported contexts. [Pricing and Message Batches](https://platform.claude.com/docs/en/about-claude/pricing) · [Cache requirements and TTL](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) · [Model IDs and limits](https://platform.claude.com/docs/en/models/overview)

| Model and stable ID | Input band | Standard in / out | Cache read | Cache write | Cache floor | Batch in / out | Batch cache read |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |
| Claude Opus 4.6 · `claude-opus-4-6` | All | 5 / 25 | 0.5 | 5m 6.25, 60m 10 | 4096 | 2.5 / 12.5 | 0.25 |
| Claude Sonnet 4.6 · `claude-sonnet-4-6` | All | 3 / 15 | 0.3 | 5m 3.75, 60m 6 | 1024 | 1.5 / 7.5 | 0.15 |
| Claude Haiku 4.5 · `claude-haiku-4-5` | All | 1 / 5 | 0.1 | 5m 1.25, 60m 2 | 4096 | 0.5 / 2.5 | 0.05 |
| Claude Opus 5.5 · `claude-opus-5-5` | All | 4 / 20 | 0.2 | 5m 5, 60m 8 | 512 | 2 / 10 | 0.1 |
| Claude Sonnet 5.5 · `claude-sonnet-5-5` | All | 2 / 10 | 0.1 | 5m 2.5, 60m 4 | 512 | 1 / 5 | 0.05 |
| Claude Haiku 5.5 · `claude-haiku-5-5` | Up to 100,000 | 0.1 / 0.5 | 0.01 | 5m 0.125, 60m 0.2 | 512 | 0.05 / 0.25 | 0.005 |
| Claude Haiku 5.5 · `claude-haiku-5-5` | Above 100,000 | 0.5 / 2.5 | 0.05 | 5m 0.625, 60m 1 | 512 | 0.25 / 1.25 | 0.025 |

## Google Gemini

Use the paid text rate and include billable thinking tokens in output. Implicit cache writes currently have zero surcharge. Implicit retention is best effort, up to 24 hours in memory. Gemini 4 has a 4,096-token floor and recomputes at least 2,050 trailing tokens. Recheck the announced January 12, 2027 write-price change before applying this snapshot then. Flash-Lite has a 2,048-token implicit floor. Its explicit generateContent cache adds $1 per million tokens per hour of storage and supports custom expiry. Batch targets 24 hours. [Model pricing](https://aistudio.google.com/docs/pricing) · [Context caching](https://aistudio.google.com/docs/caching) · [Batch API](https://aistudio.google.com/docs/batch-api)

| Model and stable ID | Input band | Standard in / out | Cache read | Cache write | Cache floor | Batch in / out | Batch cache read |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |
| Gemini 4 Carbon · `gemini-4-carbon` | All | 4 / 20 | 0.2 | 0 extra | 4096 | 2 / 10 | — |
| Gemini 4 Neon · `gemini-4-neon` | All | 3 / 15 | 0.15 | 0 extra | 4096 | 1.5 / 7.5 | — |
| Gemini 2.5 Flash-Lite · `gemini-2.5-flash-lite` | All | 0.1 / 0.4 | 0.01 | 0 extra | 2048 | 0.05 / 0.2 | 0.01 |

For Carbon and Neon, the batch table lists cache reads at 0.10 and 0.075 respectively. The general Batch guide describes the standard cache rate and explicit cache references, while these two models allow implicit caching only. TokenWise leaves this combination unverified. On Flash-Lite, the batch table gives the same 0.01 cache rate as Standard.

## Mistral

Use standard global USD pricing. Each listed model card includes batching. Batch token prices below apply the provider’s documented 50% reduction. Mistral Large 4 can reuse a matching prefix in 64-token blocks. Cache writes, retention and batch/cache stacking could not be verified. Small 4 and Ministral 3 (3B) have a dash in the model-specific cache column, so caching estimates are disabled for them. [Inference pricing](https://docs.mistral.ai/inference/pricing) · [Prompt caching](https://docs.mistral.ai/inference/conversations/advanced/prompt-caching) · [Batch processing](https://docs.mistral.ai/inference/batch-processing)

| Model and stable ID | Input band | Standard in / out | Cache read | Cache write | Cache floor | Batch in / out | Batch cache read |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |
| Mistral Large 4 · `mistral-large-4` | All | 0.7 / 2.1 | 0.07 | — | 64 | 0.35 / 1.05 | — |
| Mistral Small 4 · `mistral-small-4` | All | 0.15 / 0.6 | — | — | — | 0.075 / 0.3 | — |
| Ministral 3 (3B) · `ministral-3-3b` | All | 0.1 / 0.1 | — | — | — | 0.05 / 0.05 | — |

## DeepSeek

The calculator uses peak cache-miss pricing. Peak periods are weekdays 01:00–04:00 and 06:00–10:00 UTC except Chinese public holidays. The provider publishes separate off-peak rates. Cache hits require a complete match to a persisted prefix. Eviction typically takes hours to days of inactivity. Model-specific minimum length, write charges, direct batch rates and stacking could not be verified. [Models, prices and schedule](https://api-docs.deepseek.com/quick_start/pricing/) · [Context caching](https://api-docs.deepseek.com/guides/kv_cache/)

| Model and stable ID | Input band | Standard in / out | Cache read | Cache write | Cache floor | Batch in / out | Batch cache read |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |
| DeepSeek V4.1 Flash · `deepseek-flash` | Peak | 0.3 / 1.2 | 0.006 | — | — | — / — | — |
| DeepSeek V4 Pro · `deepseek-v4-pro` | Peak | 1.32 / 3.96 | 0.044 | — | — | — / — | — |

Off-peak input / output / cache hit are 0.15 / 0.60 / 0.003 for Flash and 0.66 / 1.98 / 0.022 for Pro. Each record carries its off-peak schedule as metadata.

## Groq

Production GPT OSS rates are for inference hosted by Groq. Confirmed cache hits receive 50% off input. The cache has no extra write fee and expires after two idle hours. The guide gives a 128–1,024-token range across models without assigning an exact floor to each entry here. Batch jobs have a 24-hour to 7-day window. The 50% batch rate covers all batch tokens, so cache hits earn no further discount. [Hosted models and prices](https://console.groq.com/docs/models) · [Prompt caching](https://console.groq.com/docs/prompt-caching) · [Batch API](https://console.groq.com/docs/batch)

| Model and stable ID | Input band | Standard in / out | Cache read | Cache write | Cache floor | Batch in / out | Batch cache read |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |
| GPT OSS 120B · `openai/gpt-oss-120b` | All | 0.33 / 0.71 | 0.165 | 0 extra | — | 0.165 / 0.355 | — |
| GPT OSS 20B · `openai/gpt-oss-20b` | All | 0.17 / 0.36 | 0.085 | 0 extra | — | 0.085 / 0.18 | — |
| Qwen 3.8 27B · `qwen/qwen3.8-27b` | All | 0.8 / 4 | — | — | — | — / — | — |

Groq also lists a 27B Qwen preview with published token rates. Its size places it between the two GPT OSS entries. Its availability can change during preview. Cache and batch eligibility for this model remain unverified. [Qwen 3.8 27B model card](https://console.groq.com/docs/model/qwen/qwen3.8-27b)

## Coverage of the standalone estimators

| Provider | Models with a prefix-cache estimate | Models with a batch estimate |
| --- | --- | --- |
| OpenAI | GPT-6.3 Astra, GPT-6.2 Sol, GPT-6 Luna | Same three |
| Anthropic | Opus 4.6, Sonnet 4.6, Haiku 4.5, Opus 5.5, Sonnet 5.5, Haiku 5.5 | Same six |
| Google Gemini | 4 Carbon, 4 Neon, 2.5 Flash-Lite (implicit) | Same three |
| Mistral | None. Large 4 lacks verified write charges. The other two lack cache rates. | Large 4, Small 4, Ministral 3 (3B) |
| DeepSeek | None. Minimum prefix and write charges remain unverified. | None |
| Groq | None. Model-specific floors are unverified for GPT OSS and preview cache rates are unavailable. | GPT OSS 120B and 20B |

The 2026-12-19 snapshot stores Gemini’s recomputed suffix, scheduled write-price change and Flash-Lite hourly storage tariff as numeric or date fields. Implicit caching carries no separate storage fee. The separate Flash-Lite explicit-storage estimate requires aggregate token-hours. [Google caching guide](https://aistudio.google.com/docs/caching) · [Google pricing](https://aistudio.google.com/docs/pricing#gemini-2.5-flash-lite)

Batch submission metadata covers the 24-hour OpenAI window and Groq’s 24–168-hour range. The Groq GPT OSS text models use the batch file endpoint value `/v1/chat/completions`. Other provider restrictions remain attached to their catalog entries. [OpenAI Batch guide](https://developers.openai.com/api/docs/guides/batch) · [Groq Batch guide](https://console.groq.com/docs/batch)

## Maintaining the snapshot

The master optimizer reads combined cache-write rates separately from the batch cache-read price. OpenAI publishes short- and long-context batch write prices for both 30-minute and 12-hour retention. Anthropic documents the batch multiplier on cache writes, including both retention policies. The catalog stores the resulting rates per model and context band. [OpenAI batch pricing table](https://developers.openai.com/api/docs/pricing.md) · [Anthropic prompt caching and batch pricing](https://platform.claude.com/docs/en/about-claude/pricing)

Gemini 2.5 Flash-Lite uses its published batch cache-read rate and zero additional implicit write surcharge. A missed prefix still pays batch input pricing. Gemini 4 combined pricing remains disabled in this snapshot. [Google caching guide](https://aistudio.google.com/docs/caching) · [Google batch guide](https://aistudio.google.com/docs/batch-api)

Recheck standard rates, eligibility, currency and model availability against the linked provider pages. Review cache writes by duration, batch/cache interactions and threshold boundaries independently. Preserve IDs referenced by existing drafts. Mark unverified standard rates null to block affected calculations. Update the verification date, matching documentation and local fixture tests when a rule changes. Restart the API to load and validate the new snapshot.
