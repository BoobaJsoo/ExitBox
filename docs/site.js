import { products } from './catalog.js?v=2';
import { buildPlan, orderActions, orderLabels, saleActions } from './workflows.js?v=3';

const main = document.querySelector('main');
const accountLink = document.querySelector('#account-link');
const storeKey = 'exitbox-classroom-v1';
const accounts = { buyer: '买家', seller: '卖家', staff: '运营员工', admin: '管理员' };
const checkoutHours = Array.from({ length: 8 }, (_, index) => index + 9);
const categories = [...new Map(products.map(product => [product.categoryId, product.category]))];
const pickupPoint = 'ExitBox 服务点（北京大学店）';
const localDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeZone: 'Asia/Shanghai' });
const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });

function load() {
  const defaults = { carts: {}, orders: [], sales: [], plans: [], demands: [], favorites: {} };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(storeKey)) }; }
  catch { return defaults; }
}
let state = load();
let actor = sessionStorage.getItem(storeKey);
let message = '';
let pendingPhoto = '';
const h = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const money = fen => '¥' + (fen / 100).toFixed(2);
const cart = () => (state.carts[actor] ?? []).map(String);
const favorites = () => state.favorites[actor] ?? [];
const staff = () => actor === 'staff' || actor === 'admin';
const customer = () => Boolean(actor) && !staff();
const inventory = () => [...products, ...state.sales.filter(row => row.status === '已上架').map(row => ({
  id: row.id, owner: row.actor, name: row.name, categoryId: row.category,
  category: categories.find(([id]) => id === row.category)?.[1] ?? '其他',
  description: row.description || row.type, price: row.quote, condition: row.condition, image: row.photo
}))];
const productFor = id => inventory().find(item => String(item.id) === String(id));
const orderState = order => order.status ?? 'reserved';
const orderId = order => order.id ?? String(order.created);
const shelf = () => {
  const reserved = new Set(state.orders.filter(order => !['cancelled', 'refunded'].includes(orderState(order))).flatMap(order => order.items.map(String)));
  return inventory().filter(item => !reserved.has(String(item.id)));
};
const canBuy = item => item && item.owner !== actor && shelf().some(row => row.id === item.id);
const option = (value, label) => `<option value="${h(value)}">${h(label)}</option>`;
const categoryOptions = categories.map(row => option(...row)).join('');
const heading = (title, content, narrow = false) => `<section class="wrap page ${narrow ? 'narrow' : ''}"><h1>${title}</h1>${content}</section>`;
const note = () => message ? `<p class="panel" role="status">${h(message)}</p>` : '';

function save(next) {
  localStorage.setItem(storeKey, JSON.stringify(next));
  state = next;
}

function card(item) {
  return `<article class="card"><a class="card-photo" href="#item/${item.id}">${item.image ? `<img src="${h(item.image)}" alt="${h(item.name)}" loading="lazy">` : '<span>暂无照片</span>'}</a>
    <div class="card-content"><p class="meta">${h(item.category)} · ${h(item.condition)}</p><h3><a href="#item/${item.id}">${h(item.name)}</a></h3><strong>${money(item.price)}</strong></div></article>`;
}

