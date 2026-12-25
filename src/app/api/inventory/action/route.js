import { computeModifier, isPrivileged } from '@/lib/auth';
import { isAuthorized } from '@/lib/userStore';
import { NextResponse } from 'next/server';
import { readInventory, writeInventory } from '@/lib/excelUtils';
import { format } from 'date-fns';

// 与下方实际变更处理一致的匹配规则：编号完全一致，或（名称+封装）同时一致
function findExistingIndex(inventory, item) {
  return inventory.findIndex(
    (i) => (i.编号 && i.编号 === item.编号) || (i.名称 === item.名称 && i.封装 === item.封装)
  );
}

// 构建导入预览：逐条匹配当前库存，计算数量变更（只读，不写入库存）
// 同一型号多行时按顺序模拟，与下方实际变更处理保持一致
function buildPreview(action, items, inventory) {
  const sim = new Map(); // 库存下标 -> 模拟后的当前数量
  return items.map((it) => {
    const qty = Number(it.数量) || 0;
    const idx = findExistingIndex(inventory, it);
    let currentQty = idx >= 0 ? Number(inventory[idx].数量) || 0 : 0;
    if (idx >= 0 && sim.has(idx)) currentQty = sim.get(idx);

    // 货架：优先用导入/编辑值；未填写且匹配到库存行时显示当前货架（出库用于展示所在货架）
    const shelf = it.货架 && String(it.货架).trim() ? it.货架 : idx >= 0 ? inventory[idx].货架 || '' : '';

    if (action === 'inbound') {
      const status = idx >= 0 ? 'ok' : 'new';
      const afterQty = currentQty + qty;
      if (idx >= 0) sim.set(idx, afterQty);
      return { ...it, 货架: shelf, status, currentQty, afterQty, checked: true, disabled: false };
    }

    // outbound
    if (idx < 0) {
      return { ...it, 货架: shelf, status: 'notfound', currentQty: 0, afterQty: null, checked: false, disabled: true };
    }
    if (currentQty < qty) {
      return { ...it, 货架: shelf, status: 'insufficient', currentQty, afterQty: null, checked: false, disabled: true };
    }
    const afterQty = currentQty - qty;
    sim.set(idx, afterQty);
    return { ...it, 货架: shelf, status: 'ok', currentQty, afterQty, checked: true, disabled: false };
  });
}

export async function POST(request) {
  try {
    const { action, items, operator = '系统操作', secret = '', preview = false } = await request.json();
    const inventory = readInventory();

    // 预览模式：只计算并返回数量变更，不写入库存
    if (preview) {
      const previewItems = buildPreview(action, items, inventory);
      return NextResponse.json({ success: true, data: previewItems });
    }

    // 写入操作必须携带 修改人 + 密钥，密钥只参与后端哈希，绝不落库
    if (!operator.trim() || !secret.trim()) {
      return NextResponse.json({ success: false, message: '请填写修改人和密钥后再操作' }, { status: 400 });
    }

    // 写入操作需要已注册人员，或哈希匹配 PRIVILEGED_HASH 的特权操作人
    if (!isAuthorized(operator, secret)) {
      return NextResponse.json(
        { success: false, message: '该操作人员尚未注册或密钥不正确，请先注册账号' },
        { status: 403 }
      );
    }

    // 修改人落库格式：{修改人}({修改人+密钥 合并 sha256 前 8 位})，哈希计算只发生在后端
    const modifier = computeModifier(operator, secret);

    const nowTime = format(new Date(), 'yyyy-MM-dd HH:mm:ss');
    const errors = [];

    items.forEach((incItem) => {
      // 通过名称或编号匹配现有元件
      const existingIdx = inventory.findIndex(
        (i) => (i.编号 && i.编号 === incItem.编号) || (i.名称 === incItem.名称 && i.封装 === incItem.封装)
      );

      if (action === 'inbound') {
        if (existingIdx >= 0) {
          inventory[existingIdx].数量 = Number(inventory[existingIdx].数量) + Number(incItem.数量);
          inventory[existingIdx].修改时间 = nowTime;
          inventory[existingIdx].修改人 = modifier;
          // 入库时可修改货架（仅当提供了非空值）
          if (incItem.货架) inventory[existingIdx].货架 = incItem.货架;
        } else {
          inventory.push({
            名称: incItem.名称 || '未知',
            封装: incItem.封装 || '',
            数量: Number(incItem.数量) || 0,
            编号: incItem.编号 || '',
            一级分类: incItem.一级分类 || '默认',
            货架: incItem.货架 || '',
            修改时间: nowTime,
            修改人: modifier,
          });
        }
      } else if (action === 'outbound') {
        if (existingIdx >= 0) {
          const outQty = Number(incItem.数量);
          if (inventory[existingIdx].数量 >= outQty) {
            inventory[existingIdx].数量 -= outQty;
            inventory[existingIdx].修改时间 = nowTime;
            inventory[existingIdx].修改人 = modifier;
          } else {
            errors.push(`${incItem.名称} 库存不足 (需求:${outQty}, 当前:${inventory[existingIdx].数量})`);
          }
        } else {
          errors.push(`未找到元件: ${incItem.名称} (${incItem.编号})`);
        }
      } else if (action === 'edit') {
        if (!isPrivileged(operator, secret)) {
          errors.push('无权编辑：当前操作人不具备编辑权限');
        } else {
          // 用原标识匹配库存行（编辑后编号/名称/封装可能已变化）
          const editIdx = inventory.findIndex(
            (i) =>
              (incItem.原编号 && i.编号 === incItem.原编号) ||
              (incItem.原名称 === i.名称 && incItem.原封装 === i.封装)
          );
          if (editIdx < 0) {
            errors.push(`未找到元件: ${incItem.名称} (${incItem.编号})`);
          } else {
            inventory[editIdx] = {
              ...inventory[editIdx],
              名称: incItem.名称 || '未知',
              封装: incItem.封装 || '',
              数量: Number(incItem.数量) || 0,
              编号: incItem.编号 || '',
              一级分类: incItem.一级分类 || '默认',
              货架: incItem.货架 || '',
              修改时间: nowTime,
              修改人: modifier,
            };
          }
        }
      }
    });

    if (errors.length > 0 && (action === 'outbound' || action === 'edit')) {
      return NextResponse.json({ success: false, message: `${action === 'outbound' ? '出库' : '编辑'}校验失败`, errors }, { status: 400 });
    }

    writeInventory(inventory);
    return NextResponse.json({ success: true, message: `${action === 'inbound' ? '入库' : action === 'edit' ? '保存' : '出库'}成功` });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}