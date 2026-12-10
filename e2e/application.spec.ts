import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

async function login(page: Page, persona: "buyer" | "staff" | "seller" | "admin") {
  await page.goto("/login");
  await page.getByLabel("邮箱").fill(persona + "@demo.exitbox.test");
  await page.getByLabel("密码").fill("ExitBoxDemo2026!");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(persona === "admin" ? /\/ops$/ : /\/account$/);
}

test("Chinese is the default and English persists without dropping form values", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("轻装离校");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await page.goto("/register");
  await page.getByLabel("昵称").fill("State preservation");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByLabel("Display name")).toHaveValue("State preservation");
  await expect(page).toHaveURL(/\/register$/);
  await page.reload();
  await expect(page).toHaveTitle(/ExitBox/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("registration ignores a spoofed role and operations remains private", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("昵称").fill("Check account role");
  await page.getByLabel("邮箱").fill("check-" + Date.now() + "@test.invalid");
  await page.getByLabel("密码").fill("LocalTestOnly123!");
  await page.locator("form.action-form").evaluate(form => {
    const role = document.createElement("input");
    role.name = "role";
    role.type = "hidden";
    role.value = "ADMIN";
    form.append(role);
  });
  await page.getByRole("button", { name: "创建帐户" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText("Check account role · 顾客")).toBeVisible();
  await page.goto("/ops?view=finance");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("找不到此页面");
});

test("buyer checks out with a server-reserved demo item on a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "buyer");
  await page.goto("/market");
  await expect(page.getByRole("navigation", { name: "移动端导航" })).toBeVisible();
  await expect(page.locator(".product .demo").first()).toBeVisible();
  const photos = await page.locator(".product-media img").evaluateAll(images => images.slice(0, 2).map(image => (image as HTMLImageElement).src));
  const [first, second] = await Promise.all(photos.map(photo => page.request.get(photo)));
  expect(first.ok() && second.ok()).toBe(true);
  expect((await first.body()).equals(await second.body())).toBe(false);
  await page.locator(".product h3 a").first().click();
  await page.getByRole("button", { name: "加入购物车" }).click();
  await expect(page.getByRole("status")).toHaveText("已保存。");
  await page.getByRole("link", { name: /查看购物车/ }).click();
  await expect(page.locator(".cart-photo img").first()).toBeVisible();
  const selection = page.getByRole("checkbox", { name: /^选择 / }).first();
  await selection.uncheck();
  await expect(page.getByRole("button", { name: "确认并提交订单" })).toBeDisabled();
  await selection.check();
  await expect(page.getByLabel("自提服务点", { exact: true })).toHaveText("ExitBox 服务点（北京大学店）");
  await expect(page.getByLabel("校园配送地址")).toHaveCount(0);
  const date = await page.locator("[name=bookingDate] option").last().getAttribute("value");
  expect(date).toBeTruthy();
  await page.getByLabel("预约日期").selectOption(date!);
  const collectionOptions = await page.locator("[name=slotId] option").evaluateAll(options => options.slice(1).map(o => (o as HTMLOptionElement).value));
  await page.locator("[name=kind]").selectOption("DELIVERY");
  await expect(page.getByLabel("校园配送地址")).toBeVisible();
  await expect(page.getByLabel("自提服务点", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("预约时段")).toBeDisabled();
  await page.getByLabel("预约日期").selectOption(date!);
  const deliveryOptions = await page.locator("[name=slotId] option").evaluateAll(options => options.slice(1).map(o => (o as HTMLOptionElement).value));
  expect(deliveryOptions.length).toBeGreaterThan(0);
  expect(deliveryOptions.some(id => collectionOptions.includes(id))).toBe(false);
  await page.locator("[name=kind]").selectOption("COLLECTION");
  await page.getByLabel("预约日期").selectOption(date!);
  await expect(page.locator("[name=slotId] option").last()).toHaveText("16:00–17:00");
  await expect(page.locator("[name=arrivalAt]")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const slot = await page.locator("[name=slotId] option").nth(1).getAttribute("value");
  expect(slot).toBeTruthy();
  await page.locator("[name=slotId]").selectOption(slot!);
  await page.getByRole("button", { name: "确认并提交订单" }).click();
  await expect(page).toHaveURL(/\/orders\/[a-z0-9]+$/);
  await expect(page.getByText("演示付款模式。请勿汇款。")).toBeVisible();
  await expect(page.getByText("待付款", { exact: true })).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "取消订单" }).click();
  await expect(page.getByText("已取消", { exact: true })).toBeVisible();
});

