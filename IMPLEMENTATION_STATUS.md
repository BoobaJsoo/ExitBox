# ExitBox implementation status

## Implemented

- Next.js application, PostgreSQL migrations, seeded bilingual catalog and isolated demo data.
- Chinese-first account, seller, marketplace, planner, checkout, order and operations routes.
- Versioned individual quotes, mixed applications, appointment capacity, temporary custody, inspections, final agreement and acquisition confirmation, inventory admission, movements, QR labels and bilingual listing publication.
- Atomic stock reservations, advance collection, manual delivery pricing, offline payment evidence and verification, cancellation, pre-handover refunds, after-sales review and manual settlement.
- Consignment expiry queue, in-app notices, seller-authorized renewal, disposition and manual guaranteed buyback.
- GLM provider, feature switches, usage and corrections, server-validated dorm recommendations and inventory-only fallback.
- Source records, research isolation, authenticated image access, administrative role checks and audit history.

## Verification and decisions

The core business flows run against PostgreSQL 16 with serializable transactions and unique reservation and financial keys. The seed and deployment checks use isolated local databases. The application uses original CSS, static bilingual dictionaries, and bcrypt-backed opaque database sessions. Demo credentials are usable only when demo mode is enabled.

The workspace originally had no Git repository and no Node or PostgreSQL binaries on PATH. Git is initialized and local verification uses portable Node and PostgreSQL binaries. The existing AI configuration and supplied dataset files remain in place.

The production build, four database migrations, 15 Vitest checks and six Playwright checks passed. The classroom preview is running at `http://127.0.0.1:3100`. Sellers select a category and enter the item type as free text. Operations queues use action tables, and the warehouse and listing pages serve distinct physical and storefront tasks. The demo seed has 32 illustrated fixtures. The market reference view reads the editable Excel workbook, and AI errors identify the service or configuration failure. See [TEST_REPORT.md](TEST_REPORT.md) for coverage and [README.md](README.md) for startup and demo credentials.

## Remaining release work

- Verify the live Zhipu endpoint using an authorized test account. Current verification covers validated mocked replies and fallback behavior.
- Configure a recurring invocation of `npm run ops:deadlines`; the application also exposes a manual queue refresh.
- Finalize campus service permissions, permitted addresses, inspection standards, receipts and consent procedures, cancellation and after-sales terms, storage liability and retention.
- Extend operations for partial refunds and post-fulfillment stock returns. The current after-sales workflow records issues and blocks unsettled payouts until an administrator resolves the case.
- Configure HTTPS, trusted proxy headers, monitoring, private durable image storage and backup/recovery. Replace placeholder demo images with actual photographs for real listings.

## Team pilot update

- Checkout shows appointment times for the selected method, a single campus pickup point for collection, and a delivery address only for campus delivery. The cart shows thumbnails and submits only selected items.
- New consignments carry versioned terms accepted before submission. The first publication starts the 180-day period. At expiry, qualifying unsold stock is converted at 40% of the accepted final quote. The job respects active buyer reservations and records payment due until an admin verifies the offline payment.
- Quick Exit has a separate seller list and staff queue. A clearance row is quoted and bought as a single lot. The seller can withdraw it before pickup booking or cancel a booking first. Intake requires exact count and matching items.
- Deployment configuration provides database-backed private images and an authenticated daily deadline job. Public release depends on the chosen GitHub repository, hosting authorization, and a separate hosted PostgreSQL database. See [DEPLOYMENT.md](DEPLOYMENT.md).