function home() {
  return `<section class="hero wrap"><div class="hero-copy"><p class="meta">校园二手循环商店</p><h1>轻装离校，<br>轻松入住。</h1><p>让一个人的离开，成为另一个人的开始。</p>
    <div class="actions"><a class="button" href="#sell">我要出售</a><a class="button secondary" href="#market">我要购买</a></div></div>
    <img src="./images/hero.webp" alt="暖色宿舍书桌旁的整理箱"></section>
    <section class="wrap page"><h2>从生活所需开始</h2><div class="category-grid">${categories.map(([id, label]) => `<a href="#market/${id}">${h(label)}</a>`).join('')}</div>
    <h2 class="section-top">现在可选购</h2><div class="grid">${shelf().slice(0, 4).map(card).join('')}</div></section>
    <section class="service-band"><div class="wrap page"><h2>为离校和入住留一点余地</h2><div class="service-grid">
      <article><h3>委托寄售</h3><p>交给 ExitBox 质检、保管和销售。</p><a href="#sell/consign">申请寄售</a></article>
      <article><h3>快速清仓</h3><p>批量登记闲置用品，确认报价后预约上门清点。</p><a href="#sell/clearance">申请清仓</a></article>
      <article><h3>AI 拍照出售</h3><p>从商品照片开始登记。</p><a href="#snap">拍照登记</a></article>
      <article><h3>AI 入住规划师</h3><p>按需求和预算，从在库商品中制定入住清单。</p><a href="#planner">制定清单</a></article>
    </div><p class="section-top"><a href="#guide">工作流程与常见问题</a></p></div></section>`;
}

function market(category) {
  const rows = shelf().filter(item => !category || item.categoryId === category);
  return heading('商品货架', `<form id="filters" class="filters"><label>关键词<input name="q" type="search" placeholder="搜台灯、教材等"></label>
    <label>品类<select name="category"><option value="">全部品类</option>${categories.map(([id, label]) => `<option value="${id}" ${id === category ? 'selected' : ''}>${h(label)}</option>`).join('')}</select></label>
    <label>排序<select name="sort"><option value="">默认顺序</option><option value="low">价格从低到高</option><option value="high">价格从高到低</option></select></label>
    <button type="submit">筛选</button></form><p id="market-count" class="meta" aria-live="polite">显示商品 · ${rows.length}</p>
    <div id="products" class="grid">${rows.map(card).join('')}</div>`);
}

function detail(item) {
  return heading(h(item.name), `${note()}<div class="detail"><div>${item.image ? `<img src="${h(item.image)}" alt="${h(item.name)}">` : '<p>暂无照片</p>'}${item.owner ? '' : '<p class="meta">商品图片为 AI 生成示意图</p>'}</div><div>
    <h2>${money(item.price)}</h2><p>${h(item.description)}</p><p>${h(item.category)} · ${h(item.condition)}</p>
    <div class="actions">${!actor ? '<a class="button" href="#account">登录后选购</a>' : customer() && canBuy(item) ? `<button data-action="add" data-id="${item.id}">加入购物车</button>` : '<span class="meta">当前不可选购</span>'}
    ${customer() ? `<button class="secondary" data-action="favorite" data-id="${item.id}">${favorites().includes(String(item.id)) ? '取消收藏' : '收藏'}</button>` : ''}
    <a class="button secondary" href="#market">返回货架</a></div></div></div>`);
}

function appointmentDates() {
  const now = Date.now();
  return Array.from({ length: 7 }, (_, index) => localDay.format(new Date(now + 86400000 * (index + 1))));
}

