# Eval results (2026-12-23 05:20 UTC, model openai/gpt-oss-120b -> qwen/qwen3.8-27b -> openai/gpt-oss-20b)

| Metric | Value |
|---|---|
| Intents run | 4 |
| Task success | 4/4 (100%) |
| Constraint violations | 0 |
| Avg tool calls | 1.3 |
| Avg latency per intent | 2.1 s |
| Total cost | $0.0035 (at $0.15/M input, $0.6/M output tokens) |

| # | Request | Result | Tool calls | Latency | Notes |
|---|---|---|---|---|---|
| 3 | I want prawn curry | PASS | 1 | 1.6 s |  |
| 12 | egg fried rice please | PASS | 1 | 1.3 s |  |
| 17 | chinese food, I am allergic to soy | PASS | 2 | 4.0 s |  |
| 24 | chinese food, I am allergic to soy | PASS | 1 | 1.4 s |  |
