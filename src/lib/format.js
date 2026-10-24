// 低库存阈值：数量低于该值视为库存偏低
export const LOW_STOCK_THRESHOLD = 10;

// 展示层的小工具：只做解析与格式化，不改动库存数据
export function parseTimestamp(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return { date: '', time: '', raw: '' };

  const match = raw.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/);
  if (!match) return { date: raw, time: '', raw };

  return { date: match[1], time: match[2], raw };
}

// 修改人形如 "miriko(4d892a4d)"，拆成昵称与哈希，哈希只用于 title 提示
export function parseModifier(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return { name: '', hash: '', raw: '' };

  const open = raw.indexOf('(');
  if (open > 0 && raw.endsWith(')')) {
    return { name: raw.slice(0, open), hash: raw.slice(open + 1, -1), raw };
  }

  return { name: raw, hash: '', raw };
}

export function formatCount(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('zh-CN') : '0';
}
