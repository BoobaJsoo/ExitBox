# Data dictionary

| Models | Meaning |
| --- | --- |
| User, Session, Throttle | Accounts, locale preference, hashed session tokens and rate-limit windows |
| Category, ProductType | Bilingual catalog and reference attributes |
| SaleRequest, Item, Asset | Mixed-service submissions, item details with a category and seller-entered product type, and scoped image metadata |
| Quote, QuoteDecision | Immutable successive quote terms and explicit seller decisions |
| Slot, Pickup, PickupItem | Service time and capacity, appointment status and per-item handover records |
| Inspection | Actual condition, physical and functional checks, inspector and outcomes |
| Warehouse, Location, Inventory, Movement | Physical custody, ownership, health, location and movements |
| Consignment, Acquisition, ExpiryTask | Consignment authorization, paid buyback cost and expiry review |
| Listing, ListingPrice | Bilingual customer listings and price revisions |
| CartItem, Favorite | Customer save lists with no stock reservation |
| Order, OrderLine, Hold | Order state, locked line amounts and one active hold per physical item |
| Payment, Refund, Fulfillment | Offline verification, confirmed refunds and handover records |
| AfterSaleCase, Settlement | Reported issues and seller payout records |
| DormPlan, Demand | Saved needs and recommendations, and separate future demand |
| ReferenceProduct, PriceObservation, Dataset | Provenance and reference records outside transaction pricing |
| AiRecord, AiCorrection | Suggestion outcomes and user corrections |
| Notification, Setting, Expense, Audit | In-app messages, operational defaults, recorded expenses and trace events |

Amounts are integer fen. Commission in basis points uses half-up rounding per line, `floor((price * bps + 5000) / 10000)`. Payable equals the actual line price minus that commission and agreed fees. Order totals use current prices at checkout and store line snapshots. Record timestamps are persisted as UTC instants by convention. User-facing scheduling and dates use Asia/Shanghai. Physical stock availability is calculated from custody, ownership, condition, listing, current consignment and active holds. See [the Prisma schema](prisma/schema.prisma) and [SQL migrations](prisma/migrations) for keys, foreign keys, indexes and constraints.
