import { products } from './catalog.js?v=2';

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
  try { return JSON.parse(localStorage.getItem(storeKey)) ?? { carts: {}, orders: [], sales: [] }; }
  catch { return { carts: {}, orders: [], sales: [] }; }
}
let state = load();
let actor = sessionStorage.getItem(storeKey);
let message = '';
const h = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const money = fen => '¥' + (fen / 100).toFixed(2);
const cart = () => state.carts[actor] ?? [];
const staff = () => actor === 'staff' || actor === 'admin';
const productFor = id => products.find(item => item.id === Number(id));
const option = (value, label) => `<option value="${h(value)}">${h(label)}</option>`;
const categoryOptions = categories.map(row => option(...row)).join('');
const heading = (title, content, narrow = false) => `<section class="wrap page ${narrow ? 'narrow' : ''}"><h1>${title}</h1>${content}</section>`;
const note = () => message ? `<p class="panel" role="status">${h(message)}</p>` : '';

function save(next) {
  localStorage.setItem(storeKey, JSON.stringify(next));
  state = next;
}

function card(item) {
  return `<article class="card"><a href="#item/${item.id}"><img src="${item.image}" alt="${h(item.name)}" loading="lazy"></a>
    <div class="card-content"><p class="meta">${h(item.category)} · ${h(item.condition)}</p><h3><a href="#item/${item.id}">${h(item.name)}</a></h3><strong>${money(item.price)}</strong></div></article>`;
}

function home() {
  return `<section class="hero wrap"><div class="hero-copy"><h1>轻装离校<br>轻松入住</h1><p>在校园里给闲置用品找到下一位同学。</p>
    <div class="actions"><a class="button" href="#market">逛商品货架</a><a class="button secondary" href="#sell">我要出售</a></div></div>
    <img src="./images/hero.webp" alt="暖色宿舍书桌旁的整理箱"></section><section class="wrap page"><h2>校园闲置好物</h2><div class="grid">${products.slice(0, 4).map(card).join('')}</div></section>`;
}

function market() {
  return heading('商品货架', `<form id="filters" class="filters"><label>关键词<input name="q" type="search" placeholder="搜台灯、教材等"></label>
    <label>品类<select name="category"><option value="">全部品类</option>${categoryOptions}</select></label>
    <label>排序<select name="sort"><option value="">默认顺序</option><option value="low">价格从低到高</option><option value="high">价格从高到低</option></select></label>
    <button type="submit">筛选</button></form><p id="market-count" class="meta" aria-live="polite">显示商品 · ${products.length}</p>
    <div id="products" class="grid">${products.map(card).join('')}</div>`);
}

function detail(item) {
  return heading(h(item.name), `${note()}<div class="detail"><img src="${item.image}" alt="${h(item.name)}"><div>
    <p class="meta">课堂演示 · AI 生成示意图</p><h2>${money(item.price)}</h2><p>${h(item.description)}</p><p>${h(item.category)} · ${h(item.condition)}</p>
    <div class="actions">${actor && !staff() ? `<button data-action="add" data-id="${item.id}">加入购物车</button>` : '<a class="button" href="#account">登录后选购</a>'}
    <a class="button secondary" href="#market">返回货架</a></div></div></div>`);
}

function appointmentDates() {
  const now = Date.now();
  return Array.from({ length: 7 }, (_, index) => localDay.format(new Date(now + 86400000 * (index + 1))));
}

function cartPage() {
  if (!actor || staff()) return heading('购物车', '<p>请用买家或卖家演示账号登录。</p><a class="button" href="#account">去登录</a>', true);
  if (!cart().length) return heading('购物车', '<p>购物车还没有商品。</p><a class="button" href="#market">逛货架</a>', true);
  const lines = cart().map(productFor).filter(Boolean);
  return heading('购物车', `<form id="checkout" class="stack">${note()}<div class="panel scroll"><table><thead><tr><th>选择</th><th>照片</th><th>商品</th><th>价格</th><th>操作</th></tr></thead><tbody>
    ${lines.map(item => `<tr><td><input aria-label="选择${h(item.name)}" type="checkbox" name="products" value="${item.id}" checked></td><td><img class="thumb" src="${item.image}" alt=""></td><td><a href="#item/${item.id}">${h(item.name)}</a></td><td>${money(item.price)}</td><td><button type="button" class="secondary" data-action="remove" data-id="${item.id}">移除</button></td></tr>`).join('')}
    </tbody></table></div><div class="panel stack"><h2>预约交付</h2><div class="fields">
    <label>交付方式<select name="method"><option value="pickup">到点自提</option><option value="delivery">校园配送</option></select></label>
    <label id="pickup-point">选择自提服务点<select name="pickupPoint"><option>${pickupPoint}</option></select></label>
    <label id="delivery-address" hidden>校园配送地址<input name="address" maxlength="100" placeholder="请填写虚构地址" disabled></label>
    <label>预约日期<select name="date" required><option value="">请选择日期</option>${appointmentDates().map(date => option(date, date)).join('')}</select></label>
    <label>预约时段<select name="hour" required disabled><option value="">请先选择日期</option></select></label></div>
    <p>已选合计 <strong id="total">${money(lines.reduce((sum, item) => sum + item.price, 0))}</strong></p>
    <p class="error" role="alert"></p><div><button type="submit">确认演示订单</button></div></div></form>`, true);
}

