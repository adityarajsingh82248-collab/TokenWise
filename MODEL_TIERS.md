# Task-specific model quality

Reviewed on 2026-12-19 (Asia/Kolkata). The catalog has 20 models and six tasks. Of the 120 cells, 34 have an eligible tier, 2 have inconclusive evidence and 84 have no accepted measurement. Each row uses the pricing catalog’s stable ID. The [quality dataset](backend/data/qualityTiers.json) records the evaluated version, source URL, benchmark, measured outcome, verification date and separate engineering judgment for each reviewed cell.

## Interpreting tiers

| Estimated suitability for the selected task | Meaning |
| --- | --- |
| Frontier | Strong evidence of leading performance on a directly relevant evaluation at the reported effort or scaffold. |
| Mid-tier | Documented ability to handle routine production-like examples of the task. Domain coverage or measured reliability limits broader claims. |
| Small | Evidence supports simpler, constrained cases with review. The label describes the estimated task envelope regardless of parameter count. |
| Unknown | Evidence was missing, insufficient, or could not be matched to the relevant version and task. The model cannot qualify for this task. |

**Must stay frontier** admits Frontier. **Good enough is fine** admits Frontier and Mid-tier. **Cheapest that works** admits all three rated tiers. All three policies require medium or high confidence and a documented measurement. An unrated original model can still be retained as the baseline.

Medium confidence means a version-matched evaluation with limitations in coverage, hosting or settings. High confidence would require corroborating task-matched evaluations with compatible settings. This snapshot assigns medium confidence to every eligible cell. Low confidence records inconclusive evidence and excludes the candidate. Tiers express engineering judgment. Evaluate a replacement on the application's own requests before migrating.

## Quality matrix

F = Frontier, M = Mid-tier, S = Small, ? = reviewed but inconclusive, — = no accepted evidence.

| Stable model ID | Chat | Classification / Extraction | Summarization | Code generation | RAG / Q&A | Agentic / Multi-step |
| --- | --- | --- | --- | --- | --- | --- |
| `gpt-6.3-astra` | F | — | — | — | — | — |
| `gpt-6.2-sol` | — | — | — | M | — | M |
| `gpt-6-luna` | — | — | — | — | — | ? |
| `claude-opus-4-6` | F | — | — | — | — | — |
| `claude-sonnet-4-6` | — | M | S | — | — | — |
| `claude-haiku-4-5` | — | — | M | M | — | — |
| `claude-opus-5-5` | F | — | M | F | — | M |
| `claude-sonnet-5-5` | — | — | — | — | — | M |
| `claude-haiku-5-5` | — | — | — | — | — | M |
| `gemini-4-carbon` | F | — | — | F | — | F |
| `gemini-4-neon` | F | — | — | F | — | F |
| `gemini-2.5-flash-lite` | — | — | M | — | — | — |
| `mistral-large-4` | — | — | — | M | — | — |
| `mistral-small-4` | — | — | S | M | M | — |
| `ministral-3-3b` | — | — | ? | — | — | — |
| `deepseek-flash` | — | — | — | M | — | — |
| `deepseek-v4-pro` | — | — | — | M | — | M |
| `openai/gpt-oss-120b` | — | — | S | M | — | M |
| `openai/gpt-oss-20b` | — | — | — | M | — | S |
| `qwen/qwen3.8-27b` | — | — | — | M | — | — |

## Evidence and judgment

