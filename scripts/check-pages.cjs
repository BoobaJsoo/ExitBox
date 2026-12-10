const { chromium, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');

async function main() {
  const files = resolve('docs');
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.webp': 'image/webp' };
  const server = createServer(async (request, response) => {
    const route = new URL(request.url, 'http://localhost').pathname;
    const file = route === '/ExitBox/' ? 'index.html' : route.slice('/ExitBox/'.length);
    const path = resolve(files, file);
    if (!route.startsWith('/ExitBox/') || !path.startsWith(files + sep)) { response.writeHead(404).end(); return; }
    try {
      const body = await readFile(path);
      response.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  const published = process.env.EXITBOX_PAGES_URL;
  if (!published) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const entry = published || 'http://127.0.0.1:' + server.address().port + '/ExitBox/';
  const base = new URL('browser-preview.html', entry).href;
  const browser = await chromium.launch({ channel: 'msedge' });
  let step = 'desktop homepage';
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(entry);
    await expect(page.getByRole('link', { name: '进入 ExitBox' })).toHaveAttribute('href', 'https://exitbox.vercel.app/');
    const open = async path => {
      await page.goto(base + path);
      await expect(page.locator('main h1')).toBeVisible();
    };
    const login = async role => {
      await open('#account');
      const signOut = page.getByRole('button', { name: '退出登录' });
      if (await signOut.count()) await signOut.click();
      await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
      await page.getByLabel('邮箱').fill(role + '@demo.exitbox.test');
      await page.getByLabel('密码').fill('ExitBoxDemo2026!');
      await page.getByRole('button', { name: '登录', exact: true }).click();
      await expect(signOut).toBeVisible();
    };
    const setWidth = async width => {
      await page.setViewportSize({ width, height: 840 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    };
    await open('');
    await expect(page.getByRole('link', { name: 'AI 入住规划师' })).toBeVisible();
    await setWidth(1440);
    step = 'desktop and mobile inventory';
    await open('#market');
    const cards = page.locator('.grid .card');
    await expect(cards).toHaveCount(30);
    await setWidth(390);
    const conditions = await cards.locator('.meta').allTextContents();
    expect(conditions.every((text, index) => text.endsWith(['近全新', '良好', '尚可'][index % 3]))).toBe(true);
    const photo = await page.request.get(await cards.locator('img').first().evaluate(img => img.src));
    expect(photo.status()).toBe(200);
    await page.getByLabel('关键词').fill('台灯');
    await page.getByRole('button', { name: '筛选' }).click();
    await expect(cards).toHaveCount(1);
    console.log('PASS shelf, photo, search, condition labels and responsive width');

    step = 'buyer sign-in, favorites and planning';
    await login('buyer');
    await expect(page.locator('main').getByText(/课堂|演示|试用/)).toHaveCount(0);
    await open('#item/0');
    await page.getByRole('button', { name: '收藏', exact: true }).click();
    await open('#favorites');
    await expect(page.getByRole('heading', { name: '台灯' })).toBeVisible();
    await open('#planner');
    await page.getByLabel('需求和优先购买商品').fill('需要台灯和数学教材');
    await page.getByLabel('预算（元）').fill('160');
    await page.getByRole('button', { name: '生成并保存清单' }).click();
    await expect(page.getByRole('heading', { name: '清单建议' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '台灯' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '数学教材' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: '清单建议' })).toBeVisible();
    await setWidth(320);
    await page.getByRole('button', { name: '整套加入购物车' }).click();
    await open('#cart');
    await setWidth(390);
    await expect(page.getByLabel('校园配送地址')).toBeHidden();
    await page.getByLabel('交付方式').selectOption('delivery');
    await expect(page.getByLabel('校园配送地址')).toBeVisible();
    await page.getByLabel('交付方式').selectOption('pickup');
    await page.getByLabel('选择数学教材').uncheck();
    await expect(page.locator('#total')).toHaveText('¥18.00');
    await page.getByLabel('预约日期').selectOption({ index: 1 });
    await expect(page.getByLabel('预约时段').locator('option')).toHaveCount(9);
    await page.getByLabel('预约时段').selectOption('9:00');
    await page.getByRole('button', { name: '确认并提交订单' }).click();
    await expect(page.getByRole('cell', { name: '待确认付款' })).toBeVisible();
    await open('#market');
    await expect(cards).toHaveCount(29);
    console.log('PASS buyer favorites, recommendations, saved plan, bundle, checkout and reservation');

    step = 'staff permissions and administrator payment';
    await login('staff');
    await expect(page.getByRole('heading', { name: '运营后台' })).toBeVisible();
    await setWidth(320);
    await expect(page.getByRole('link', { name: '付款与退款' })).toHaveCount(0);
    await open('#ops/orders');
    await expect(page.getByRole('button', { name: '确认付款' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '确认交付' })).toHaveCount(0);
    await login('admin');
    await page.getByRole('link', { name: '付款与退款' }).click();
    await page.getByRole('button', { name: '确认付款' }).click();
    await expect(page.getByRole('cell', { name: '待交付' })).toBeVisible();
    await login('staff');
    await open('#ops/orders');
    await page.getByRole('button', { name: '确认交付' }).click();
    await expect(page.getByRole('cell', { name: '已完成' })).toBeVisible();
    await login('buyer');
    await expect(page.getByRole('cell', { name: '已完成' })).toBeVisible();
    console.log('PASS admin payment, staff handover and buyer status');

    step = 'buyer refund, admin confirmation and inventory recovery';
    await open('#cart');
    await page.getByLabel('交付方式').selectOption('delivery');
    await page.getByLabel('校园配送地址').fill('测试宿舍');
    await page.getByLabel('预约日期').selectOption({ index: 1 });
    await page.getByLabel('预约时段').selectOption('10:00');
    await page.getByRole('button', { name: '确认并提交订单' }).click();
    await expect(page.getByRole('cell', { name: '待确认付款' })).toBeVisible();
    await login('admin');
    await open('#ops/finance');
    await page.getByRole('button', { name: '确认付款' }).click();
    await login('buyer');
    await page.getByRole('button', { name: '申请退款' }).click();
    await expect(page.getByRole('cell', { name: '退款待核验' })).toBeVisible();
    await login('admin');
    await open('#ops/finance');
    await page.getByRole('button', { name: '确认退款' }).click();
    await expect(page.getByRole('cell', { name: '已退款' })).toBeVisible();
    await open('#market');
    await expect(page.getByRole('heading', { name: '数学教材' })).toBeVisible();
    console.log('PASS delivery address, buyer refund, admin verification and restored inventory');

    step = 'seller consignment, quotations and warehouse';
    await login('seller');
    await open('#sell');
    await expect(page.getByLabel('商品名称')).toHaveCount(0);
    const fillSale = async (name, amount) => {
      await page.getByLabel('商品名称').fill(name);
      await page.locator('select[name="category"]').selectOption('tech');
      await page.getByLabel('商品类型').fill('显示器');
      await page.getByLabel('期望售价（元）').fill(amount);
      await page.getByRole('button', { name: '提交申请' }).click();
    };
    await open('#snap');
    await expect(page.getByText(/图片识别服务暂不可用/)).toBeVisible();
    await page.getByLabel('选择商品照片').setInputFiles(resolve('docs/images/00.webp'));
    await page.getByRole('button', { name: '带入寄售表单' }).click();
    await expect(page.getByRole('img', { name: '待提交的商品照片' })).toBeVisible();
    await fillSale('测试显示器', '19.9');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: '确认并提交' }).click();
    await expect(page.getByRole('cell', { name: '¥19.90' })).toBeVisible();
    await login('staff');
    await page.getByLabel('运营报价（元）').fill('18.50');
    await page.getByRole('button', { name: '发送报价' }).click();
    await expect(page.getByRole('cell', { name: '待确认报价' })).toBeVisible();
    await login('seller');
    await page.getByRole('button', { name: '接受报价' }).click();
    await expect(page.getByRole('cell', { name: '待质检' })).toBeVisible();
    await login('staff');
    await open('#ops/warehouse');
    await page.getByRole('button', { name: '质检通过并入库' }).click();
    await expect(page.getByRole('cell', { name: '已入库' })).toBeVisible();
    await page.getByRole('button', { name: '上架', exact: true }).click();
    await open('#market');
    await expect(page.getByRole('heading', { name: '测试显示器' })).toBeVisible();
    console.log('PASS consignment terms, seller amount, staff quote, seller acceptance, intake and publication');

    step = 'clearance scheduling and pickup';
    await login('seller');
    await open('#sell/clearance');
    await fillSale('清仓测试件', '10');
    await expect(page.getByRole('cell', { name: '清仓测试件' })).toBeVisible();
    await login('admin');
    await open('#ops/clearance');
    await page.getByRole('button', { name: '发送报价' }).click();
    await login('seller');
    const row = page.getByRole('row').filter({ hasText: '清仓测试件' });
    await row.getByRole('button', { name: '接受报价' }).click();
    await row.getByLabel('校园地址').fill('测试宿舍');
    await row.getByRole('button', { name: '预约上门' }).click();
    await expect(row.getByText('待上门清点')).toBeVisible();
    await login('staff');
    await open('#ops/warehouse');
    await page.getByRole('button', { name: '确认清点并入库' }).click();
    await expect(page.getByRole('row').filter({ hasText: '清仓测试件' }).getByRole('cell', { name: '已入库' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('cell', { name: '清仓测试件' })).toBeVisible();
    expect(errors).toEqual([]);
    console.log('PASS clearance quote, pickup appointment, count, storage and reload persistence');
  } catch (error) {
    console.error(step + ': ' + error.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
