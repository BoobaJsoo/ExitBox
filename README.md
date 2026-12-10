# ExitBox V1.0

## Classroom website

The [GitHub Pages site](https://boobajsoo.github.io/ExitBox/) is published from `main` → `/docs`. It uses the same responsive interface on desktop and mobile, with a marketplace, checkout, selling, operations and a dorm planner. The built-in accounts use the local fixture credentials. Orders and applications are stored in the current browser. Switch roles in that browser to test review. The planner runs in inventory-matching mode on Pages, and the photo flow carries images into the manual submission form. Run `npm run test:pages` for the browser workflow checks.

## Server-backed edition

ExitBox is an independent, Chinese-first campus recommerce application. Sellers can choose consignment or manual buyback item by item. Staff manage physical custody, inspection and listings. Buyers reserve individually tracked items from the warehouse. Administrators verify offline payments, refunds and seller settlements.

## Start locally

Requirements are Node.js 22.22 or newer on an LTS line and PostgreSQL 16. Docker Compose is included for PostgreSQL. Keep the demo database isolated from operational data.

```powershell
Copy-Item .env.example .env
docker compose up -d --wait
npm ci --legacy-peer-deps
npm run db:migrate
$env:EXITBOX_DEMO = "true"
$env:AI_ENABLED = "false"
npm run db:seed
npm run dev
```

Open [ExitBox on localhost](http://localhost:3000). For an existing PostgreSQL server, skip the Docker command and point `DATABASE_URL` to an empty database you control. On Windows PowerShell, use `npm.cmd` if the execution policy blocks `npm.ps1`. The PostgreSQL port in Compose is bound to localhost.

| Environment setting | Use |
| --- | --- |
| `DATABASE_URL` | PostgreSQL database URI. Prisma CLI reads `.env`. |
| `STORAGE_DIR` | Private storage root, default `.storage`. |
| `EXITBOX_DEMO` | Set to `true` only when running an isolated demonstration environment. |
| `EXITBOX_ADMIN_EMAIL`, `EXITBOX_ADMIN_PASSWORD` | Optional initial admin in non-demo seed mode. Minimum 14 characters for the bootstrap password. Remove these values after provisioning. |
| `AI_ENABLED`, `AI_PROVIDER`, `ZHIPU_API_KEY`, `AI_TEXT_MODEL`, `AI_VISION_MODEL`, `AI_BASE_URL` | Optional server-side AI configuration. Core workflows run with `AI_ENABLED=false`. |
| `EXITBOX_INSECURE_LOCAL` | Optional localhost-only override for secure cookies when testing a production build over HTTP. Production deployments require HTTPS. |

Next.js also loads `.env.local`. Explicit shell environment variables take precedence. To use the seed with AI disabled, the commands above do not need an API key.

## Classroom accounts

The demo password for all four accounts is `ExitBoxDemo2026!`.

| Role | Login |
| --- | --- |
| Customer acting as seller | `seller@demo.exitbox.test` |
| Customer acting as buyer | `buyer@demo.exitbox.test` |
| Operations staff | `staff@demo.exitbox.test` |
| Administrator | `admin@demo.exitbox.test` |

The seed includes 30 public listings with AI-generated product illustrations and bilingual descriptions, one fulfilled demo order and one application awaiting a seller decision. The buyer account can order the demo listings. Start the seller workflow at **我要出售**, find staff actions in **运营后台**, and verify payment and settlement as the administrator. Use distinct references beginning with `DEMO-` for simulated payments. The demo requires no transfers or real payment credentials.

The operations sidebar separates **仓储管理** for physical custody and stock movements from **商品货架** for editing listings and publication. Prices are entered in yuan and converted to integer fen server-side. Save edits to `outputs/exitbox-market-reference/campus-prices.xlsx` and refresh **市场参考价** to read them.

## Checks

```powershell
npm run typecheck
npm run build -- --webpack
npm test
npx playwright install chromium
npm run test:e2e
```

Browser tests require a seeded demo database and create synthetic records. Use `EXITBOX_BROWSER_CHANNEL=msedge` to run with an installed Edge browser. To run the PostgreSQL integration suite, set `DATABASE_URL` to a separate disposable database, deploy migrations there, set `EXITBOX_TEST_DB=true` and `AI_ENABLED=false`, then run `npm test`. The suite writes fixture data.

## Deployment prerequisites

The server-backed edition requires a Node-capable host such as Vercel. See [deployment setup](DEPLOYMENT.md).

Configure a production PostgreSQL database and private durable image storage, expose the app over HTTPS, and set up tested backups for both. Use trusted reverse proxy headers for rate limiting. Define campus service boundaries, inspection standards, payment reconciliation, after-sales terms, refund handling, storage liability and retention policies. Run `npm run ops:deadlines` periodically from your hosting scheduler to queue expirations and missed bookings, then have administrators review the tasks. Post-fulfillment returns and partial refunds need a separate operational workflow. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) and [TEST_REPORT.md](TEST_REPORT.md).
