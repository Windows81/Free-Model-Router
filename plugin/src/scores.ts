import type { ExposedModel } from "./merge.js"

/**
 * Artificial Analysis intelligence index and first-answer-token latency,
 * read from artificialanalysis.ai on 28 November 2026. Models without a
 * published score are left out rather than guessed.
 */
export type QualityNote = {
  readonly score: number
  readonly ttft_seconds: number | null
}

const QUALITY_NOTES: Record<string, QualityNote> = {
  "hy4-flash": { score: 34.6, ttft_seconds: 2.88 },
  "glm-4.7-flash": { score: 30, ttft_seconds: 2.18 },
  "deepseek-v4.1-flash-1017": { score: 32.4, ttft_seconds: 1.11 },
  "ernie-5.5-flash-preview": { score: 31.3, ttft_seconds: null },
  "minimax-m3.1-flash": { score: 29, ttft_seconds: 56.66 },
  beam: { score: 17.7, ttft_seconds: 0.69 },
  // The free successor of the old `beam` route; inherits its score until
  // a fresh Artificial Analysis reading is available.
  "beam-contributor": { score: 17.7, ttft_seconds: 0.69 },
  "step-3.7-flash": { score: 42.6, ttft_seconds: 10.46 },
  "solar-mini4": { score: 13.7, ttft_seconds: 2.73 },
  "nemotron-3.5-super-vl": { score: 14, ttft_seconds: null },
  "nemotron-3-ultra-550b-a55b": { score: 12, ttft_seconds: null },
  "nemotron-3.5-lightning": { score: 6, ttft_seconds: null },
}

/**
 * Above this, the wait before the first answer token outweighs any quality
 * advantage for an interactive agent loop. The measured models used by `auto`
 * all sit under 2.9 s, so the ceiling is a guard against a slow future entry.
 */
const TTFT_CEILING_SECONDS = 4

export const quality_of = (model_id: string): QualityNote | undefined => QUALITY_NOTES[model_id]

/**
 * `auto` tries the strongest measured model first and degrades in quality
 * order. An unscored model ranks below every scored one, and a model slower
 * than the ceiling ranks below every model that is not, so the first route
 * never makes the user wait on a reasoning model's first token.
 */
export const compare_by_preference = (left: ExposedModel, right: ExposedModel): number => {
  const left_note = QUALITY_NOTES[left.id]
  const right_note = QUALITY_NOTES[right.id]
  if (left_note === undefined || right_note === undefined) {
    if (left_note !== undefined) return -1
    if (right_note !== undefined) return 1
    return right.context - left.context || left.label.localeCompare(right.label)
  }
  const left_slow = (left_note.ttft_seconds ?? 0) > TTFT_CEILING_SECONDS
  const right_slow = (right_note.ttft_seconds ?? 0) > TTFT_CEILING_SECONDS
  if (left_slow !== right_slow) return left_slow ? 1 : -1
  if (left_note.score !== right_note.score) return right_note.score - left_note.score
  return (left_note.ttft_seconds ?? Infinity) - (right_note.ttft_seconds ?? Infinity)
}
