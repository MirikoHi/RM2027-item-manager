import { NextResponse } from 'next/server';
import { isPrivileged } from '@/lib/auth';

// 权限查询：根据 修改人 + 密钥 判断当前操作人是否为特权操作人
// 判断逻辑（哈希、特权标识）只发生在后端，前端只能拿到布尔结果
export async function POST(request) {
  try {
    const { operator = '', secret = '' } = await request.json();
    return NextResponse.json({ success: true, privileged: isPrivileged(operator, secret) });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
