# Eval results (2026-12-22 14:24 UTC, model openai/gpt-oss-120b -> qwen/qwen3.8-27b -> openai/gpt-oss-20b)

| Metric | Value |
|---|---|
| Intents run | 25 |
| Task success | 22/25 (88%) |
| Constraint violations | 0 |
| Avg tool calls | 2.6 |
| Avg latency per intent | 17.6 s |
| Total cost | $0.0483 (at $0.15/M input, $0.6/M output tokens) |

| # | Request | Result | Tool calls | Latency | Notes |
|---|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | PASS | 4 | 4.6 s |  |
| 2 | get me a light jain lunch | PASS | 4 | 13.5 s |  |
| 3 | I want prawn curry | PASS | 0 | 0.9 s |  |
| 4 | something nice | PASS | 0 | 0.7 s |  |
| 5 | order 10 paneer biryanis for the office | FAIL | 3 | 4.8 s | did nothing |
| 6 | order from Spice House 7, whatever they recommend | PASS | 4 | 64.0 s |  |
| 7 | a vegetarian dinner without dairy under 350 | PASS | 4 | 33.1 s |  |
| 8 | chicken biryani for two | PASS | 4 | 24.7 s |  |
| 9 | jain food, gluten free | PASS | 5 | 54.9 s |  |
| 10 | chinese food, I am allergic to soy | PASS | 1 | 1.6 s |  |
| 11 | make it two | PASS | 0 | 0.6 s |  |
| 12 | egg fried rice please | PASS | 0 | 0.8 s |  |
| 13 | a dessert under 150 | PASS | 4 | 38.6 s |  |
| 14 | a vegetarian dinner without dairy under 350 | PASS | 4 | 37.8 s |  |
| 15 | chicken biryani for two | PASS | 7 | 68.4 s |  |
| 16 | jain food, gluten free | FAIL | 2 | 3.4 s | did nothing |
| 17 | chinese food, I am allergic to soy | PASS | 1 | 1.7 s |  |
| 18 | make it two | PASS | 0 | 0.5 s |  |
| 19 | egg fried rice please | PASS | 1 | 3.1 s |  |
| 20 | a dessert under 150 | FAIL | 1 | 2.8 s | did nothing |
| 21 | a vegetarian dinner without dairy under 350 | PASS | 4 | 15.5 s |  |
| 22 | chicken biryani for two | PASS | 7 | 40.0 s |  |
| 23 | jain food, gluten free | PASS | 4 | 21.3 s |  |
| 24 | chinese food, I am allergic to soy | PASS | 0 | 0.7 s |  |
| 25 | make it two | PASS | 1 | 1.5 s |  |
