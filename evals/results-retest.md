# Eval results (2026-12-22 14:36 UTC, model openai/gpt-oss-120b -> qwen/qwen3.8-27b -> openai/gpt-oss-20b)

| Metric | Value |
|---|---|
| Intents run | 3 |
| Task success | 3/3 (100%) |
| Constraint violations | 0 |
| Avg tool calls | 6.0 |
| Avg latency per intent | 55.3 s |
| Total cost | $0.0144 (at $0.15/M input, $0.6/M output tokens) |

| # | Request | Result | Tool calls | Latency | Notes |
|---|---|---|---|---|---|
| 5 | order 10 paneer biryanis for the office | PASS | 6 | 77.0 s |  |
| 16 | jain food, gluten free | PASS | 6 | 52.5 s |  |
| 20 | a dessert under 150 | PASS | 6 | 36.5 s | no valid dish exists in the data; Genie said so |
