#!/usr/bin/env bash
set +x
set -eu

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
if [[ ! -t 0 ]]; then
  echo 'Run this script in a terminal.' >&2
  exit 1
fi

printf 'EIA API key: ' >&2
IFS= read -rs key
printf '\n' >&2

EIA_API_KEY="$key" node --input-type=module - <<'JS'
import { fetchSeries } from './links/public/pages/eia-weekly.mjs';

const key = process.env.EIA_API_KEY?.trim();
if (!key) {
  console.error('No key entered.');
  process.exit(1);
}

try {
  const rows = await fetchSeries('PET.WCSSTUS1.W', key);
  console.log(`OK: EIA returned ${rows.length} observations.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
JS
