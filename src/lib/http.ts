/** Small fetch wrapper: timeout, a real User-Agent (Kamino rejects default ones), retry on 429/5xx. */

export class HttpError extends Error {
  constructor(
    public status: number,
    public url: string,
    public body: string,
  ) {
    super(`HTTP ${status} for ${redact(url)}: ${body.slice(0, 160)}`);
  }
}

/** Never put a key into an error message or a log. */
export function redact(url: string): string {
  return url.replace(/(api[-_]?key=)[^&]+/gi, "$1***");
}

const UA = "jiguck/0.1 (+https://github.com/webski101/Jiguck)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface FetchOpts {
  headers?: Record<string, string>;
  retries?: number;
  timeoutMs?: number;
  /** Statuses that are an answer, not a failure (e.g. 400 "no route"). Returned as HttpError without retry. */
  noRetryStatuses?: number[];
}

export async function getJson<T>(url: string, opts: FetchOpts = {}): Promise<T> {
  const retries = opts.retries ?? 3;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": UA, accept: "application/json", ...opts.headers },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      });
      if (res.ok) return (await res.json()) as T;
      const body = await res.text();
      const err = new HttpError(res.status, url, body);
      if (opts.noRetryStatuses?.includes(res.status)) throw err;
      if (res.status === 429 || res.status >= 500) {
        lastErr = err;
        const retryAfter = Number(res.headers.get("retry-after"));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1500 * 2 ** attempt);
        continue;
      }
      throw err;
    } catch (e) {
      if (e instanceof HttpError) {
        if (e.status === 429 || e.status >= 500) {
          lastErr = e;
          if (attempt < retries) continue;
        }
        throw e;
      }
      lastErr = e; // network error or timeout
      if (attempt < retries) await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function postJson<T>(url: string, body: unknown, opts: FetchOpts = {}): Promise<T> {
  const retries = opts.retries ?? 3;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "user-agent": UA, "content-type": "application/json", ...opts.headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      });
      if (res.ok) return (await res.json()) as T;
      const text = await res.text();
      lastErr = new HttpError(res.status, url, text);
      if (res.status === 429 || res.status >= 500) {
        await sleep(2000 * 2 ** attempt);
        continue;
      }
      throw lastErr;
    } catch (e) {
      if (e instanceof HttpError && e.status < 500 && e.status !== 429) throw e;
      lastErr = e;
      if (attempt < retries) await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export { sleep };
