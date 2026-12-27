# EIA dashboard publishing

1. Get an [EIA API key](https://www.eia.gov/opendata/register.php). In this
   repository, go to **Settings → Secrets and variables → Actions** and add
   the repository secret `EIA_API_KEY`.
2. Under **Settings → Actions → General → Workflow permissions**, enable
   **Allow GitHub Actions to create and approve pull requests**. The workflow
   creates PRs but does not approve or merge them.
3. Once the workflow is on `main`, run **Refresh EIA dashboard data** from the
   Actions tab to test it. Review and merge the resulting data PR to publish
   it through the existing GitHub Pages workflow.

The workflow runs daily at 21:37 UTC because petroleum stocks, spot prices,
and retail prices are weekly but do not all arrive on the same day. It opens
or updates one PR when the snapshot differs from `main`; otherwise there is
no new PR. Each observation is grouped by week ending Friday, and a week
is only included once all series report. API failures do not overwrite the
snapshot. The refresh requires 104 consecutive Fridays across all 27 feeds
and runs the tests before opening a PR. It fails if the newest complete week
is at least 15 days old. The page flags stale snapshots and reports unavailable
or malformed data. Dashed comparisons use observations 52 weeks earlier.
The SPR reference levels, crude cover and crack spread estimates are scenarios
or calculations. They are separate from the reported stock and price series.

Only the dashboard, public EIA series code, and numeric snapshot are served
from `links/public/pages/`. The fetch script is in `scripts/`, and the key is
only passed to its Actions step. Serve `links/public/` over HTTP for a local
preview; the browser loads a JavaScript module and a JSON asset.

The workflow uses curl for EIA requests. To test the same request locally
with Node and curl installed, run `./scripts/check-eia-key.sh --curl`.
The prompt does not echo your key, and the check does not update the snapshot.

If EIA returns HTTP 403, check the parenthesized detail in the fetch step's
log. A recognized `API_KEY_*` code is the gateway's reported reason. A
non-JSON response or an unrecognized code does not establish a key problem.
Share the status and code, not the API key or full request URL.

Run the fetch/validation tests with `node --test scripts/refresh-eia.test.mjs`.
