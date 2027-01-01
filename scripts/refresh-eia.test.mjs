import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { test } from 'node:test';
import { completeWeeks, fetchSeries, fetchSeriesBatch } from './eia-series.mjs';
import { EIA_SERIES, validateSnapshot, isStale } from '../links/public/pages/eia-weekly.mjs';
import { requestEiaWithCurl } from './eia-curl.mjs';

const stocks = EIA_SERIES.find(series => series.target === 'comm');
const retail = EIA_SERIES.find(series => series.target === 'gas.us');

test('aligns retail with Friday, scales stocks, and omits incomplete weeks', () => {
  const stockRows = [{ period: '2026-12-18', value: '420001' }, { period: '2026-12-11', value: '419000' }];
  const retailRows = [
    { period: '2026-12-21', value: '3.30' },
    { period: '2026-12-14', value: null },
    { period: '2026-12-07', value: '3.20' }
  ];
  const expected = [{ date: '2026-12-11', comm: 419, gas: { us: 3.2 } }];
  assert.deepEqual(completeWeeks([[stocks, stockRows], [retail, retailRows]]), expected);
  assert.deepEqual(completeWeeks([[stocks, stockRows.toReversed()], [retail, retailRows.toReversed()]]), expected);
});

test('rejects malformed observations and gaps rather than inventing data', () => {
  assert.throws(() => completeWeeks([[stocks, [{ period: '2026-02-30', value: '1000' }]]]), /invalid weekly date/);
  assert.throws(() => completeWeeks([[stocks, [{ period: '2026-12-11', value: '1000junk' }]]]), /invalid numeric/);
  assert.throws(() => completeWeeks([[stocks, [
    { period: '2026-12-11', value: '1000' }, { period: '2026-12-25', value: '1000' }
  ]]]), /gaps/);
});

test('does not surface a secret-bearing URL on request failures', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async url => {
    throw new Error(String(url));
  });
  await assert.rejects(fetchSeries(stocks.id, 'test-secret'), { message: `${stocks.id}: request failed` });
  assert.equal(fetchMock.mock.callCount(), 1);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url.searchParams.get('api_key'), 'test-secret');
  assert.equal(url.searchParams.get('length'), '120');
  assert.equal(url.searchParams.get('sort[0][column]'), 'period');
  assert.equal(url.searchParams.get('sort[0][direction]'), 'desc');
  assert.equal(options.redirect, 'error');
});

test('curl sends the key only on stdin and keeps literal sort brackets', async t => {
  const mock = t.mock.method(childProcess, 'spawnSync', () => ({
    status: 0,
    stdout: '{"response":{"data":[{"value":"42"}]}}\n200'
  }));
  const rows = await fetchSeries(stocks.id, 'test-secret', undefined, requestEiaWithCurl);
  assert.deepEqual(rows, [{ value: '42' }]);
  const [command, args, options] = mock.mock.calls[0].arguments;
  assert.equal(command, 'curl');
  assert.ok(args.includes('sort[0][column]=period'));
  assert.ok(args.includes('api_key@-'));
  assert.ok(args.every(arg => !arg.includes('test-secret')));
  assert.equal(options.input, 'test-secret');
  assert.equal(options.env.EIA_API_KEY, undefined);
});

test('reports known 403 codes without echoing upstream messages or unknown codes', async t => {
  const known = { error: { code: 'API_KEY_UNAUTHORIZED', message: 'test-secret' } };
  const unknown = { error: { code: 'test-secret' } };
  const cases = [
    [Response.json(known, { status: 403 }), 'API_KEY_UNAUTHORIZED'],
    [Response.json(unknown, { status: 403 }), 'no recognized EIA error code'],
    [new Response('<html>test-secret</html>', { status: 403 }), 'non-JSON response']
  ];
  const fetchMock = t.mock.method(globalThis, 'fetch');
  for (const [response, detail] of cases) {
    fetchMock.mock.mockImplementationOnce(async () => response);
    await assert.rejects(fetchSeries(stocks.id, 'test-secret'), {
      message: `${stocks.id}: HTTP 403 (${detail})`
    });
  }
});


