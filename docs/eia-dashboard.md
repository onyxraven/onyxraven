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
snapshot. Until the first data PR is merged, the page shows a baseline labeled
illustrative.

Only the dashboard, public EIA series code, and numeric snapshot are served
from `links/public/pages/`. The fetch script is in `scripts/`, and the key is
only passed to its Actions step. Serve `links/public/` over HTTP for a local
preview; the browser loads a JavaScript module and a JSON asset.

Run the fetch/validation tests with `node --test scripts/refresh-eia.test.mjs`.
