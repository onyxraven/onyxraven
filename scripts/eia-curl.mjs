import childProcess from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

export class CurlError extends Error {
  constructor(code, attempts) {
    const reason = code === 28 ? 'timeout' : `exit ${code ?? 'unknown'}`;
    super(`curl ${reason} after ${attempts} attempt${attempts === 1 ? '' : 's'}`);
    this.code = code;
  }
}

function runCurl(url, writeOut, attempt = 1) {
  const key = url.searchParams.get('api_key');
  const env = { ...process.env };
  delete env.EIA_API_KEY;

  const args = ['--disable', '--silent', '--connect-timeout', '15', '--max-time', '90', '--get', `${url.origin}${url.pathname}`];
  if (key) args.push('--data-urlencode', 'api_key@-');
  args.push(
    '--data-urlencode', 'length=120',
    '--data-urlencode', 'sort[0][column]=period',
    '--data-urlencode', 'sort[0][direction]=desc',
    '--write-out', writeOut
  );

  // Match the working curl request while keeping the key off the command line.
  const result = childProcess.spawnSync('curl', args, { input: key ?? '', env, encoding: 'utf8', timeout: 95_000 });
  if (result.status !== 0) throw new CurlError(result.error?.code === 'ETIMEDOUT' ? 28 : result.status, attempt);
  return result.stdout;
}

// Retry only the current series. Each attempt gets a clean output buffer.
export async function requestEiaWithCurl(url, { sleep = delay, random = Math.random } = {}) {
  for (let attempt = 1; ; attempt++) {
    let reason;
    try {
      const response = requestOnce(url, attempt);
      if (attempt >= 3 || ![408, 429, 500, 502, 503, 504].includes(response.status)) return response;
      reason = `HTTP ${response.status}`;
    } catch (error) {
      if (!(error instanceof CurlError) || attempt >= 3 ||
          ![5, 6, 7, 16, 18, 28, 35, 52, 55, 56, 92].includes(error.code)) throw error;
      reason = error.message;
    }
    // Exponential backoff with up to 50% jitter.
    const base = 2000 * 2 ** (attempt - 1);
    const wait = base + Math.floor(random() * base / 2);
    console.warn(`${url.pathname.split('/').at(-1)}: ${reason}, retrying in ${wait / 1000}s`);
    await sleep(wait);
  }
}

function requestOnce(url, attempt) {
  const output = runCurl(url, '\n%{http_code}', attempt);
  if (!/\n[2-5]\d\d$/.test(output)) throw new Error('EIA curl response missing status');
  const status = Number(output.slice(-3));
  if (status >= 300 && status < 400) throw new Error('Unexpected EIA redirect');
  return new Response(output.slice(0, -4) || null, { status });
}

// Local diagnostic only: the effective URL contains the key. Never log it.
export function inspectEiaCurl(url) {
  const output = runCurl(url, '\n%{http_code} %{url_effective}');
  const footer = output.slice(output.lastIndexOf('\n') + 1);
  const match = /^(\d{3}) (https:\/\/\S+)$/.exec(footer);
  if (!match) throw new Error('Missing curl diagnostics');
  return { status: Number(match[1]), effectiveUrl: match[2] };
}
