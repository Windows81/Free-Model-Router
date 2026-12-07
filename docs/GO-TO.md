# Go-To Models

Scores are Artificial Analysis intelligence index values, read 28 November 2026.
Context and output figures come from each provider catalogue.

| Use it for | Model | Why |
|---|---|---|
| Everyday chat and agent work | `glm-4.7-flash` | Score 30 at 2.2 s to first token. 200K context, five keys in the pool. |
| Hard reasoning, one shot | `step-3.7-flash` | Top score, 42.6. About 10 s to first token, so not for a fast loop. |
| Long documents and big refactors | `deepseek-v4.1-flash-1017` | 1M context, 262K output. Score 32.4 at 1.1 s. OVH allows about 2 requests a minute. |
| Screenshots and images | `nemotron-3.5-super-vl` | Vision input with 1M context. |
| Huge inputs, one pass | `subq-savant-1.4` | 4M context. No published score, so check the answer. |
| Fast trivial replies | `beam-contributor` | About 0.7 s to first token. Low score, fine for short edits. |
| Unsure, or a route died | `auto` | Tries the strongest measured model first and degrades in quality order. |

## Rules

- Reach for `auto` when the task does not fit a row.
- Keep `step-3.7-flash` for problems that need depth, not for a chat turn.
- Expect 429 from `deepseek-v4.1-flash-1017` under rapid turns. The router moves to the next route.
