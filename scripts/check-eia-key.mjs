import { get } from 'node:https';
import { Readable } from 'node:stream';
import { inspectEiaCurl, requestEiaWithCurl } from './eia-curl.mjs';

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

const details = process.argv.includes('--details');
const userAgent = { 'User-Agent': 'onyxraven-eia-refresh/1.0' };

function redact(value) {
  return value.replaceAll(key, '[redacted]')
    .replaceAll(encodeURIComponent(key), '[redacted]')
    .replace(/api_key=[^\s&"'<>]+/gi, 'api_key=[redacted]')
    .replace(/\p{Cc}/gu, character => character === '\n' || character === '\t' ? character : ' ');
}

if (details) {
  const proxyVars = Object.keys(process.env).filter(name =>
    /^(https?_proxy|all_proxy|no_proxy|node_use_env_proxy)$/i.test(name) && process.env[name]);
  console.log(`Node ${process.version}; proxy variables set: ${proxyVars.join(', ') || 'none'}`);
}
const fetchOptions = () => ({ redirect: 'manual', signal: AbortSignal.timeout(15_000) });
const minimal = new URL(url);
minimal.searchParams.delete('sort[0][column]');
minimal.searchParams.delete('sort[0][direction]');
const literal = new URL(`${minimal.href}&sort[0][column]=period&sort[0][direction]=desc`);
const keyOnly = new URL(minimal);
keyOnly.searchParams.delete('length');

const curlProbe = ['curl (used by Actions)', () => requestEiaWithCurl(keyOnly)];
const queryProbes = [
  ['Encoded sort brackets (original)', () => fetch(url, fetchOptions())],
  ['Literal sort brackets (like curl)', () => fetch(literal, fetchOptions())],
  ['Key and length only', () => fetch(minimal, fetchOptions())],
  ['Key only', () => fetch(keyOnly, fetchOptions())]
];
const transportProbes = [
  ['Node fetch (default)', () => fetch(url, fetchOptions())],
  ['Node fetch (named User-Agent)', () => fetch(url, { ...fetchOptions(), headers: userAgent })],
  ['Node HTTPS (named User-Agent)', () => new Promise((resolve, reject) => {
    const req = get(url, { headers: userAgent, signal: AbortSignal.timeout(15_000) }, res => {
      resolve({
        status: res.statusCode,
        headers: new Headers(res.headers),
        text: () => new Response(Readable.toWeb(res)).text()
      });
    });
    req.on('error', reject);
  })],
  curlProbe
];
let probes = transportProbes;
if (process.argv.includes('--curl')) probes = [curlProbe];
else if (process.argv.includes('--compare-query')) probes = queryProbes;
else if (process.argv.includes('--compare-exact-url')) {
  try {
    const { status, effectiveUrl } = inspectEiaCurl(keyOnly);
    const effective = new URL(effectiveUrl);
    if (effective.origin !== url.origin || effective.pathname !== url.pathname ||
        effective.searchParams.get('api_key') !== key) {
      throw new Error('Unexpected curl request URL');
    }
    const request = new Request(effectiveUrl, fetchOptions());
    const sameKeyEncoding = effective.search.split('&')[0] === keyOnly.search;
    console.log(`curl: HTTP ${status}`);
    console.log(`Node key encoding already matches curl: ${sameKeyEncoding ? 'yes' : 'no'}`);
    console.log(`Node kept curl URL byte-for-byte: ${request.url === effectiveUrl ? 'yes' : 'no'}`);
    probes = [['Node fetch (curl URL)', () => fetch(request)]];
  } catch {
    console.error('Could not compare curl and Node request URLs.');
    process.exit(1);
  }
}

let succeeded = false;
for (const [label, request] of probes) {
  try {
    const response = await request();
    const text = await response.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      // A gateway can return an HTML or plain-text error instead of EIA JSON.
    }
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
    if (details && response.status >= 400) {
      for (const name of ['content-type', 'server', 'via', 'x-cache', 'cf-ray', 'x-amzn-errortype']) {
        const value = response.headers.get(name);
        if (value) console.log(`  ${name}: ${redact(value)}`);
      }
      if (text) console.log(`  Body excerpt:\n${redact(text).slice(0, 2000)}`);
    }
  } catch {
    console.log(`${label}: request failed (network error or timeout)`);
  }
}
if (!succeeded) process.exitCode = 1;
