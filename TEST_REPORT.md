# ExitBox verification

## GitHub Pages classroom edition

- The 30 product condition labels are checked against the Chinese labels in the server-backed edition after repairing the catalog export encoding.
- The [classroom site](https://boobajsoo.github.io/ExitBox/) opened in the user's ordinary Edge window over a direct connection. GitHub Pages publishes the static site from `main` → `/docs`.
- A 390-pixel Edge test ran against the published URL. The test covered all 30 product cards, a sample photo, search, the original demo login, cart selection, collection versus delivery fields, one-hour appointment slots, order persistence, consignment terms and operations review in the same browser.
- JavaScript syntax checks, 17 server-edition tests, its production build and TypeScript passed. The classroom website keeps login and trial records in each browser and simulates review and checkout.

## Hosted classroom trial

- Production demo seeding created 30 available listings, a fulfilled sample order, a sample pending consignment, appointment slots and four demo accounts. Only synthetic fixtures were transferred.
- A fresh Edge session verified that all 30 public listings have distinct, reachable WebP photos. Browser sign-in passed for buyer, seller, staff and demo administrator. The buyer opened the sample order, added an item to the cart, selected an appointment date and reached the time-slot selector. The temporary cart item was removed without placing an order.
- Type checking, the production build and 17 tests passed. The scheduled run and a newly fulfilled order on the hosted site remain to be verified.

## First hosted release

- Vercel built and deployed commit `dd2f5d8` to [exitbox.vercel.app](https://exitbox.vercel.app). All five Prisma migrations and the initial catalog seed completed on a separate Neon PostgreSQL database.
- An unauthenticated Edge session opened the homepage, marketplace, sign-in and selling pages. A 390-pixel browser viewport verified the homepage fits the screen. The production administrator signed in and opened the database-backed operations page.
- The production dependency audit reported zero vulnerabilities. The scheduled run, image upload and a complete purchase on the hosted site remain to be verified. The initial release was uploaded from the committed source. Automatic deployment from GitHub is pending the Vercel Git integration.

## Storefront and mobile design update

- TypeScript and the production build passed, alongside 17 Vitest and eight Edge tests.
- The seller flow starts with choosing a service; the clearance and consignment forms render only for their selected service.
- Checkout tests cover date-before-time selection, checkout-hour boundaries, delivery-specific options, and removal of the arrival-date field.
- The classic warm design is the sole storefront theme. Edge verified the 320-pixel seller selector and the 390-pixel checkout without page-level horizontal overflow. A previous Studio cookie no longer affects the storefront.
- The preview was verified locally. Public mobile access depends on deploying the same app to its hosted URL.

## 10 December workflow update

- TypeScript, the production build and the five PostgreSQL migrations passed.
- 17 Vitest tests passed, including the first-publication clock, reservations that delay buyout, idempotent 40% payout, withdrawal, and home-pickup quantity verification.
- Seven Edge tests passed on the production build in PostgreSQL image mode. They cover cart thumbnails and selection, delivery-specific slots, the seller terms dialog, admin redirect, clearance review and withdrawal, and private media.
- The deployment configuration has been prepared locally. Hosted sign-in, database connectivity and the scheduled deadline job still require a first deployment and hosted verification.

Tests ran locally on Windows with Node.js 22.22, PostgreSQL 16.11 and Microsoft Edge. The PostgreSQL integration tests used a dedicated `exitbox_test` database. Browser tests exercised the seeded demo through the normal application routes. No actual payments occurred.

## Verified

- Four migrations applied, including the free-text item type migration. The preview retained all 32 previous items with their bilingual type names and all 30 published listings. All 32 seeded photo files matched their corresponding demo product assets.
- The production build and TypeScript check completed successfully. The final build returned HTTP 200 and rendered Chinese by default on desktop (1,440 pixels) and mobile (390 pixels), with no page-level horizontal overflow in either homepage check.
- Six Playwright tests passed on the production build in Edge. Coverage includes the operations header and logout, Excel download, distinct demo photos, and issuing a ¥19.90 quote from input entered as 19.9 during the seller/staff intake path.
- 15 passing Vitest checks, including decimal conversion, classified AI errors, persistence of a seller-entered type, complete consignment and Quick Exit transactions, concurrent reservations, refunds and settlement.
- The workbook formatting and calculation settings passed the saved-file checks. The live reader picked up a price edited to 19.9 on a disposable workbook copy. The unauthenticated HTTPS connectivity check to the Zhipu endpoint returned HTTP 401. Authenticated recognition remains unverified.
- Clean demo database with four accounts, 30 published demo listings, 56 catalog types, six dataset provenance entries and one fulfilled demo order.
- The production npm audit reported zero known vulnerabilities after upgrading Sharp to 0.35.6.

## Acceptance trace

| Acceptance area | Verification |
| --- | --- |
| Chinese and English, registration, authorization, demo labels, mobile checkout | Browser tests in `e2e/application.spec.ts`. |
| Complete transaction, mixed outcomes and revised quotes | PostgreSQL tests covering role and ownership checks from submission through settlement and verified buyback. |
| Inspection, quarantine and physical trail | PostgreSQL tests and the browser intake path. |
| Exclusivity, expired holds, paid stock, payment evidence, refunds and inventory recovery | PostgreSQL tests including simultaneous checkouts and order-state checks. |
| Consignment expiry and settlements | PostgreSQL tests for expiry without a buyback, preservation of a commitment, one payout and suspension while an after-sales case is open. |
| AI decision boundaries, inventory IDs, totals and resilience | Tests verify results use real available rows and server totals; mocked vision output excludes unauthorized fields and provider errors use fallback. |
| Private media | Browser test reads receipt bytes as the seller and checks anonymous and unrelated customer requests fail. |
| Operational persistence | PostgreSQL reads verify persisted stock, order, payout and movement records. |

Separate release verification is still required for live Zhipu credentials and latency, an operational returns/refunds process after fulfillment, backup restoration, actual campus scheduling and payment reconciliation, and a full accessibility and security review.