const snapshot = JSON.parse(await readFile(new URL('../links/public/pages/eia-weekly.json', import.meta.url)));

test('all 27 feeds round-trip the dashboard snapshot and roll forward one week', () => {
  validateSnapshot(snapshot);
  assert.equal(EIA_SERIES.length, 27);
  const next = new Date(snapshot.at(-1).date);
  next.setUTCDate(next.getUTCDate() + 7);
  const updated = [...snapshot, { ...snapshot.at(-1), date: next.toISOString().slice(0, 10) }];
  const feeds = EIA_SERIES.map(series => [series, updated.map(row => {
    const [key, region] = series.target.split('.');
    const day = new Date(row.date);
    if (region) day.setUTCDate(day.getUTCDate() - 4);
    const value = region ? row[key][region] : row[key];
    return { period: day.toISOString().slice(0, 10), value: String(value / series.scale) };
  }).reverse()]);
  assert.deepEqual(completeWeeks(feeds), updated.slice(1));
  feeds[0][1].shift();
  assert.deepEqual(completeWeeks(feeds), snapshot);
});

test('rejects truncated, misaligned and incomplete snapshots and detects stale data', () => {
  assert.throws(() => validateSnapshot(snapshot.slice(1)), /104/);
  const rows = structuredClone(snapshot);
  rows[1].date = rows[0].date;
  assert.throws(() => validateSnapshot(rows), /Fridays/);
  rows[1].date = snapshot[1].date;
  delete rows[1].diesel.ca;
  assert.throws(() => validateSnapshot(rows), /diesel.ca/);
  const last = Date.parse(snapshot.at(-1).date);
  assert.equal(isStale(snapshot, last + 14 * 86400000), false);
  assert.equal(isStale(snapshot, last + 15 * 86400000), true);
});

test('retries a curl timeout and HTTP 503 for the affected series only', async t => {
  const responses = [
    { status: 28, stderr: 'test-secret' },
    { status: 0, stdout: 'unavailable\n503' },
    { status: 0, stdout: '{"response":{"data":[{"value":"42"}]}}\n200' }
  ];
  const mock = t.mock.method(childProcess, 'spawnSync', () => responses.shift());
  const delays = [];
  const request = url => requestEiaWithCurl(url, { sleep: ms => delays.push(ms), random: () => 0.5 });
  const rows = await fetchSeries(stocks.id, 'test-secret', undefined, request);
  assert.deepEqual(rows, [{ value: '42' }]);
  assert.deepEqual(delays, [2500, 5000]);
  assert.equal(mock.mock.callCount(), 3);
});

test('bounds retries, reports safe timeout details and fails fast on 403', async t => {
  const mock = t.mock.method(childProcess, 'spawnSync', () => ({ status: 28, stderr: 'test-secret' }));
  const request = url => requestEiaWithCurl(url, { sleep: () => {} });
  await assert.rejects(fetchSeries(stocks.id, 'test-secret', undefined, request),
    { message: `${stocks.id}: curl timeout after 3 attempts` });
  assert.equal(mock.mock.callCount(), 3);
  mock.mock.mockImplementation(() => ({ status: 0, stdout: '{}\n403' }));
  await assert.rejects(fetchSeries(stocks.id, 'test-secret', undefined, request), /HTTP 403/);
  assert.equal(mock.mock.callCount(), 4);
});

test('paces consecutive series with independent jitter and no initial or final wait', async () => {
  const events = [];
  const samples = [0, 0.9999];
  const series = EIA_SERIES.slice(0, 3);
  const request = async url => {
    events.push(url.pathname.split('/').at(-1));
    return Response.json({ response: { data: [{ value: '42' }] } });
  };
  await fetchSeriesBatch(series, 'test-secret', request, {
    sleep: ms => events.push(ms),
    random: () => samples.shift()
  });
  assert.deepEqual(events, [series[0].id, 500, series[1].id, 1499, series[2].id]);
});
