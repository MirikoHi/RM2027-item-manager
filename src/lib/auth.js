import { createHash } from 'crypto';

// 特权操作人标识：{修改人}({修改人+密钥 合并 sha256 前 8 位})
// 只有修改人="miriko" 且对应密钥哈希前 8 位为 "4d892a4d" 时匹配
export const PRIVILEGED_MODIFIER = 'miriko(4d892a4d)';

// 计算修改人落库格式：{修改人}({修改人+密钥 合并 sha256 前 8 位})，哈希计算只发生在后端
export function computeModifier(operator, secret) {
  const digest = createHash('sha256').update(`${operator}${secret}`).digest('hex');
  return `${operator}(${digest.slice(0, 8)})`;
}

// 判断是否特权操作人
export function isPrivileged(operator, secret) {
  return Boolean(operator && secret) && computeModifier(operator, secret) === PRIVILEGED_MODIFIER;
}
