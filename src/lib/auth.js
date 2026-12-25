import { createHash } from 'crypto';

// 特权操作人：修改人 + 密钥 合并后的完整 sha256 值（64 位十六进制）
export const PRIVILEGED_HASH = '4d892a4d2a24c8992ebe909d6b9d6ea46cfc67bc2ff7980293851e976deeeb12';

// 计算 修改人+密钥 合并的完整 sha256（保持原有计算方式不变）
export function hashCredential(operator, secret) {
  return createHash('sha256').update(`${operator ?? ''}${secret ?? ''}`).digest('hex');
}

// 计算修改人落库格式：{修改人}({修改人+密钥 合并 sha256 前 8 位})，哈希计算只发生在后端
export function computeModifier(operator, secret) {
  return `${operator}(${hashCredential(operator, secret).slice(0, 8)})`;
}

// 判断是否特权操作人：完整 sha256 值精确匹配（特权判断逻辑保持不变）
export function isPrivileged(operator, secret) {
  return Boolean(operator && secret) &&
    hashCredential(operator, secret) === PRIVILEGED_HASH;
}