function sell(mode) {
  const valid = mode === 'consign' || mode === 'clearance';
  const isConsign = mode === 'consign';
  const title = isConsign ? '委托寄售' : '快速清仓';
  const choices = `<div class="actions"><a class="button secondary ${isConsign ? 'current' : ''}" href="#sell/consign">委托寄售</a>
    <a class="button secondary ${mode === 'clearance' ? 'current' : ''}" href="#sell/clearance">快速清仓</a></div>`;
  if (!valid) return heading('我要出售', `<p>选择出售方式后填写商品资料。</p>${choices}`, true);
  if (!actor || staff()) return heading(title, `${choices}<p class="section-top"><a href="#account">登录演示账号</a>后可以提交申请。</p>`, true);
  const recent = state.sales.filter(entry => entry.actor === actor && entry.mode === mode);
  return heading(title, `${choices}${note()}<div class="section-top">${saleTable(recent, false, '尚未提交商品。')}</div>
    <form id="sale" class="panel stack section-top"><input type="hidden" name="mode" value="${mode}"><h2>商品资料</h2><div class="fields">
    <label>商品名称<input name="name" required maxlength="60"></label><label>品类<select name="category" required><option value="">请选择</option>${categoryOptions}</select></label>
    <label>商品类型<input name="type" required maxlength="60" placeholder="例如：显示器"></label><label>品牌<input name="brand" maxlength="40"></label>
    <label>数量<input name="quantity" type="number" min="1" max="99" step="1" value="1" required></label>
    <label>状态<select name="condition"><option>全新</option><option>使用过</option></select></label>
    <label>有效期限（选填）<input name="expiry" type="date"></label><label>期望售价（元）<input name="price" type="number" min=".01" max="100000" step=".01" required></label>
    </div><label>商品照片（选填，限 700 KB）<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
    ${isConsign ? '<label>商品说明<textarea name="description" maxlength="400"></textarea></label>' : ''}
    <p class="error" role="alert"></p><div><button>提交申请</button></div>
    ${isConsign ? '<dialog><h2>委托寄售约定</h2><p>申请须经审核和质检。演示默认寄售期为 180 天，到期仍未出售时按约定报价的 40% 模拟收购。</p><div class="actions"><button type="button" class="secondary" data-action="close-terms">返回</button><button type="button" data-action="accept-terms">确认并提交</button></div></dialog>' : ''}</form>`, true);
}

function saleTable(rows, review, empty = '暂时没有申请。') {
  return `<div class="panel scroll"><table><thead><tr><th>商品</th><th>方式</th><th>数量</th><th>期望售价</th><th>状态</th><th>操作</th></tr></thead><tbody>
    ${rows.map(row => `<tr><td>${row.photo ? `<img class="thumb" src="${h(row.photo)}" alt="">` : ''}${h(row.name)}</td><td>${row.mode === 'consign' ? '寄售' : '清仓'}</td><td>${row.quantity}</td><td>${money(row.price)}</td><td>${h(row.status)}</td><td>${row.status !== '待审核' ? '—' : review ? `<div class="actions"><button class="secondary" data-action="review" data-id="${row.id}" data-decision="审核通过">通过</button><button class="secondary" data-action="review" data-id="${row.id}" data-decision="未通过">拒绝</button></div>` : `<button class="secondary" data-action="withdraw" data-id="${row.id}">撤回</button>`}</td></tr>`).join('') || `<tr><td colspan="6">${empty}</td></tr>`}
    </tbody></table></div>`;
}

function account() {
  if (!actor) return heading('登录', `<form id="login" class="panel stack"><p>课堂试用账号使用本地演示密码。可用邮箱为 buyer、seller、staff 或 admin 加 @demo.exitbox.test。</p>
    <label>邮箱<input name="email" type="email" autocomplete="username" required></label><label>密码<input name="password" type="password" autocomplete="current-password" required></label>
    <p class="error" role="alert"></p><div><button>登录</button></div></form>`, true);
  const orders = state.orders.filter(row => row.actor === actor);
  return heading('个人中心', `${note()}<div class="actions"><p>${accounts[actor]} · 演示账号</p><button class="secondary" data-action="logout">退出登录</button></div>
    <h2 class="section-top">我的订单</h2><div class="panel scroll"><table><thead><tr><th>商品</th><th>总价</th><th>预约</th><th>状态</th></tr></thead><tbody>
    ${orders.map(order => `<tr><td>${order.items.map(id => h(productFor(id)?.name)).join('、')}</td><td>${money(order.total)}</td><td>${h(order.date)} ${h(order.hour)} · ${h(order.place)}</td><td>已预约</td></tr>`).join('') || '<tr><td colspan="4">还没有订单。</td></tr>'}</tbody></table></div>
    <h2 class="section-top">出售申请</h2>${saleTable(state.sales.filter(row => row.actor === actor), false)}`, true);
}