function cartPage() {
  if (!customer()) return heading('购物车', '<p>请登录顾客账号后选购。</p><a class="button" href="#account">去登录</a>', true);
  if (!cart().length) return heading('购物车', '<p>购物车还没有商品。</p><a class="button" href="#market">逛货架</a>', true);
  const lines = cart().map(productFor).filter(Boolean);
  return heading('购物车', `<form id="checkout" class="stack">${note()}<div class="panel scroll"><table><thead><tr><th>选择</th><th>照片</th><th>商品</th><th>价格</th><th>操作</th></tr></thead><tbody>
    ${lines.map(item => `<tr><td><input aria-label="选择${h(item.name)}" type="checkbox" name="products" value="${item.id}" ${canBuy(item) ? 'checked' : 'disabled'}></td><td>${item.image ? `<img class="thumb" src="${h(item.image)}" alt="">` : '—'}</td><td><a href="#item/${item.id}">${h(item.name)}</a>${canBuy(item) ? '' : '<div class="meta">暂不可选购</div>'}</td><td>${money(item.price)}</td><td><button type="button" class="secondary" data-action="remove" data-id="${item.id}">移除</button></td></tr>`).join('')}
    </tbody></table></div><div class="panel stack"><h2>预约交付</h2><div class="fields">
    <label>交付方式<select name="method"><option value="pickup">到点自提</option><option value="delivery">校园配送</option></select></label>
    <label id="pickup-point">选择自提服务点<select name="pickupPoint"><option>${pickupPoint}</option></select></label>
    <label id="delivery-address" hidden>校园配送地址<input name="address" maxlength="100" placeholder="请填写虚构地址" disabled></label>
    <label>预约日期<select name="date" required><option value="">请选择日期</option>${appointmentDates().map(date => option(date, date)).join('')}</select></label>
    <label>预约时段<select name="hour" required disabled><option value="">请先选择日期</option></select></label></div>
    <p>已选合计 <strong id="total">${money(lines.filter(canBuy).reduce((sum, item) => sum + item.price, 0))}</strong></p>
    <p class="error" role="alert"></p><div><button type="submit">确认并提交订单</button></div></div></form>`, true);
}

function sell(mode) {
  const valid = mode === 'consign' || mode === 'clearance';
  const isConsign = mode === 'consign';
  const title = isConsign ? '委托寄售' : '快速清仓';
  const choices = `<div class="actions"><a class="button secondary ${isConsign ? 'current' : ''}" href="#sell/consign">委托寄售</a>
    <a class="button secondary ${mode === 'clearance' ? 'current' : ''}" href="#sell/clearance">快速清仓</a></div>`;
  if (!valid) return heading('我要出售', `<p>选择出售方式后填写商品资料。</p>${choices}`, true);
  if (!customer()) return heading(title, `${choices}<p class="section-top"><a href="#account">登录</a>后可以提交申请。</p>`, true);
  const recent = state.sales.filter(entry => entry.actor === actor && entry.mode === mode);
  return heading(title, `${choices}${note()}<div class="section-top">${saleTable(recent, false, '尚未提交商品。')}</div>
    <form id="sale" class="panel stack section-top"><input type="hidden" name="mode" value="${mode}"><h2>商品资料</h2><div class="fields">
    <label>商品名称<input name="name" required maxlength="60"></label><label>品类<select name="category" required><option value="">请选择</option>${categoryOptions}</select></label>
    <label>商品类型<input name="type" required maxlength="60" placeholder="例如：显示器"></label><label>品牌<input name="brand" maxlength="40"></label>
    <label>数量<input name="quantity" type="number" min="1" max="99" step="1" value="1" required></label>
    <label>状态<select name="condition"><option>全新</option><option>使用过</option></select></label>
    <label>有效期限（选填）<input name="expiry" type="date"></label><label>期望售价（元）<input name="price" type="number" min=".01" max="100000" step=".01" required></label>
    </div>${isConsign && pendingPhoto ? `<div><img class="thumb" src="${h(pendingPhoto)}" alt="待提交的商品照片"><button type="button" class="secondary" data-action="discard-photo">移除照片</button></div>` : ''}
    <label>商品照片（选填，限 700 KB）<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
    ${isConsign ? '<label>商品说明<textarea name="description" maxlength="400"></textarea></label>' : ''}
    <p class="error" role="alert"></p><div><button>提交申请</button></div>
    ${isConsign ? '<dialog><h2>委托寄售约定</h2><p>申请须经审核和质检。默认寄售期为 180 天，到期后未出售的商品按约定报价的 40% 收购。</p><div class="actions"><button type="button" class="secondary" data-action="close-terms">返回</button><button type="button" data-action="accept-terms">确认并提交</button></div></dialog>' : ''}</form>`, true);
}

function actionButton(prefix, action, id, label) {
  return `<button type="button" class="secondary" data-action="${prefix}" data-change="${action}" data-id="${h(id)}">${label}</button>`;
}

