# Shareable ExitBox deployment

## Shared website and local preview

The GitHub Pages entry links to the full Next.js site. Vercel uses the secret `EXITBOX_SHARED_DATABASE_URL` when set. The synced local preview uses the shared database as `DATABASE_URL` and sets `STORAGE_BACKEND=postgres`. The original local database and the previous hosted database are retained. Use a separate database for database integration tests and seeds. Browser storage from the earlier static site is separate from PostgreSQL.

GitHub stores the project. A Next.js server host executes sign-in, checkout, uploads, staff actions and the expiry job. The checked-in `vercel.json` can import a connected GitHub repository and schedules the deadline handler daily at 09:00 Asia/Shanghai.

## Configure a class environment

1. Connect the intended GitHub repository to the hosting project. Keep the repository private if the team wants to restrict code access.
2. Provision a separate hosted PostgreSQL database. Apply `npm run db:migrate` to that database through an authorized deployment machine. Run `npm run db:seed` against it with `EXITBOX_DEMO=false` and a unique `EXITBOX_ADMIN_EMAIL` and `EXITBOX_ADMIN_PASSWORD`; then remove the bootstrap password from the environment.
3. Set the hosting project variables `DATABASE_URL`, `STORAGE_BACKEND=postgres`, and a random `CRON_SECRET` of at least 32 characters. Store service secrets in hosting settings. The PostgreSQL image backend protects image downloads with the existing authorization rules. Hosted deployments retain secure cookies over HTTPS.
4. Leave `EXITBOX_DEMO=false` on a shareable site. Select `AI_ENABLED=false` unless an approved service key and budget are available. For a class-only test, configure access restrictions on the hosting project before inviting teammates.
5. Deploy through the Git integration. Smoke-test sign-in, image upload/read, the cart, and staff actions in the hosted environment. Share the hosted project URL after those checks.

Local installations can run `npm run ops:deadlines` for deadline processing and use the default filesystem backend. The scheduled production route accepts the hosting service's `Authorization: Bearer <CRON_SECRET>` header. Confirmed offline payment remains a separate admin action.

## Classroom fixtures on a hosted site

Use a classroom database and run `npm run db:seed` with `EXITBOX_DEMO=true`, `EXITBOX_HOSTED_DEMO=true`, `STORAGE_BACKEND=postgres`, and separate random passwords in `EXITBOX_DEMO_BUYER_PASSWORD`, `EXITBOX_DEMO_SELLER_PASSWORD`, `EXITBOX_DEMO_STAFF_PASSWORD`, and `EXITBOX_DEMO_ADMIN_PASSWORD`. Supply these only to the trusted seed process. An existing demo account keeps its original password and history when the seed is rerun. Enable `EXITBOX_DEMO=true` on the classroom hosting project and redeploy to allow the seeded accounts to sign in. Share customer credentials with testers and keep operations credentials with the operator.

[GitHub Pages hosting scope](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) · [Vercel Git integration](https://vercel.com/docs/git) · [Vercel scheduled jobs](https://vercel.com/docs/cron-jobs)
