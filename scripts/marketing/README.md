# NCSW marketing attribution

Deployed for the Audiofrog installation. Run only for initial provisioning or intentional repair, with the app's authenticated Directus wrapper. The scripts use stable IDs for this installation. They are not part of a site build.

- setup.py adds five private collections and the optional unique orders.marketing_enquiry reference. It seeds four draft links and no costs.
- flows.py provisions two POST-only Directus flows used by public/workshop.js. Reapplying briefly disables the flows. Anonymous visitors cannot read the collections. Inputs are allowlisted and the flow verifies the publication, content approval and linked public example. A visit must belong to the submitting link. Enquiry submissions cannot assign order IDs, sales, status or costs.
- insights.py configures Directus Insights and checks each aggregate. It includes the single installation and excludes spam. Revenue is the sum of both price panels. Unpriced completed orders are counted separately.
- The private Studio on the shop Mac manages copy, distribution, latest metrics, enquiries and order assignment. Pausing a publication retains its history. Social publishing and reporting of platform totals are manual.

Never give an anonymous request the deployment token. A shared post URL is public. Review inbound spam and mark it in Directus. Session counts may include staff or automated traffic.

## Platform importer on macOS

Run analytics_fields.py once to provision private metadata. Run schedule.py with the intended Node 22+ on PATH to build the Keychain helper and install the daily 06:15 per-user LaunchAgent. The worker needs the mounted project and the signed-in user. Configure read access at http://127.0.0.1:4189/studio/accounts.html. Credentials are held by the local Keychain helper. No platform secrets are stored in Directus or the repository.

Run node import.mjs for a manual scan, or node --test analytics.test.mjs for offline tests. Only published URLs are queried. Costs are independent manual readings. Retain the newest known value for each field. TikTok Display does not report watch time. Metric definitions differ. To disable scheduling run launchctl bootout gui/$(id -u)/com.ncsw.workshop.analytics and remove the matching plist in ~/Library/LaunchAgents.

## NCSW Instagram

Run `python3 scripts/marketing/account_metrics.py` from the app directory for initial Directus provisioning. The private social_account_metrics collection holds one observation per Instagram asset and workshop date (America/New_York). Profile counts are current at observation time. Engagement totals request the previous 24 hours. A repeat sync replaces that day's observation. These windows may overlap after manual runs or daylight saving changes. Do not add reach across windows or assign account totals to one job.

In Meta for Developers choose NCSW Workshop Studio → Instagram API → Unified Login → NCSW Instagram Insights. Use the Instagram account asset with instagram_basic and instagram_manage_insights. Generate a system-user token for the approved northcoastsoundworks tester and enter it in Studio → Analytics connections → Instagram Reels. Reconnect there if access is revoked. Secrets belong only in Keychain. The worker reads the account even before the first Reel. For an individual installation save the real Reel URL in Distribute and mark it published. The worker matches the permalink before it records cumulative video statistics.
