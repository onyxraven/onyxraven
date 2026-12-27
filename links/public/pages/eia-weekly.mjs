export const EIA_SERIES = [
  {
    id: "PET.WCSSTUS1.W",
    target: "spr",
    scale: 0.001,
    name: "SPR Crude Stocks",
  },
  {
    id: "PET.WCESTUS1.W",
    target: "comm",
    scale: 0.001,
    name: "Commercial Crude Stocks",
  },
  {
    id: "PET.W_EPC0_SAX_YCUOK_MBBL.W",
    target: "cushing",
    scale: 0.001,
    name: "Cushing OK Crude Stocks",
  },
  {
    id: "PET.WGTSTUS1.W",
    target: "gasStocks",
    scale: 0.001,
    name: "Total Motor Gasoline Stocks",
  },
  {
    id: "PET.WDISTUS1.W",
    target: "distStocks",
    scale: 0.001,
    name: "Total Distillate Fuel Stocks",
  },
  {
    id: "PET.WPULEUS3.W",
    target: "refUtil",
    scale: 1,
    name: "Refinery Utilization %",
  },
  {
    id: "PET.WCRNTUS2.W",
    target: "netImports",
    scale: 0.001,
    name: "US Net Crude Imports",
  },
  {
    id: "PET.WCREXUS2.W",
    target: "crudeExp",
    scale: 0.001,
    name: "US Crude Exports (MMb/d)",
  },
  {
    id: "PET.WGFUPUS2.W",
    target: "gasDemand",
    scale: 0.001,
    name: "Gasoline Implied Demand (MMb/d)",
  },
  {
    id: "PET.WDIUPUS2.W",
    target: "distDemand",
    scale: 0.001,
    name: "Distillate Implied Demand (MMb/d)",
  },
  {
    id: "PET.WRPUPUS2.W",
    target: "totDemand",
    scale: 0.001,
    name: "Total Product Supplied (MMb/d)",
  },
  { id: "PET.RWTC.W", target: "wti", scale: 1, name: "WTI Cushing Spot" },
  { id: "PET.RBRTE.W", target: "brent", scale: 1, name: "Brent Spot" },
  {
    id: "PET.EMM_EPMR_PTE_NUS_DPG.W",
    target: "gas.us",
    scale: 1,
    name: "US Regular Gas",
  },
  {
    id: "PET.EMM_EPMR_PTE_R10_DPG.W",
    target: "gas.p1",
    scale: 1,
    name: "PADD 1 Regular Gas",
  },
  {
    id: "PET.EMM_EPMR_PTE_R20_DPG.W",
    target: "gas.p2",
    scale: 1,
    name: "PADD 2 Regular Gas",
  },
  {
    id: "PET.EMM_EPMR_PTE_R30_DPG.W",
    target: "gas.p3",
    scale: 1,
    name: "PADD 3 Regular Gas",
  },
  {
    id: "PET.EMM_EPMR_PTE_R40_DPG.W",
    target: "gas.p4",
    scale: 1,
    name: "PADD 4 Regular Gas",
  },
  {
    id: "PET.EMM_EPMR_PTE_R50_DPG.W",
    target: "gas.p5",
    scale: 1,
    name: "PADD 5 Regular Gas",
  },
  {
    id: "PET.EMM_EPMR_PTE_SCA_DPG.W",
    target: "gas.ca",
    scale: 1,
    name: "California Regular Gas",
  },
  {
    id: "PET.EMD_EPD2D_PTE_NUS_DPG.W",
    target: "diesel.us",
    scale: 1,
    name: "US ULSD Diesel",
  },
  {
    id: "PET.EMD_EPD2D_PTE_R10_DPG.W",
    target: "diesel.p1",
    scale: 1,
    name: "PADD 1 ULSD Diesel",
  },
  {
    id: "PET.EMD_EPD2D_PTE_R20_DPG.W",
    target: "diesel.p2",
    scale: 1,
    name: "PADD 2 ULSD Diesel",
  },
  {
    id: "PET.EMD_EPD2D_PTE_R30_DPG.W",
    target: "diesel.p3",
    scale: 1,
    name: "PADD 3 ULSD Diesel",
  },
  {
    id: "PET.EMD_EPD2D_PTE_R40_DPG.W",
    target: "diesel.p4",
    scale: 1,
    name: "PADD 4 ULSD Diesel",
  },
  {
    id: "PET.EMD_EPD2D_PTE_R50_DPG.W",
    target: "diesel.p5",
    scale: 1,
    name: "PADD 5 ULSD Diesel",
  },
  {
    id: "PET.EMD_EPD2D_PTE_SCA_DPG.W",
    target: "diesel.ca",
    scale: 1,
    name: "California ULSD Diesel",
  },
];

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
  } catch {
    throw new Error(`${id}: request failed`);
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

// Both published and manual snapshots must support every chart and comparison.
export function validateSnapshot(rows) {
  if (!Array.isArray(rows) || rows.length !== 104)
    throw new Error("Expected 104 complete EIA weeks");
  let previous;
  for (const row of rows) {
    const date = new Date(row?.date);
    if (
      date.getUTCDay() !== 5 ||
      date.toISOString().slice(0, 10) !== row.date ||
      (previous && date - previous !== 604_800_000)
    ) throw new Error("Expected consecutive Fridays in EIA snapshot");
    previous = date;
    for (const { target } of EIA_SERIES) {
      const value = target.split(".").reduce((obj, key) => obj?.[key], row);
      if (!Number.isFinite(value))
        throw new Error(`Missing or invalid ${target} on ${row.date}`);
    }
  }
}

export function isStale(rows, now = Date.now()) {
  return now - Date.parse(rows.at(-1).date) >= 15 * 86_400_000;
}