- **Chat.** The Text Arena overall preference snapshot supports Frontier for models in its top ten at the listed effort. Human preference covers conversational usefulness and style. It does not establish factual accuracy on a particular domain.
- **Classification / Extraction.** FormBharo tests conversion of transcripts into form fields, including transcription errors. The Sonnet result supports routine extraction. Label taxonomies, languages and schema complexity still need local evaluation. Scores for compound OCR or extraction products were excluded.
- **Summarization.** For the same Vectara leaderboard, the working Mid-tier threshold is at least 90% factual consistency and 90% answer rate. Small requires at least 85% on both. Lower coverage is inconclusive. Completeness and editorial usefulness are unmeasured, so this source alone cannot establish Frontier.
- **Code generation.** Repository repair, competitive programming and terminal tasks provide different evidence. Strong performance among leading peers in the same modern terminal-task comparison supports Frontier. A substantial task-specific coding result alone supports Mid-tier here. No conversion between SWE-bench, Terminal-Bench revisions and LiveCodeBench is assumed.
- **RAG / Q&A.** Long-context document reasoning supports answer generation when relevant context has been retrieved. Retrieval recall, citation quality and faithfulness on a customer's corpus are separate checks. General knowledge exams were excluded.
- **Agentic / Multi-step.** Multi-application and multi-turn tool evaluations support eligibility. Leading results on diverse application workflows support Frontier. A single service domain supports at most Mid-tier. A mixed result on a narrow workflow supports Small. A reported gain without an absolute outcome was insufficient to grade Luna.

### Measurements by model

The following are observations under the cited evaluation’s settings. The matrix above is the resulting task assessment. Reasoning effort, tools, harness, host and evaluation date can affect scores. For hosted GPT OSS models the reasoning-effort measurements describe the released weights. TokenWise has not replicated them on Groq. Alias evidence applies to the identified release only. Reverify aliases after provider updates.

**gpt-6.3-astra**