function saleControls(row, review) {
  const actions = review ? ['reject', 'inspect', 'collect', 'publish'] : ['withdraw', 'accept', 'decline'];
  const buttons = actions.filter(key => saleActions[key].from === row.status)
    .map(key => actionButton('sale-state', key, row.id, saleActions[key].label)).join('');
  const quote = review && ['待审核', '审核通过'].includes(row.status) ? `<form class="quote" data-quote="${h(row.id)}">
    <label>运营报价（元）<input name="price" type="number" required min=".01" max="100000" step=".01" value="${(row.price / 100).toFixed(2)}"></label>
    <button>发送报价</button></form>` : '';
  if (!review && row.status === '待预约上门') return `<form class="quote" data-pickup="${h(row.id)}">
    <label>上门日期<select name="date" required>${appointmentDates().map(date => option(date, date)).join('')}</select></label>
    <label>上门时段<select name="hour" required>${checkoutHours.map(hour => option(hour + ':00', hour + ':00–' + (hour + 1) + ':00')).join('')}</select></label>
    <label>校园地址<input name="address" required maxlength="100"></label><button>预约上门</button></form>`;
  return quote || buttons ? quote + `<div class="actions">${buttons}</div>` : '—';
}

function saleTable(rows, review, empty = '暂时没有申请。') {
  return `<div class="panel scroll"><table><thead><tr><th>商品</th><th>方式</th><th>数量</th><th>期望售价</th><th>运营报价</th><th>状态</th><th>操作</th></tr></thead><tbody>
    ${rows.map(row => `<tr><td>${row.photo ? `<img class="thumb" src="${h(row.photo)}" alt="">` : ''}${h(row.name)}</td><td>${row.mode === 'consign' ? '寄售' : '清仓'}</td><td>${h(row.quantity)}</td><td>${money(row.price)}</td><td>${row.quote ? money(row.quote) : '—'}</td><td>${h(row.status)}${row.pickup ? `<div class="meta">${h(row.pickup.date)} ${h(row.pickup.hour)}<br>${h(row.pickup.address)}</div>` : ''}</td><td>${saleControls(row, review)}</td></tr>`).join('') || `<tr><td colspan="7">${empty}</td></tr>`}
    </tbody></table></div>`;
}

function orderTable(rows, mode = 'customer') {
  return `<div class="panel scroll"><table><thead><tr><th>商品</th><th>金额</th><th>交付预约</th><th>状态</th><th>操作</th></tr></thead><tbody>
    ${rows.map(order => {
      const status = orderState(order);
      const actions = mode === 'finance' ? ['pay', 'refund'] : mode === 'operations' ? ['handoff'] : ['cancel', 'requestRefund'];
      const buttons = actions.filter(key => orderActions[key].from === status)
        .map(key => actionButton('order-state', key, orderId(order), orderActions[key].label)).join('');
      return `<tr><td>${order.items.map(id => h(productFor(id)?.name)).join('、')}</td><td>${money(order.total)}</td>
        <td>${h(order.date)} ${h(order.hour)}<br>${h(order.place)}</td><td>${h(orderLabels[status])}</td><td>${buttons || '—'}</td></tr>`;
    }).join('') || '<tr><td colspan="5">暂无订单。</td></tr>'}
    </tbody></table></div>`;
}

function account() {
  if (!actor) return heading('登录', `<form id="login" class="panel stack">
    <label>邮箱<input name="email" type="email" autocomplete="username" required></label><label>密码<input name="password" type="password" autocomplete="current-password" required></label>
    <p class="error" role="alert"></p><div><button>登录</button></div></form>`, true);
  const orders = state.orders.filter(row => row.actor === actor);
  return heading('个人中心', `${note()}<div class="actions"><p>${accounts[actor]}</p><button class="secondary" data-action="logout">退出登录</button></div>
    <p><a href="#favorites">我的收藏</a> · <a href="#planner">入住清单</a></p>
    <h2 class="section-top">我的订单</h2>${orderTable(orders)}
    <h2 class="section-top">出售申请</h2>${saleTable(state.sales.filter(row => row.actor === actor), false)}`, true);
}

