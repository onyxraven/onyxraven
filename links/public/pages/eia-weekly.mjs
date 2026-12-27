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
