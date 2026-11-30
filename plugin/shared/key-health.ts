/** Tracks which API keys have actually worked, so a proven key leads the retry chain. */
const working_keys = new Set<string>()
const failed_keys = new Set<string>()

export const mark_key_success = (apiKey: string | undefined): void => {
  if (!apiKey) return
  failed_keys.delete(apiKey)
  working_keys.add(apiKey)
}

export const mark_key_failure = (apiKey: string | undefined): void => {
  if (!apiKey) return
  working_keys.delete(apiKey)
  failed_keys.add(apiKey)
}

export const is_key_working = (apiKey: string | undefined): boolean =>
  typeof apiKey === "string" && working_keys.has(apiKey)

const shuffled = <T>(values: readonly T[]): T[] => {
  const result = [...values]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[swap]] = [result[swap], result[index]]
  }
  return result
}

/** Working keys lead, untested keys follow, and keys that failed come last. */
export const order_keys_by_health = (keys: readonly (string | undefined)[]): (string | undefined)[] => {
  const working: string[] = []
  const untested: (string | undefined)[] = []
  const failed: string[] = []
  for (const key of keys) {
    if (key && working_keys.has(key)) working.push(key)
    else if (key && failed_keys.has(key)) failed.push(key)
    else untested.push(key)
  }
  return [...shuffled(working), ...shuffled(untested), ...shuffled(failed)]
}