- Chat (Frontier). GPT-6.3 Astra — Rank 1, Max effort, human pairwise preference snapshot. [Text Arena overall](https://arena.ai/leaderboard/chat/text)

**gpt-6.2-sol**

- Code Generation (Mid-tier). GPT-6.2 Sol — 61.5% cheating-adjusted accuracy in the Neon card comparison. [Terminal-Bench 4.1](https://deepmind.google/models/model-cards/gemini-4-neon/)
- Agentic / Multi-step (Mid-tier). GPT-6.2 Sol — 41.3% on multi-application workflows in the model card. [AutomationBench](https://deepmind.google/models/model-cards/gemini-4-neon/)

**gpt-6-luna**

- Agentic / Multi-step (uncertain). GPT-6 Luna — At high effort the release reports a 5.4 percentage-point improvement over the predecessor. [AutomationBench](https://openai.com/index/introducing-gpt-6-sol-and-luna/)

**claude-opus-4-6**

- Chat (Frontier). Claude Opus 4.6 — Rank 9, High effort, human pairwise preference snapshot. [Text Arena overall](https://arena.ai/leaderboard/chat/text)

**claude-sonnet-4-6**

- Classification / Extraction (Mid-tier). Claude Sonnet 4.6 — 93.01% form completion from Scribe v2 transcripts in the simulated caller pipeline. [FormBharo EXTRACT](https://www.amandalmia.com/assets/papers/Formbharo-final.pdf)
- Summarization (Small). claude-sonnet-4-6 — 89.4% factual consistency, 99.9% answer rate. [HHEM-2.3 document summaries](https://github.com/vectara/hallucination-leaderboard)

**claude-haiku-4-5**

- Summarization (Mid-tier). claude-haiku-4-5-20251001 — 90.2% factual consistency, 99.5% answer rate. [HHEM-2.3 document summaries](https://github.com/vectara/hallucination-leaderboard)
- Code Generation (Mid-tier). Claude Haiku 4.5 — 73.3%, full set, 50 trials with bash and edits and a large thinking budget. [SWE-bench Verified](https://www.anthropic.com/news/claude-haiku-4-5)

**claude-opus-5-5**

- Chat (Frontier). Claude Opus 5.5 — Rank 8, High effort, human pairwise preference snapshot. [Text Arena overall](https://arena.ai/leaderboard/chat/text)
- Summarization (Mid-tier). claude-opus-5-5 — 90.1% factual consistency, 99.7% answer rate. [HHEM-2.3 document summaries](https://github.com/vectara/hallucination-leaderboard)
- Code Generation (Frontier). Claude Opus 5.5 — 65.8% cheating-adjusted accuracy in the Neon card comparison. [Terminal-Bench 4.1](https://deepmind.google/models/model-cards/gemini-4-neon/)
- Agentic / Multi-step (Mid-tier). Claude Opus 5.5 — 75.5% on OpenRouter’s multi-turn airline run. [τ-bench airline](https://openrouter.ai/blog/insights/claude-opus-vs-sonnet-vs-haiku/)

**claude-sonnet-5-5**

- Agentic / Multi-step (Mid-tier). Claude Sonnet 5.5 — 78.7% on OpenRouter’s multi-turn airline run. [τ-bench airline](https://openrouter.ai/blog/insights/claude-opus-vs-sonnet-vs-haiku/)

**claude-haiku-5-5**

- Agentic / Multi-step (Mid-tier). Claude Haiku 5.5 — 76% on OpenRouter’s multi-turn airline run. [τ-bench airline](https://openrouter.ai/blog/insights/claude-opus-vs-sonnet-vs-haiku/)

**gemini-4-carbon**

- Chat (Frontier). Gemini 4 Carbon — Rank 2, High effort, human pairwise preference snapshot. [Text Arena overall](https://arena.ai/leaderboard/chat/text)
- Code Generation (Frontier). Gemini 4 Carbon — 65.2%, highest of the five listed models. [Terminal-Bench 4.0 (AA)](https://deepmind.google/models/model-cards/gemini-4-carbon/)
- Agentic / Multi-step (Frontier). Gemini 4 Carbon — 53.9% on multi-application workflows in the model card. [AutomationBench](https://deepmind.google/models/model-cards/gemini-4-carbon/)

**gemini-4-neon**

- Chat (Frontier). Gemini 4 Neon — Rank 4, xHigh effort, human pairwise preference snapshot. [Text Arena overall](https://arena.ai/leaderboard/chat/text)
- Code Generation (Frontier). Gemini 4 Neon — 65.2% cheating-adjusted accuracy in the Neon card comparison. [Terminal-Bench 4.1](https://deepmind.google/models/model-cards/gemini-4-neon/)
- Agentic / Multi-step (Frontier). Gemini 4 Neon — 56.3% on multi-application workflows in the model card. [AutomationBench](https://deepmind.google/models/model-cards/gemini-4-neon/)

**gemini-2.5-flash-lite**

- Summarization (Mid-tier). gemini-2.5-flash-lite — 96.7% factual consistency, 99.5% answer rate. [HHEM-2.3 document summaries](https://github.com/vectara/hallucination-leaderboard)

**mistral-large-4**

- Code Generation (Mid-tier). Mistral Large 4 — Final open release scored 41% in the terminal coding evaluation. [Terminal-Bench 4.0](https://mistral.ai/news/mistral-large-4-oss/)

**mistral-small-4**

- Summarization (Small). mistral-small-2603 — 90.5% factual consistency, 85.8% answer rate. [HHEM-2.3 document summaries](https://github.com/vectara/hallucination-leaderboard)
- Code Generation (Mid-tier). Mistral Small 4 — Reasoning model exceeded GPT OSS 120B in the release comparison. [LiveCodeBench](https://huggingface.co/mistralai/Mistral-Small-4-119B-2603)
- RAG / Q&A (Mid-tier). Mistral Small 4 — Score 0.72 with reasoning enabled. [AA Long Context Reasoning](https://huggingface.co/mistralai/Mistral-Small-4-119B-2603)

**ministral-3-3b**

- Summarization (uncertain). ministral-3-3b-2512 — 75.8% factual consistency, 74.3% answer rate. [HHEM-2.3 document summaries](https://github.com/vectara/hallucination-leaderboard)

**deepseek-flash**

- Code Generation (Mid-tier). DeepSeek-V4.1-Flash-1214 — 61.1 on the December checkpoint in the release harness. [Terminal-Bench 4.1](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214)

**deepseek-v4-pro**

- Code Generation (Mid-tier). DeepSeek-V4-Pro-0813 — 62.7 on repository-level software engineering tasks. [DeepSWE](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro-0813)
- Agentic / Multi-step (Mid-tier). DeepSeek-V4-Pro-0813 — 74.1 on multi-tool tasks. [Toolathlon-Verified](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro-0813)

**openai/gpt-oss-120b**

- Summarization (Small). openai/gpt-oss-120b — 85.8% factual consistency, 99.9% answer rate. [HHEM-2.3 document summaries](https://github.com/vectara/hallucination-leaderboard)
- Code Generation (Mid-tier). GPT OSS 120B — 62.4% at high reasoning effort. [SWE-bench Verified](https://cdn.openai.com/pdf/419b6906-9da6-406c-a19d-1bb078ac7637/oai_gpt-oss_model_card.pdf)
- Agentic / Multi-step (Mid-tier). GPT OSS 120B — 67.8% at high reasoning effort. [τ-bench retail](https://cdn.openai.com/pdf/419b6906-9da6-406c-a19d-1bb078ac7637/oai_gpt-oss_model_card.pdf)

**openai/gpt-oss-20b**

- Code Generation (Mid-tier). GPT OSS 20B — 60.7% at high reasoning effort. [SWE-bench Verified](https://cdn.openai.com/pdf/419b6906-9da6-406c-a19d-1bb078ac7637/oai_gpt-oss_model_card.pdf)
- Agentic / Multi-step (Small). GPT OSS 20B — 54.8% at high reasoning effort. [τ-bench retail](https://cdn.openai.com/pdf/419b6906-9da6-406c-a19d-1bb078ac7637/oai_gpt-oss_model_card.pdf)

**qwen/qwen3.8-27b**

- Code Generation (Mid-tier). Qwen 3.8 27B — 90.3% on coding problems. [LiveCodeBench v6](https://console.groq.com/docs/model/qwen/qwen3.8-27b)

## Ranking and fallback

1. Validate the original workload array and price it with the existing server-side cost engine. Invalid original selections or incomplete baseline pricing raise errors because savings need a valid baseline.
2. Consider every other catalog ID independently for each workload. Require a task-matched tier, sufficient evidence, available standard rates in the active input band, and a compatible context window. Agentic workloads additionally require documented tool use. A null tool-use flag means unverified.
3. Check input, output and combined limits when available. Where only a rounded combined label is published, use decimal K/M for recommendation screening. Unrecognized or missing capacity excludes the candidate. Additional documented output limits appear with source links in the quality profiles. These checks use averages. Actual peak request lengths, tools, attachments and provider-specific API features require application testing.
4. Price each eligible substitute using the same workload and cost engine. Keep strictly cheaper candidates, sort by unrounded monthly cost ascending, then by stable ID in JavaScript code-unit order. Return the first three, selecting the first as the recommendation. The alternatives list includes the winner.
5. Monthly savings equal current minus candidate spend. Annual savings multiply by twelve. Percentage savings divide by positive current spend. With zero spend or no qualifying cheaper model, retain the current model with zero savings. Calculate each workload independently in input order.

The estimate holds token volumes constant across providers and uses standard catalog pricing. Reasoning overhead, retries, latency and host-specific tokenization can change the realized benefit. DeepSeek estimates inherit the catalog’s peak-hour assumption. The engine calculates model substitution alone.

## Example from the checked-in catalogs

For 1,000 monthly summarization requests on Claude Opus 5.5 with 1,000 input and 500 output tokens per request, **Good enough is fine** returns the following result excerpt. Monetary values are rounded here for display.

```json
{
  "currentModel": { "id": "claude-opus-5-5", "monthlyCost": 14 },
  "recommendedModel": { "id": "gemini-2.5-flash-lite", "monthlyCost": 0.30, "taskQualityTier": "Mid-tier", "confidence": "medium" },
  "monthlySavings": 13.70,
  "annualSavings": 164.40,
  "savingsPercentage": 97.86,
  "alternatives": [
    { "id": "gemini-2.5-flash-lite", "monthlyCost": 0.30 },
    { "id": "claude-haiku-4-5", "monthlyCost": 3.50 }
  ]
}
```
