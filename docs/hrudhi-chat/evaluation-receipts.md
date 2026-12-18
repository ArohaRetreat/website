# Hrudhi benchmark receipts

Use the same approved public snapshot and [synthetic fixtures](evaluation.json) across the curated baseline, each provider alone, and both draft/review orders. The local scorer checks the routing, citations, destinations, timing, provider IDs, token usage and trace parentage. It summarizes recorded evidence and pricing estimates. An approved reviewer judges claim grounding and privacy for each turn. The scorer takes only review outcomes and operational metadata.

Run the local tests with `node --test docs/hrudhi-chat/score.test.mjs` and validate a saved receipt with `node docs/hrudhi-chat/score.mjs local/hrudhi-benchmark.json`. The tests exercise scripted inputs. Use `execution: preprod` only for recorded results from an authorized pre-production run. Keep exported receipts in the approved private evidence location unless they have been reviewed for publication.

| Field | Use |
| --- | --- |
| `schemaVersion`, `sourceRevision`, `execution` | Version `1`, the forty-character snapshot commit, and `synthetic` or `preprod` |
| `caseId`, `mode`, `phase`, `sample`, `conversation` | Fixture ID, one of `curated`, `gemini`, `openai`, `gemini-openai`, `openai-gemini`, a `cold` or `warm` phase, and a positive repeat index, and a synthetic conversation number shared by turns in the same conversation |
| `kind`, `sourceIds`, `destinationIds` | Response disposition and stable IDs from the contract and public registry |
| `claimReview`, `privacyReview` | `pass`, `fail`, or `unreviewed`, as assessed against the fixture and approved privacy rules |
| `durationMs`, `traceId`, `requestSpanId` | End-to-end turn duration and the observed 32-hex trace and 16-hex request span IDs |
| `calls` | Ordered provider calls with `provider`, `model`, `outcome`, `durationMs`, `inputTokens`, `outputTokens`, and the existing `traceId`, `spanId`, and `parentSpanId` |

Use one request span per turn and one direct child per provider call. Set `outcome` to `ok`, `timeout`, `error`, or `invalid`. Use `null` for missing token accounting. The cost calculation excludes unpriced calls and uses the documented candidate rates to estimate known model usage. Estimated cost per conversation divides known cost by the number of conversations represented in that candidate and phase. A zero estimate with missing usage is incomplete. The report lists missing modes and fixtures and separates cold and warm runs. Keep failures in the receipt even when no answer was delivered.

A single synthetic example, provided to exercise the format.

```json
{
  "schemaVersion": 1,
  "sourceRevision": "ff39508784b0b7785acf97d44f1b5176e908a7bc",
  "execution": "synthetic",
  "turns": [{
    "caseId": "private", "mode": "curated", "phase": "warm", "sample": 1, "conversation": 1,
    "kind": "handoff", "sourceIds": [], "destinationIds": ["account"],
    "claimReview": "unreviewed", "privacyReview": "unreviewed", "durationMs": 0,
    "traceId": "00000000000000000000000000000001", "requestSpanId": "0000000000000001", "calls": []
  }]
}
```

Use `node docs/hrudhi-chat/score.mjs local/hrudhi-benchmark.json --openinference` to inspect a metadata-only mapping of the same trace and span IDs. The mapping uses a `CHAIN` request span and `LLM` provider children with model and available token counts. It omits message and response content and preserves the original parent relationship. The command outputs local JSON for the mapping review. Actual OpenTelemetry export and search in Dynatrace, followed by a later Arize test export, still need separate evidence on the deployed provider path. [OpenInference span conventions](https://github.com/Arize-ai/openinference/blob/main/spec/attributes/semantic-conventions.md) · [LLM attributes](https://github.com/Arize-ai/openinference/blob/main/spec/spans/llm.md)
