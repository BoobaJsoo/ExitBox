# ExitBox verification

## 完整应用恢复与数据同步

- 正式网址恢复部署前的 Next.js 界面。Edge 已确认委托寄卖与快速清仓的表单及列表各自独立，个人中心恢复账号设置、通知和业务入口，手机尺寸下无整页横向溢出。
- 员工和管理员的运营侧栏分别显示 7 项和 13 项。已在线查看从本地迁入的申请及订单历史。
- 从本地预览迁入 33 条出售申请、33 张对应照片、1 笔订单和 1 份入住清单。沿用已有线上账号的登录方式。本地原库及旧线上库均保留。迁移不包含旧登录会话。
- 实测从本地预览新增收藏、在正式网站查看该收藏、在线上移除后由本地预览读取最新状态。测试收藏已清理。
- 17 项事务及单元测试、生产构建和 TypeScript 检查通过。当前电脑直连 Vercel 超时，使用现有代理完成在线验收。GitHub Pages 已验证能打开官网入口。之前静态页内的浏览器记录保留在原浏览器，独立于共享数据库。

## GitHub Pages 回归验收

使用同一个网站入口，在 Edge 以 1440、390 和 320 像素宽度检查页面。订单与申请使用独立测试浏览器资料。

| 角色 | 实测路径 |
| --- | --- |
| 访客 | 打开首页及货架、核对 30 件商品成色、查看图片、搜索商品、检查窄屏布局。 |
| 买家 | 登录、收藏、按预算制定并保存入住清单、批量加购、勾选结算、切换自提与配送、选择预约时段、查看订单、发起退款。 |
| 卖家 | 从照片进入寄售表单、填写 19.9 元、确认条款、接受报价；另走清仓申请和上门预约。 |
| 运营员工 | 发出报价、质检和入库、上架、确认上门清点和订单交付。员工账户看不到付款与退款入口。 |
| 管理员 | 确认付款、核验退款；核验后检查货架恢复库存。 |

| 发现 | 处理结果 |
| --- | --- |
| 登录表单和页脚反复强调作业，首页缺少入住规划师和服务指南。 | 恢复原版入口和暖色布局，删除重复文案。 |
| 旧页面提交订单后，货架仍可重复选购同一商品；后台只有简单审核通过状态。 | 在当前浏览器按订单状态管理可售商品，补齐报价、卖家确认、预约、入库、上架、核验及交付。 |
| GitHub Pages 没有服务端运行环境。 | 角色切换演练要在同一浏览器进行，订单、申请、库存变化和账号会话无法跨设备同步。原版服务端项目仍可单独运行。 |
| 模型与定时任务未连接到 GitHub Pages。 | 入住规划使用预算及在库匹配；拍照入口可带入图片并手填，未执行模型识别。到期自动收购、结算和财务对账仍属原服务端流程。 |

使用 `npm run test:pages` 复现 Edge 测试。设置 `EXITBOX_PAGES_URL` 可对发布地址运行同一套检查。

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