test("staff can use operations without financial verification controls", async ({ page }) => {
  await login(page, "staff");
  await page.goto("/ops");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("运营概览");
  await expect(page.locator("header").getByRole("navigation", { name: "主导航" })).toHaveCount(0);
  await expect(page.locator("header").getByRole("button", { name: "退出登录" })).toBeVisible();
  await page.getByRole("navigation", { name: "后台导航" }).getByRole("link", { name: "商品货架" }).click();
  await expect(page.getByRole("columnheader", { name: "发布状态" })).toBeVisible();
  await expect(page.getByRole("link", { name: "付款、退款和结算" })).toHaveCount(0);
  await page.goto("/ops?view=finance");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("找不到此页面");
});

test("classic storefront fits a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  await page.evaluate(() => { document.cookie = "exitbox_design=studio; path=/"; });
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-design", "studio");
  await expect(page.getByRole("button", { name: /^(新版|经典版|Studio|Classic)$/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/sell");
  const choices = page.getByRole("navigation", { name: "出售方式" });
  await choices.getByRole("link", { name: /^快速清仓/ }).click();
  await expect(choices.getByRole("link", { name: /^快速清仓/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "快速清仓", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("admin can read the price workbook and sign out from operations", async ({ page }) => {
  await login(page, "admin");
  await page.goto("/ops?view=reference");
  await expect(page.getByRole("heading", { name: "高校毕业季闲置价格" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "华东交通大学" }).filter({ hasText: "台灯" })).toContainText("¥15.00");
  const download = await page.request.get("/ops/reference-file");
  expect(download.headers()["content-type"]).toContain("spreadsheetml");
  expect((await download.body()).subarray(0, 2).toString()).toBe("PK");
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect((await page.request.get("/ops/reference-file")).status()).toBe(404);
});

test("clearance has a separate list, fields and review queue", async ({ browser, baseURL }) => {
  test.setTimeout(60000);
  const seller = await browser.newPage({ baseURL });
  const staff = await browser.newPage({ baseURL });
  const title = "清仓衣架 " + Date.now();
  try {
    await login(seller, "seller");
    await seller.goto("/clearance");
    await seller.getByLabel("商品照片", { exact: true }).setInputFiles({
      name: "lot.png", mimeType: "image/png",
      buffer: await sharp({ create: { width: 4, height: 4, channels: 3, background: "#204d3c" } }).png().toBuffer()
    });
    await seller.getByLabel("商品名称", { exact: true }).fill(title);
    await seller.getByLabel("类型", { exact: true }).fill("衣架");
    await seller.getByLabel("数量", { exact: true }).fill("4");
    await seller.getByLabel("期望总价（元）").fill("19.9");
    await seller.getByRole("button", { name: "加入清单并送审" }).click();
    const sellerRow = seller.getByRole("row").filter({ hasText: title });
    await expect(sellerRow).toContainText("¥19.90");
    await login(staff, "staff");
    await staff.goto("/ops?view=clearance");
    await staff.getByRole("row").filter({ hasText: title }).getByRole("button", { name: "查看与处理" }).click();
    await expect(staff.locator("tr.ops-detail:visible")).toContainText("¥19.90");
    await staff.getByLabel("人工报价（元）").fill("12");
    await staff.getByRole("button", { name: "发送整批清仓报价" }).click();
    await expect(staff.getByRole("row").filter({ hasText: title }).first()).toContainText("¥12.00");
    await seller.reload();
    await sellerRow.getByRole("button", { name: "接受报价" }).click();
    await expect(seller.getByRole("heading", { name: "预约上门清点" })).toBeVisible();
    seller.once("dialog", dialog => dialog.accept());
    await sellerRow.getByRole("button", { name: "移出清单" }).click();
    await expect(sellerRow).toHaveCount(0);
  } finally {
    await Promise.all([seller.close(), staff.close()]);
  }
});

test("seller and staff complete the intake forms and protect purchase evidence", async ({ browser, baseURL }) => {
  test.setTimeout(90000);
  const seller = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
  const staff = await browser.newPage({ baseURL, viewport: { width: 1350, height: 900 } });
  const outsider = await browser.newPage({ baseURL });
  const title = "流程测试 " + Date.now();
  const pixel = {
    name: "local-test.png", mimeType: "image/png",
    buffer: await sharp({ create: { width: 4, height: 4, channels: 3, background: "#204d3c" } }).png().toBuffer()
  };
  try {
    await login(seller, "seller");
    await seller.goto("/sell");
    await expect(seller.getByLabel("中文商品名称")).toHaveCount(0);
    await seller.getByRole("navigation", { name: "出售方式" }).getByRole("link", { name: /^委托寄卖/ }).click();
    await expect(seller.getByRole("heading", { name: "委托寄卖", exact: true })).toBeVisible();
    await seller.getByLabel("中文商品名称").fill(title);
    await seller.getByLabel("英文商品名称（可选）").fill("Workflow QA item");
    await expect(seller.getByLabel("品类", { exact: true }).locator("option")).toHaveCount(9);
    await seller.getByLabel("品类", { exact: true }).selectOption({ label: "数码设备与配件" });
    await seller.getByLabel("商品类型", { exact: true }).fill("显示器");
    await seller.getByLabel("商品照片（最多 4 张）").setInputFiles(pixel);
    await seller.getByLabel("购入凭证（私密，可选）").setInputFiles(pixel);
    await seller.getByRole("button", { name: "提交申请" }).click();
    await expect(seller.getByRole("dialog", { name: "寄卖条款" })).toContainText("40%");
    await seller.getByRole("button", { name: "同意条款并提交" }).click();
    await expect(seller).toHaveURL(/\/selling$/);
    const sellerItem = seller.locator(".inset").filter({ has: seller.getByRole("heading", { name: title, exact: true }) });
    await expect(sellerItem.getByText("数码设备与配件 · 显示器")).toBeVisible();
    const evidence = await sellerItem.getByRole("link", { name: "购入凭证" }).getAttribute("href");
    expect(evidence).toBeTruthy();
    expect((await seller.request.get(evidence!)).status()).toBe(200);
    expect((await outsider.request.get(evidence!)).status()).toBe(404);
    await login(outsider, "buyer");
    expect((await outsider.request.get(evidence!)).status()).toBe(404);

    await login(staff, "staff");
    await staff.goto("/ops?view=intake");
    const itemRow = staff.getByRole("row").filter({ has: staff.getByText(title, { exact: true }) });
    await itemRow.getByRole("button", { name: "查看与处理" }).click();
    const intake = staff.locator("tr.ops-detail:visible");
    const quote = intake.locator("form").filter({ has: staff.getByRole("button", { name: /通过初审并发送报价|发布新版初步报价/ }) });
    await quote.getByLabel("人工报价（元）").fill("19.9");
    await quote.getByRole("button", { name: "通过初审并发送报价" }).click();
    await expect(quote.getByRole("status")).toHaveText("已保存。");
    await expect(itemRow).toContainText("¥19.90");
    await seller.reload();
    await sellerItem.getByLabel("报价决定").selectOption("ACCEPTED");
    await sellerItem.getByRole("button", { name: "提交决定" }).click();
    await expect(sellerItem.getByText("已接受", { exact: false }).first()).toBeVisible();

    const appointment = seller.locator("#pickups form").first();
    await appointment.getByLabel(title).check();
    const slot = await appointment.locator("select option").filter({ hasText: "自送" }).first().getAttribute("value");
    await appointment.getByLabel("交接时段").selectOption(slot!);
    await appointment.getByLabel("联系方式").fill(title + " contact");
    await appointment.getByRole("button", { name: "预约交接" }).click();
    await expect(seller.locator("#pickups summary").first()).toContainText("已预约");

    await staff.goto("/ops?view=pickups");
    const pickup = staff.getByRole("row").filter({ hasText: title + " contact" });
    await pickup.getByRole("button", { name: "查看预约" }).click();
    await staff.locator("tr.ops-detail:visible").getByLabel(title, { exact: true }).check();
    await staff.locator("tr.ops-detail:visible").getByRole("button", { name: "记录交接" }).click();
    await expect(pickup).toContainText("已完成");

    await staff.goto("/ops?view=intake");
    await itemRow.getByRole("button", { name: "查看与处理" }).click();
    await intake.getByLabel("实际商品识别").fill("Fixture lamp");
    await intake.getByLabel("功能测试结果").fill("Physical QA fixture inspected");
    await intake.getByRole("combobox", { name: "质检结果", exact: true }).selectOption("PASS");
    await intake.getByRole("button", { name: "保存实体质检" }).click();
    await expect(intake.getByRole("button", { name: "发布新版最终报价" })).toBeVisible();
    await intake.getByRole("button", { name: "发布新版最终报价" }).click();
    await expect(intake.getByText(/最终报价与协议 V2/)).toBeVisible();
    await seller.reload();
    await sellerItem.getByLabel("报价决定").selectOption("ACCEPTED");
    await sellerItem.getByRole("button", { name: "提交决定" }).click();
    await sellerItem.locator("summary").filter({ hasText: "最终报价与协议 V2" }).filter({ hasText: "已接受" }).waitFor();
    await staff.reload();
    await itemRow.getByRole("button", { name: "查看与处理" }).click();
    await intake.getByRole("button", { name: "确认正式入库" }).click();
    await expect(itemRow).toContainText("在库");
  } finally {
    await Promise.all([seller.close(), staff.close(), outsider.close()]);
  }
});