function ops() {
  if (!staff()) return account();
  return heading('运营后台', `${note()}<div class="actions"><p>${accounts[actor]} · 课堂演示</p><button class="secondary" data-action="logout">退出登录</button></div>
    <h2 class="section-top">出售申请</h2>${saleTable(state.sales, true)}
    <h2 class="section-top">预约订单</h2><div class="panel scroll"><table><thead><tr><th>创建时间</th><th>商品</th><th>金额</th><th>地点</th></tr></thead><tbody>
    ${state.orders.map(order => `<tr><td>${localDate.format(new Date(order.created))}</td><td>${order.items.map(id => h(productFor(id)?.name)).join('、')}</td><td>${money(order.total)}</td><td>${h(order.place)}</td></tr>`).join('') || '<tr><td colspan="4">暂时没有订单。</td></tr>'}</tbody></table></div>`);
}

function render(focus = false) {
  const [view = 'home', id] = location.hash.slice(1).split('/');
  const item = view === 'item' && productFor(id);
  const routes = { market, sell: () => sell(id), cart: cartPage, account, ops, item: () => item ? detail(item) : market() };
  main.innerHTML = (Object.hasOwn(routes, view) ? routes[view] : home)();
  accountLink.textContent = staff() ? '运营后台' : actor ? '个人中心' : '登录';
  accountLink.href = staff() ? '#ops' : '#account';
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (focus) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
}

function selectedProducts(form) {
  return new FormData(form).getAll('products').map(productFor).filter(item => item && cart().includes(item.id));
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

async function createSale(form) {
  const data = new FormData(form);
  const file = data.get('photo');
  let photo = '';
  if (file.size) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 700 * 1024) throw Error('请上传 700 KB 以内的 JPG、PNG 或 WebP 照片。');
    const bytes = new Uint8Array(await file.arrayBuffer());
    photo = 'data:' + file.type + ';base64,' + btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
  }
  const row = { id: crypto.randomUUID(), actor, name: data.get('name'), mode: data.get('mode'), quantity: Number(data.get('quantity')),
    category: data.get('category'), type: data.get('type'), brand: data.get('brand'), condition: data.get('condition'), expiry: data.get('expiry'),
    price: Math.round(Number(data.get('price')) * 100), description: data.get('description'), photo, status: '待审核' };
  save({ ...state, sales: [row, ...state.sales] });
  message = '申请已保存。可以在本浏览器切换运营账号查看审核。';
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
    const matches = products.filter(item => (!category || item.categoryId === category) &&
      (item.name + item.description + item.category).toLowerCase().includes(query));
    if (data.get('sort')) matches.sort((a, b) => data.get('sort') === 'low' ? a.price - b.price : b.price - a.price);
    document.querySelector('#products').innerHTML = matches.map(card).join('');
    document.querySelector('#market-count').textContent = '显示商品 · ' + matches.length;
  } else if (form.id === 'login') {
    const [name, domain] = data.get('email').trim().toLowerCase().split('@');
    if (domain !== 'demo.exitbox.test' || !Object.hasOwn(accounts, name) || data.get('password') !== 'ExitBoxDemo2026!') {
      formError(form, '演示邮箱或密码不正确。');
      return;
    }
    actor = name;
    sessionStorage.setItem(storeKey, actor);
    if (staff()) location.hash = 'ops';
    else render();
  } else if (form.id === 'checkout') {
    const chosen = selectedProducts(form);
    if (!chosen.length) { formError(form, '请至少勾选一件商品。'); return; }
    const items = chosen.map(item => item.id);
    const order = { actor, items, created: Date.now(), date: data.get('date'), hour: data.get('hour'),
      place: data.get('method') === 'pickup' ? pickupPoint : data.get('address'), total: chosen.reduce((sum, item) => sum + item.price, 0) };
    try { save({ ...state, carts: { ...state.carts, [actor]: cart().filter(id => !items.includes(id)) }, orders: [order, ...state.orders] }); }
    catch { formError(form, '当前浏览器无法保存，请检查浏览器存储空间。'); return; }
    message = '演示订单已保存，无需付款。';
    location.hash = 'account';
  } else if (form.id === 'sale') {
    if (data.get('mode') === 'consign') form.querySelector('dialog').showModal();
    else {
      try { await createSale(form); }
      catch (error) { formError(form, error.message); }
    }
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
  const { action, id, decision } = target.dataset;
  if (action === 'logout') {
    sessionStorage.removeItem(storeKey);
    actor = null;
    if (location.hash === '#account') render();
    else location.hash = 'account';
  } else if (action === 'add' || action === 'remove') {
    const ids = action === 'add' ? [...new Set([...cart(), Number(id)])] : cart().filter(value => value !== Number(id));
    save({ ...state, carts: { ...state.carts, [actor]: ids } });
    message = action === 'add' ? '已加入购物车。' : '已移除商品。';
    render();
  } else if (action === 'review' || action === 'withdraw') {
    const sales = state.sales.map(row => row.id === id ? { ...row, status: decision ?? '已撤回' } : row);
    save({ ...state, sales });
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
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});
render();
