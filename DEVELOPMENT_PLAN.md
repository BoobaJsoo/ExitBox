# Development plan

1. Establish a reproducible Next.js, Node.js and PostgreSQL foundation. Define roles, private storage, localization and transactional state.
2. Build the consignment path through physical handover, admission, listing, payment, fulfillment and settlement, then prove it against PostgreSQL.
3. Add mixed requests, manual buyback, appointment capacity, revision history and seller views.
4. Add warehouse movements, scannable labels, marketplace filters, favorites, cart and listing content review.
5. Protect checkout against concurrent purchases, add advance collection, manually approved delivery, refunds and expiry.
6. Add optional GLM suggestions and a deterministic inventory-based dorm planner fallback.
7. Expose administration controls, financial summaries and audit history.
8. Run database, browser and build checks. Track operational release prerequisites in IMPLEMENTATION_STATUS.md.

Decision points before release include permitted routes for on-campus service, equipment inspection policy, offline payment instructions, the returns window and partial order handling, data retention, and deployment backup and recovery.
