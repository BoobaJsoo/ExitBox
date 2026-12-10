# Architecture

Next.js App Router renders public, customer and staff/admin pages. Client islands manage locale switching and form interactions. Server actions validate input with Zod and call domain services. Prisma uses one PostgreSQL database. Image bytes are re-encoded with Sharp and written through an `ImageStore` interface. The media endpoint checks parent record permissions at read time.

```mermaid
flowchart LR
  Customer[Customer routes] --> Action[Validated server actions]
  Staff[Operations routes] --> Action
  Action --> Access[Session, role and ownership checks]
  Access --> Domain[Sale, warehouse and order services]
  Domain --> Postgres[(PostgreSQL)]
  Domain --> Store[(Private image storage)]
  Access --> AI[Suggestion provider]
  AI --> Postgres
```

```mermaid
erDiagram
  USER ||--o{ SALE_REQUEST : submits
  SALE_REQUEST ||--|{ ITEM : contains
  PRODUCT_TYPE ||--o{ ITEM : classifies
  ITEM ||--o{ QUOTE : receives
  QUOTE ||--o| QUOTE_DECISION : resolved_by
  ITEM ||--o{ INSPECTION : undergoes
  ITEM ||--o| INVENTORY : tracks
  INVENTORY ||--o{ MOVEMENT : records
  ITEM ||--o| CONSIGNMENT : authorizes
  INVENTORY ||--o| LISTING : listed_as
  INVENTORY ||--o| HOLD : reserved_by
  INVENTORY ||--o{ ORDER_LINE : transacted_in
  ORDER ||--|{ ORDER_LINE : contains
  ORDER ||--o| PAYMENT : verified_by
  ORDER ||--o| FULFILLMENT : delivered_by
  ORDER ||--o| AFTER_SALE_CASE : follows_up
  ORDER_LINE ||--o| SETTLEMENT : pays
```

## Integrity

Serializable transactions protect mutable capacity and stock checks. Unique inventory hold keys guard against competing reservations. One-per-entity payment, refund, acquisition and settlement constraints backstop retries. SQL migrations supplement Prisma with amount, scope and custody constraints. Financial operations create audit events in the same transaction.

Passwords use bcrypt at cost 12. The application uses server-side revocable sessions with random tokens, stored as hashes. Cookies are HTTP-only, same-site and secure in production. Staff and admin entry points check role. Customer reads and actions use owner filters or test record ownership transactionally. The app uses original CSS and small React components, static bilingual dictionaries and summary cards. It uses custom authentication and CSS in place of the suggested Auth.js, Tailwind and shadcn/ui stack. No on-line payment processor or external message delivery is configured.
