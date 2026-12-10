export const orderLabels = {
  reserved: '待确认付款', paid: '待交付', fulfilled: '已完成', cancelled: '已取消', refundPending: '退款待核验', refunded: '已退款'
};

export const orderActions = {
  pay: { from: 'reserved', to: 'paid', label: '确认付款' },
  handoff: { from: 'paid', to: 'fulfilled', label: '确认交付' },
  cancel: { from: 'reserved', to: 'cancelled', label: '取消订单' },
  requestRefund: { from: 'paid', to: 'refundPending', label: '申请退款' },
  refund: { from: 'refundPending', to: 'refunded', label: '确认退款' }
};

export const saleActions = {
  accept: { from: '待确认报价', label: '接受报价' },
  decline: { from: '待确认报价', to: '已拒绝报价', label: '拒绝报价' },
  withdraw: { from: '待审核', to: '已撤回', label: '撤回' },
  inspect: { from: '待质检', to: '已入库', label: '质检通过并入库' },
  collect: { from: '待上门清点', to: '已入库', label: '确认清点并入库' },
  publish: { from: '已入库', to: '已上架', label: '上架' },
  reject: { from: '待审核', to: '未通过', label: '拒绝' }
};

const keywords = {
  study: ['学习', '书桌', '灯', 'study', 'desk', 'lamp'],
  dorm: ['宿舍', '衣架', '洗衣', '收纳', 'dorm', 'closet', 'storage'],
  appliances: ['电器', '风扇', '水壶', '加湿', 'kettle', 'fan', 'humidifier'],
  tech: ['数码', '键盘', '电脑', '显示器', '鼠标', 'keyboard', 'computer', 'usb'],
  winter: ['冬', '冷', '保暖', 'winter', 'cold'],
  sport: ['运动', '球', '瑜伽', 'sport', 'fitness', 'yoga'],
  travel: ['行李', '出行', '旅行', '雨伞', 'travel', 'suitcase'],
  books: ['书', '教材', '考试', 'textbook', 'books']
};

export function buildPlan(items, input) {
  const text = [input.needs, input.season, input.accommodation].join(' ').toLowerCase();
  const exact = items.filter(item => text.includes(item.name.toLowerCase()));
  const target = Object.keys(keywords).filter(category => keywords[category].some(word => text.includes(word)));
  const excluded = (input.belongings || '').toLowerCase();
  const matches = items.filter(item => !excluded.includes(item.name.toLowerCase()) && (!target.length ||
    target.includes(item.categoryId) || exact.includes(item)));
  const sorted = matches.sort((left, right) => Number(exact.includes(right)) - Number(exact.includes(left)) || left.price - right.price);
  const chosen = [];
  const represented = new Set();
  const names = new Set();
  let remaining = input.budget;
  for (const item of sorted) {
    if (item.price > remaining || names.has(item.name) || (represented.has(item.categoryId) && !exact.includes(item))) continue;
    chosen.push(item.id);
    represented.add(item.categoryId);
    names.add(item.name);
    remaining -= item.price;
  }
  return { ids: chosen, missing: target.filter(category => !represented.has(category)) };
}
