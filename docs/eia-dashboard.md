# EIA dashboard publishing

The dashboard reads `links/public/pages/eia-weekly.json` on page load.
**Data & Updates → Reload published data** checks that file again.
Visitors need no API key. A failed reload leaves the current charts in place.

## Automated updates

Store an [EIA API key](https://www.eia.gov/opendata/register.php) as the
`EIA_API_KEY` repository Actions secret. The refresh job needs permission to
push the snapshot to `main`. The Pages deployment uses the existing
`github-pages` environment.

**Refresh EIA dashboard data** is scheduled daily at 21:37 UTC. It aligns
Monday retail reports with Friday stocks and weekly spot prices. Only weeks
with all 27 series are included. The job checks for 104 consecutive Fridays,
rejects data older than the previous snapshot or aged 15 days or more, and
runs the tests before committing. API and validation failures leave the
published file untouched.

When the data changes, the job commits just the JSON to `main` and calls
the Pages workflow directly. A scheduled run with no changes skips deployment.
A concurrent push to `main` can cause a refresh push to fail safely. Rerun
**Refresh EIA dashboard data** on `main` to retry. Manual runs redeploy even
if the data is unchanged. If only deployment failed, **Deploy content to Pages**
can also publish the current `main` without an EIA request.

## Local checks

Only the dashboard, public EIA series code, and numeric snapshot are served
from `links/public/pages/`. The fetch script is in `scripts/`, and the key is
only passed to its Actions step. Serve `links/public/` over HTTP for a local
preview; the browser loads a JavaScript module and a JSON asset.

The workflow allows 30 minutes for the refresh. Each curl request has a
90-second limit. The job pauses a random 0.5–1.5 seconds between series.
Transient network failures and selected HTTP errors retry only the affected
series after 2–3 seconds, then 4–6 seconds. HTTP 403 fails immediately.
To test the same request locally
with Node and curl installed, run `./scripts/check-eia-key.sh --curl`.
The prompt does not echo your key, and the check does not update the snapshot.

If EIA returns HTTP 403, check the parenthesized detail in the fetch step's
log. A recognized `API_KEY_*` code is the gateway's reported reason. A
non-JSON response or an unrecognized code does not establish a key problem.
Share the status and code, not the API key or full request URL.

Run the fetch/validation tests with `node --test scripts/refresh-eia.test.mjs`.
