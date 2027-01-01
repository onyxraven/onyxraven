import { setTimeout as delay } from 'node:timers/promises';
import { CurlError } from './eia-curl.mjs';

export async function fetchSeriesBatch(seriesList, apiKey, request, { sleep = delay, random = Math.random } = {}) {
  const results = [];
  for (const series of seriesList) {
    if (results.length) await sleep(500 + Math.floor(random() * 1000));
    results.push([series, await fetchSeries(series.id, apiKey, undefined, request)]);
  }
  return results;
}

export async function fetchSeries(
  id,
  apiKey,
  baseUrl = "https://api.eia.gov",
  request = fetch,
) {
  const url = new URL(`${baseUrl}/v2/seriesid/${id}`);
  if (apiKey) url.searchParams.set("api_key", apiKey);

  url.searchParams.set("length", "120");
  url.searchParams.set("sort[0][column]", "period");
  url.searchParams.set("sort[0][direction]", "desc");

  let response;
  try {
    response = await request(url, {
      signal: AbortSignal.timeout(30_000),
      redirect: "error",
    });
  } catch (error) {
    // Arbitrary request errors may include a URL with the API key.
    const reason = error instanceof CurlError ? error.message : "request failed";
    throw new Error(`${id}: ${reason}`);
  }
  if (response.status === 403) {
    const body = await response.json().catch(() => undefined);
    const code = body?.error?.code;
    // Only report known codes; upstream errors can echo the request or key.
    const knownCodes = [
      "API_KEY_MISSING",
      "API_KEY_INVALID",
      "API_KEY_DISABLED",
      "API_KEY_UNAUTHORIZED",
      "API_KEY_UNVERIFIED",
    ];
    let detail =
      body === undefined ? "non-JSON response" : "no recognized EIA error code";
    if (knownCodes.includes(code)) detail = code;
    throw new Error(`${id}: HTTP 403 (${detail})`);
  }
  if (!response.ok) throw new Error(`${id}: HTTP ${response.status}`);

  const body = await response.json().catch(() => null);
  const rows = body?.response?.data;
  if (!Array.isArray(rows) || !rows.length)
    throw new Error(`${id}: no EIA data`);
  return rows;
}

export function completeWeeks(seriesRows) {
  const weeks = new Map();
  for (const [{ id, target, scale }, rows] of seriesRows) {
    const seen = new Set();
    for (const { period, value } of rows) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(period))
        throw new Error(`${id}: invalid weekly date`);
      const day = new Date(`${period}T00:00:00Z`);
      if (!Number.isFinite(+day) || day.toISOString().slice(0, 10) !== period) {
        throw new Error(`${id}: invalid weekly date`);
      }
      if (value == null || (typeof value === "string" && !value.trim()))
        continue;
      if (
        !["number", "string"].includes(typeof value) ||
        !Number.isFinite(Number(value))
      ) {
        throw new Error(`${id}: invalid numeric value`);
      }

      // Retail is dated Monday; align it to Friday of the same reporting week.
      day.setUTCDate(day.getUTCDate() + 5 - (day.getUTCDay() || 7));
      const date = day.toISOString().slice(0, 10);
      if (seen.has(date))
        throw new Error(`${id}: duplicate weekly observation`);
      seen.add(date);

      if (!weeks.has(date)) weeks.set(date, { row: { date }, count: 0 });
      const entry = weeks.get(date);
      const [group, field] = target.split(".");
      const scaled = +(Number(value) * scale).toFixed(3);
      if (field) (entry.row[group] ??= {})[field] = scaled;
      else entry.row[group] = scaled;
      entry.count++;
    }
    if (!seen.size) throw new Error(`${id}: no numeric observations`);
  }

  const rows = [...weeks.values()]
    .filter((entry) => entry.count === seriesRows.length)
    .map((entry) => entry.row)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-104);
  if (!rows.length) throw new Error("No complete EIA weeks across all series");
  if (
    rows.some(
      (row, i) =>
        i > 0 &&
        Date.parse(row.date) - Date.parse(rows[i - 1].date) !== 604_800_000,
    )
  ) {
    throw new Error("EIA snapshot would contain gaps in weekly history");
  }
  return rows;
}
