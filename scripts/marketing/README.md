# NCSW marketing attribution

Deployed for the Audiofrog installation. Run only for initial provisioning or intentional repair, with the app's authenticated Directus wrapper. The scripts use stable IDs for this installation. They are not part of a site build.

- setup.py adds five private collections and the optional unique orders.marketing_enquiry reference. It seeds four draft links and no costs.
- flows.py provisions two POST-only Directus flows used by public/workshop.js. Reapplying briefly disables the flows. Anonymous visitors cannot read the collections. Inputs are allowlisted and the flow verifies the publication, content approval and linked public example. A visit must belong to the submitting link. Enquiry submissions cannot assign order IDs, sales, status or costs.
- insights.py configures Directus Insights and checks each aggregate. It includes the single installation and excludes spam. Revenue is the sum of both price panels. Unpriced completed orders are counted separately.
- The private Studio on the shop Mac manages copy, distribution, latest metrics, enquiries and order assignment. Pausing a publication retains its history. Social publishing and reporting of platform totals are manual.

Never give an anonymous request the deployment token. A shared post URL is public. Review inbound spam and mark it in Directus. Session counts may include staff or automated traffic.
