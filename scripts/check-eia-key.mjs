import { get } from 'node:https';
import { Readable } from 'node:stream';

const key = process.env.EIA_API_KEY?.trim();
if (!key) {
  console.error('Use ./scripts/check-eia-key.sh to enter your key privately.');
  process.exit(1);
}

const url = new URL('https://api.eia.gov/v2/seriesid/PET.WCSSTUS1.W');
url.searchParams.set('api_key', key);
url.searchParams.set('length', '120');
url.searchParams.set('sort[0][column]', 'period');
url.searchParams.set('sort[0][direction]', 'desc');

const userAgent = { 'User-Agent': 'onyxraven-eia-refresh/1.0' };
const fetchOptions = () => ({ redirect: 'manual', signal: AbortSignal.timeout(15_000) });
const probes = [
  ['Node fetch (default)', () => fetch(url, fetchOptions())],
  ['Node fetch (named User-Agent)', () => fetch(url, { ...fetchOptions(), headers: userAgent })],
  ['Node HTTPS (named User-Agent)', () => new Promise((resolve, reject) => {
    const req = get(url, { headers: userAgent, signal: AbortSignal.timeout(15_000) }, res => {
      resolve({ status: res.statusCode, json: () => new Response(Readable.toWeb(res)).json() });
    });
    req.on('error', reject);
  })]
];

let succeeded = false;
for (const [label, request] of probes) {
  try {
    const response = await request();
    const body = await response.json().catch(() => undefined);
    const rows = body?.response?.data;
    let detail = body === undefined ? 'non-JSON response' : 'JSON without observations';
    if (Array.isArray(rows) && response.status === 200) {
      detail = `${rows.length} observations`;
      succeeded ||= rows.length > 0;
    }
    const code = body?.error?.code;
    if ([
      'API_KEY_MISSING', 'API_KEY_INVALID', 'API_KEY_DISABLED',
      'API_KEY_UNAUTHORIZED', 'API_KEY_UNVERIFIED', 'OVER_RATE_LIMIT'
    ].includes(code)) detail = code;
    console.log(`${label}: HTTP ${response.status} (${detail})`);
  } catch {
    console.log(`${label}: request failed (network error or timeout)`);
  }
}
if (!succeeded) process.exitCode = 1;
