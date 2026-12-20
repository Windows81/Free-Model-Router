// Converted from TypeScript to plain JS (types erased).
/** Tracks which API keys have actually worked, so a proven key leads the retry chain. */
const working_keys = new Set();
const failed_keys = new Set();
export const mark_key_success = (apiKey) => {
    if (!apiKey)
        return;
    failed_keys.delete(apiKey);
    working_keys.add(apiKey);
};
export const mark_key_failure = (apiKey) => {
    if (!apiKey)
        return;
    working_keys.delete(apiKey);
    failed_keys.add(apiKey);
};
export const is_key_working = (apiKey) => typeof apiKey === "string" && working_keys.has(apiKey);
const shuffled = (values) => {
    const result = [...values];
    for (let index = result.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(Math.random() * (index + 1));
        [result[index], result[swap]] = [result[swap], result[index]];
    }
    return result;
};
/** Working keys lead, untested keys follow, and keys that failed come last. */
export const order_keys_by_health = (keys) => {
    const working = [];
    const untested = [];
    const failed = [];
    for (const key of keys) {
        if (key && working_keys.has(key))
            working.push(key);
        else if (key && failed_keys.has(key))
            failed.push(key);
        else
            untested.push(key);
    }
    return [...shuffled(working), ...shuffled(untested), ...shuffled(failed)];
};
