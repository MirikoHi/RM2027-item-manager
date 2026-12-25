import { NextResponse } from 'next/server';
import { registerUser } from '@/lib/userStore';

// 注册接口：注册名单写入 data/users.json，密钥仅以哈希形式保存
export async function POST(request) {
  try {
    const { operator = '', secret = '', inviteCode = '' } = await request.json();
    const result = registerUser(operator, secret, inviteCode);
    if (!result.success) {
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
