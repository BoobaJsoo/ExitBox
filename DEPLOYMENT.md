# Shareable ExitBox deployment

GitHub stores the project. A Next.js server host executes sign-in, checkout, uploads, staff actions and the expiry job. The checked-in `vercel.json` can import a connected GitHub repository and schedules the deadline handler daily at 09:00 Asia/Shanghai.

## Configure a class environment

1. Connect the intended GitHub repository to the hosting project. Keep the repository private if the team wants to restrict code access.
2. Provision a separate hosted PostgreSQL database. Apply `npm run db:migrate` to that database through an authorized deployment machine. Run `npm run db:seed` against it with `EXITBOX_DEMO=false` and a unique `EXITBOX_ADMIN_EMAIL` and `EXITBOX_ADMIN_PASSWORD`; then remove the bootstrap password from the environment.
3. Set the hosting project variables `DATABASE_URL`, `STORAGE_BACKEND=postgres`, and a random `CRON_SECRET` of at least 32 characters. Store service secrets in hosting settings. The PostgreSQL image backend protects image downloads with the existing authorization rules. Hosted deployments retain secure cookies over HTTPS.
4. Leave `EXITBOX_DEMO=false` on a shareable site. Select `AI_ENABLED=false` unless an approved service key and budget are available. For a class-only test, configure access restrictions on the hosting project before inviting teammates.
5. Deploy through the Git integration. Smoke-test sign-in, image upload/read, the cart, and staff actions in the hosted environment. Share the hosted project URL after those checks.

Local installations can run `npm run ops:deadlines` for deadline processing and use the default filesystem backend. The scheduled production route accepts the hosting service's `Authorization: Bearer <CRON_SECRET>` header. Confirmed offline payment remains a separate admin action.

[GitHub Pages hosting scope](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) · [Vercel Git integration](https://vercel.com/docs/git) · [Vercel scheduled jobs](https://vercel.com/docs/cron-jobs)