function ops(section) {
  if (!staff()) return account();
  const menu = [['intake', '寄售审核'], ['clearance', '清仓审核'], ['warehouse', '仓储与上架'], ['orders', '订单与交付']];
  if (actor === 'admin') menu.push(['finance', '付款与退款']);
  const view = menu.some(([id]) => id === section) ? section : 'intake';
  const rows = view === 'warehouse' ? state.sales.filter(row => ['待质检', '待上门清点', '已入库', '已上架'].includes(row.status)) :
    state.sales.filter(row => row.mode === (view === 'clearance' ? 'clearance' : 'consign'));
  return heading('运营后台', `${note()}<div class="actions"><p>${accounts[actor]}</p><button class="secondary" data-action="logout">退出登录</button></div>
    <nav class="actions" aria-label="运营导航">${menu.map(([id, label]) => `<a href="#ops/${id}" ${view === id ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
    <h2 class="section-top">${menu.find(([id]) => id === view)[1]}</h2>${view === 'finance' ? orderTable(state.orders, 'finance') :
      view === 'orders' ? orderTable(state.orders, 'operations') : saleTable(rows, true)}`);
}

function favoritesPage() {
  if (!customer()) return account();
  const items = favorites().map(productFor).filter(Boolean);
  return heading('我的收藏', items.length ? `<div class="grid">${items.map(card).join('')}</div>` : '<p>还没有收藏商品。</p>');
}

function planner(id) {
  if (!customer()) return heading('AI 入住规划师', '<p>按需求与预算，从在库商品里制定入住清单。</p><a class="button" href="#account">登录后保存清单</a>');
  const saved = state.plans.filter(plan => plan.actor === actor);
  const active = saved.find(plan => plan.id === id);
  const selected = active ? active.ids.map(productFor).filter(canBuy) : [];
  const total = selected.reduce((sum, item) => sum + item.price, 0);
  const missing = active?.missing.map(slug => categories.find(([key]) => key === slug)?.[1]).filter(Boolean) ?? [];
  const result = active ? `<section class="panel section-top"><h2>清单建议</h2>
    <p class="meta">库存匹配 · 按商品、需求与预算推荐</p><p>合计 <strong>${money(total)}</strong> · 剩余预算 ${money(active.input.budget - total)}</p>
    ${selected.length ? `<div class="grid">${selected.map(card).join('')}</div><div class="actions section-top"><button data-action="bundle" data-id="${active.id}">整套加入购物车</button><a href="#cart">查看购物车</a></div>` : '<p>当前没有符合条件的商品。</p>'}
    ${missing.length ? `<p class="section-top">暂缺或超出预算的品类 · ${h(missing.join('、'))}</p>` : ''}
    ${selected.length < active.ids.length ? '<p>部分商品已不可选购。</p>' : ''}</section>` : '';
  return heading('AI 入住规划师', `${note()}<p>用现有在库商品制定入住清单。</p><div class="detail">
    <form id="plan" class="panel stack"><h2>入住需求</h2><label>需求和优先购买商品<textarea name="needs" required maxlength="400" placeholder="例如台灯、教材和冬季保暖用品"></textarea></label>
    <div class="fields">
    <label>预算（元）<input name="budget" type="number" min=".01" max="100000" step=".01" required></label>
    <label>到校时间<input name="arrival" type="date"></label><label>入住时长<input name="stay" maxlength="40"></label>
    <label>季节<input name="season" maxlength="30"></label><label>住宿类型<input name="accommodation" maxlength="40"></label>
    <label>已有物品<input name="belongings" maxlength="150"></label></div><p class="error" role="alert"></p><div><button>生成并保存清单</button></div></form>
    <section class="panel"><h2>已保存清单</h2>${saved.length ? `<ul>${saved.map(plan => `<li><a href="#planner/${plan.id}">${h(localDate.format(new Date(plan.created)))} · ${h(plan.input.needs.slice(0, 24))}</a></li>`).join('')}</ul>` : '<p>暂无清单。</p>'}
    <form id="demand" class="stack"><h3>缺货需求</h3><label>想找的商品<input name="description" required maxlength="100"></label><div><button class="secondary">登记需求</button></div></form></section></div>${result}`);
}

function guide() {
  return heading('服务指南', `<div class="panel stack"><section><h2>选购和交付</h2><p>从商品货架加入购物车，勾选商品后选择自提或校园配送，依次选择日期和时段。</p></section>
    <section><h2>寄售和清仓</h2><p>提交申请并确认运营报价。寄售商品先质检再入库；清仓商品确认报价后清点入库。</p></section>
    <section><h2>账号与记录</h2><p>购物车、订单和申请保存在当前浏览器。需要查看同一笔申请的不同角色界面时，请在同一浏览器切换账号。</p><p>订单状态由后台确认，页面无需实际付款。</p></section></div>`, true);
}

function snap() {
  if (!customer()) return heading('AI 拍照出售', '<a class="button" href="#account">登录后登记</a>', true);
  return heading('AI 拍照出售', `<form id="snap" class="panel stack">
    <p class="meta">图片识别服务暂不可用。选择照片后，可以带入寄售表单并手动填写商品资料。</p>
    <label>选择商品照片<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required></label>
    <p class="error" role="alert"></p><div><button>带入寄售表单</button></div></form>`, true);
}

function render(focus = false) {
  const [view = 'home', id] = location.hash.slice(1).split('/');
  const item = view === 'item' && productFor(id);
  const routes = { market: () => market(id), sell: () => sell(id), planner: () => planner(id), guide, snap,
    cart: cartPage, account, favorites: favoritesPage, ops: () => ops(id), item: () => item ? detail(item) : market() };
  main.innerHTML = (Object.hasOwn(routes, view) ? routes[view] : home)();
  accountLink.textContent = staff() ? '运营后台' : actor ? '个人中心' : '登录';
  accountLink.href = staff() ? '#ops' : '#account';
  document.querySelectorAll('nav a').forEach(link => {
    if (link.closest('header')) link.hidden = staff() && view === 'ops' && link !== accountLink;
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (focus) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
}

function selectedProducts(form) {
  return new FormData(form).getAll('products').map(productFor).filter(item => canBuy(item) && cart().includes(String(item.id)));
}

function updateCheckout(form) {
  const delivery = form.elements.method.value === 'delivery';
  const address = form.elements.address;
  document.querySelector('#delivery-address').hidden = !delivery;
  document.querySelector('#pickup-point').hidden = delivery;
  address.disabled = !delivery;
  address.required = delivery;
  const hours = form.elements.hour;
  hours.disabled = !form.elements.date.value;
  hours.innerHTML = hours.disabled ? option('', '请先选择日期') :
    option('', '请选择时段') + checkoutHours.map(hour => option(hour + ':00', hour + ':00–' + (hour + 1) + ':00')).join('');
}

function readPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 700 * 1024) throw Error('请选择 700 KB 以内的 JPG、PNG 或 WebP 照片。');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result));
    reader.addEventListener('error', () => reject(Error('读取照片失败，请重新选择。')));
    reader.readAsDataURL(file);
  });
}

async function createSale(form) {
  const seller = actor;
  const data = new FormData(form);
  const file = data.get('photo');
  const photo = file.size ? await readPhoto(file) : data.get('mode') === 'consign' ? pendingPhoto : '';
  if (actor !== seller || !form.isConnected) return;
  const row = { id: crypto.randomUUID(), actor: seller, name: data.get('name'), mode: data.get('mode'), quantity: Number(data.get('quantity')),
    category: data.get('category'), type: data.get('type'), brand: data.get('brand'), condition: data.get('condition'), expiry: data.get('expiry'),
    price: Math.round(Number(data.get('price')) * 100), description: data.get('description'), photo, status: '待审核' };
  save({ ...state, sales: [row, ...state.sales] });
  if (row.mode === 'consign') pendingPhoto = '';
  message = '申请已提交，等待审核。';
  render();
}

function formError(form, text) {
  form.querySelector('.error').textContent = text;
}

main.addEventListener('submit', async event => {
  const form = event.target;
  event.preventDefault();
  const data = new FormData(form);
  if (form.id === 'filters') {
    const query = data.get('q').trim().toLowerCase();
    const category = data.get('category');
    const matches = shelf().filter(item => (!category || item.categoryId === category) &&
      (item.name + item.description + item.category).toLowerCase().includes(query));
    if (data.get('sort')) matches.sort((a, b) => data.get('sort') === 'low' ? a.price - b.price : b.price - a.price);
    document.querySelector('#products').innerHTML = matches.map(card).join('');
    document.querySelector('#market-count').textContent = '显示商品 · ' + matches.length;
  } else if (form.id === 'login') {
    const [name, domain] = data.get('email').trim().toLowerCase().split('@');
    if (domain !== 'demo.exitbox.test' || !Object.hasOwn(accounts, name) || data.get('password') !== 'ExitBoxDemo2026!') {
      formError(form, '邮箱或密码不正确。');
      return;
    }
    actor = name;
    sessionStorage.setItem(storeKey, actor);
    if (staff()) location.hash = 'ops';
    else render();
  } else if (form.id === 'checkout') {
    state = load();
    const chosen = selectedProducts(form);
    if (!chosen.length) { formError(form, '请至少勾选一件商品。'); return; }
    const items = chosen.map(item => String(item.id));
    const order = { id: crypto.randomUUID(), actor, items, status: 'reserved', created: Date.now(), date: data.get('date'), hour: data.get('hour'),
      place: data.get('method') === 'pickup' ? pickupPoint : data.get('address'), total: chosen.reduce((sum, item) => sum + item.price, 0) };
    try { save({ ...state, carts: { ...state.carts, [actor]: cart().filter(id => !items.includes(id)) }, orders: [order, ...state.orders] }); }
    catch { formError(form, '当前浏览器无法保存，请检查浏览器存储空间。'); return; }
    message = '订单已提交，等待确认。';
    location.hash = 'account';
  } else if (form.id === 'sale') {
    if (data.get('mode') === 'consign') form.querySelector('dialog').showModal();
    else {
      const button = event.submitter ?? form.querySelector('button');
      button.disabled = true;
      try { await createSale(form); }
      catch (error) { formError(form, error.message); }
      finally { button.disabled = false; }
    }
  } else if (form.id === 'plan' && customer()) {
    const input = { ...Object.fromEntries(data), budget: Math.round(Number(data.get('budget')) * 100) };
    const plan = { ...buildPlan(shelf().filter(canBuy), input), input, id: crypto.randomUUID(), actor, created: Date.now() };
    try { save({ ...state, plans: [plan, ...state.plans] }); }
    catch { formError(form, '当前浏览器无法保存清单。'); return; }
    location.hash = 'planner/' + plan.id;
  } else if (form.id === 'snap' && customer()) {
    try { pendingPhoto = await readPhoto(data.get('photo')); }
    catch (error) { formError(form, error.message); return; }
    location.hash = 'sell/consign';
  } else if (form.id === 'demand' && customer()) {
    save({ ...state, demands: [{ actor, description: data.get('description'), created: Date.now() }, ...state.demands] });
    message = '已登记缺货需求。';
    render();
  } else if (form.dataset.quote && staff()) {
    const target = form.dataset.quote;
    const quote = Math.round(Number(data.get('price')) * 100);
    const sales = state.sales.map(row => row.id === target && ['待审核', '审核通过'].includes(row.status) ?
      { ...row, quote, status: '待确认报价' } : row);
    save({ ...state, sales });
    render();
  } else if (form.dataset.pickup && customer()) {
    const pickup = { date: data.get('date'), hour: data.get('hour'), address: data.get('address') };
    const sales = state.sales.map(row => row.id === form.dataset.pickup && row.actor === actor && row.status === '待预约上门' ?
      { ...row, pickup, status: '待上门清点' } : row);
    save({ ...state, sales });
    render();
  }
});

main.addEventListener('change', event => {
  const form = event.target.form;
  if (form?.id !== 'checkout') return;
  if (event.target.name === 'products') document.querySelector('#total').textContent =
    money(selectedProducts(form).reduce((sum, product) => sum + product.price, 0));
  if (event.target.name === 'date' || event.target.name === 'method') updateCheckout(form);
});

main.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const { action, id, change } = target.dataset;
  if (action === 'logout') {
    sessionStorage.removeItem(storeKey);
    actor = null;
    pendingPhoto = '';
    if (location.hash === '#account') render();
    else location.hash = 'account';
  } else if (action === 'add' || action === 'remove') {
    if (!customer() || (action === 'add' && !canBuy(productFor(id)))) return;
    const ids = action === 'add' ? [...new Set([...cart(), id])] : cart().filter(value => value !== id);
    save({ ...state, carts: { ...state.carts, [actor]: ids } });
    message = action === 'add' ? '已加入购物车。' : '已移除商品。';
    render();
  } else if (action === 'bundle' && customer()) {
    const plan = state.plans.find(row => row.id === id && row.actor === actor);
    if (!plan) return;
    const availableIds = plan.ids.map(productFor).filter(canBuy).map(item => String(item.id));
    save({ ...state, carts: { ...state.carts, [actor]: [...new Set([...cart(), ...availableIds])] } });
    message = '清单已加入购物车。';
    render();
  } else if (action === 'favorite' && customer() && productFor(id)) {
    const ids = favorites();
    save({ ...state, favorites: { ...state.favorites, [actor]: ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id] } });
    render();
  } else if (action === 'discard-photo') {
    pendingPhoto = '';
    target.parentElement.remove();
  } else if (action === 'sale-state') {
    const move = saleActions[change];
    const staffOnly = ['reject', 'inspect', 'collect', 'publish'].includes(change);
    if (!move || (staffOnly ? !staff() : !customer())) return;
    const sales = state.sales.map(row => row.id === id && row.status === move.from && (staffOnly || row.actor === actor) ?
      { ...row, status: move.to ?? (row.mode === 'consign' ? '待质检' : '待预约上门') } : row);
    save({ ...state, sales });
    render();
  } else if (action === 'order-state') {
    const move = orderActions[change];
    const customerAction = ['cancel', 'requestRefund'].includes(change);
    if (!move || (customerAction ? !customer() : change === 'handoff' ? !staff() : actor !== 'admin')) return;
    const orders = state.orders.map(order => orderId(order) === id && orderState(order) === move.from &&
      (!customerAction || order.actor === actor) ? { ...order, status: move.to } : order);
    save({ ...state, orders });
    render();
  } else if (action === 'close-terms') target.closest('dialog').close();
  else if (action === 'accept-terms') {
    const form = target.closest('form');
    target.disabled = true;
    try { await createSale(form); }
    catch (error) { target.closest('dialog').close(); formError(form, error.message); }
    finally { target.disabled = false; }
  }
});

window.addEventListener('hashchange', () => {
  if (location.hash !== '#account') message = '';
  render(true);
});
window.addEventListener('storage', event => {
  if (event.key === storeKey) {
    state = load();
    if (!main.contains(document.activeElement) || document.activeElement === main) render();
  }
});
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});
render();
