// One JSON file of a brand's Pages for the build scripts (feed-index.ts, criteria-etfs.ts). A read that fails once (a timeout, a 5xx,
// a half deployed page) would drop the brand from the published files until the next push to the hub, so it is repeated
const TIMEOUT_MS = 30000;
/** Pauses before the second and the third read */
export const RETRY_PAUSES_MS = [2000, 8000];

/** The parsed file, or null when every read failed or gave a foreign shape (`parse` returned null) */
export async function fetchFeed<T>(url: string, parse: (json: unknown) => T | null, pauses: readonly number[] = RETRY_PAUSES_MS): Promise<T | null> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      const parsed = res.ok ? parse(await res.json()) : null;
      if (parsed !== null) return parsed;
    } catch { /* a network error or broken JSON is a failed read too */ }
    if (attempt >= pauses.length) return null;
    await new Promise((resolve) => setTimeout(resolve, pauses[attempt]));
  }
}
