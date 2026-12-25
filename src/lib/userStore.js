import fs from 'fs';
import path from 'path';
import { format } from 'date-fns';
import { hashCredential, isPrivileged } from '@/lib/auth';

// 注册名单保存在 data/users.json，每条记录包含：用户名、哈希、注册时间
// 哈希为 用户名+密钥 完整 sha256，不存明文密钥
const USERS_PATH = path.join(process.cwd(), 'data', 'users.json');

function ensureUsersFile() {
  const dir = path.dirname(USERS_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(USERS_PATH)) {
    fs.writeFileSync(USERS_PATH, '[]', 'utf8');
  }
}

export function readUsers() {
  try {
    ensureUsersFile();
    const parsed = JSON.parse(fs.readFileSync(USERS_PATH, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.map((user) => ({
      用户名: user.用户名 ?? user.操作人 ?? '',
      哈希: user.哈希 ?? '',
      注册时间: user.注册时间 ?? '',
    }));
  } catch (error) {
    console.error('🔥 [注册名单读取失败]:', error);
    return [];
  }
}

function writeUsers(users) {
  ensureUsersFile();
  fs.writeFileSync(USERS_PATH, JSON.stringify(users, null, 2), 'utf8');
}

// 注册邀请码
export const INVITE_CODE = 'IP5306';

// 注册：用户名唯一，密钥只保存哈希，必须提供正确邀请码
export function registerUser(operator, secret, inviteCode) {
  const name = String(operator ?? '').trim();
  const key = String(secret ?? '');

  if (!name) {
    return { success: false, message: '请填写用户名' };
  }
  if (String(inviteCode ?? '').trim() !== INVITE_CODE) {
    return { success: false, message: '邀请码不正确' };
  }
  if (name.length > 32 || /[()\s]/.test(name)) {
    return { success: false, message: '用户名不能包含空格或括号，且不超过 32 个字符' };
  }
  if (!key.trim()) {
    return { success: false, message: '请填写密钥' };
  }

  const users = readUsers();
  if (users.some((user) => user.用户名 === name)) {
    return { success: false, message: `用户名「${name}」已注册，请更换` };
  }

  users.push({
    用户名: name,
    哈希: hashCredential(name, key),
    注册时间: format(new Date(), 'yyyy-MM-dd HH:mm:ss'),
  });
  writeUsers(users);

  return { success: true, message: `注册成功：${name}，现在可以使用该用户名与密钥操作` };
}

// 是否已注册：用户名与密钥哈希同时匹配
export function isRegistered(operator, secret) {
  const name = String(operator ?? '').trim();
  if (!name || !String(secret ?? '').trim()) return false;
  const digest = hashCredential(name, secret);
  return readUsers().some((user) => user.用户名 === name && user.哈希 === digest);
}

// 可执行写入操作：已注册用户，或哈希匹配 PRIVILEGED_HASH 的特权操作人（特权判断不变）
export function isAuthorized(operator, secret) {
  return isPrivileged(operator, secret) || isRegistered(operator, secret);
}
