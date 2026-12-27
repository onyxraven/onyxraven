import { readFile, writeFile } from 'node:fs/promises';
import { completeWeeks, fetchSeries } from './eia-series.mjs';
import { EIA_SERIES, validateSnapshot, isStale } from '../links/public/pages/eia-weekly.mjs';
import { requestEiaWithCurl } from './eia-curl.mjs';

const apiKey = process.env.EIA_API_KEY?.trim();
if (!apiKey) throw new Error('Set the EIA_API_KEY Actions secret before refreshing');

const seriesRows = [];
for (const series of EIA_SERIES) {
  seriesRows.push([series, await fetchSeries(series.id, apiKey, undefined, requestEiaWithCurl)]);
}
const rows = completeWeeks(seriesRows);
validateSnapshot(rows);
if (isStale(rows)) throw new Error(`Latest complete EIA week is stale: ${rows.at(-1).date}`);
const snapshot = new URL('../links/public/pages/eia-weekly.json', import.meta.url);
const previous = JSON.parse(await readFile(snapshot, 'utf8'));
if (previous.length && (rows.length < previous.length || rows.at(-1).date < previous.at(-1).date)) {
  throw new Error('EIA snapshot would lose published history; leaving it untouched');
}

// One observation per line keeps weekly diffs readable.
await writeFile(snapshot, `[\n${rows.map(row => `  ${JSON.stringify(row)}`).join(',\n')}\n]\n`);
console.log(`Fetched ${rows.length} complete EIA weeks through ${rows.at(-1).date}`);
