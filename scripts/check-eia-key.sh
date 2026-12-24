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

EIA_API_KEY="$key" exec node scripts/check-eia-key.mjs "$@"
