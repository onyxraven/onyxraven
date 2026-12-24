import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { test } from 'node:test';
import { EIA_SERIES, completeWeeks, fetchSeries } from '../links/public/pages/eia-weekly.mjs';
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
  assert.equal(url.search, '?api_key=test-secret');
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
