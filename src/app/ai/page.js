import AiChat from '@/components/AiChat';
import { readInventory } from '@/lib/excelUtils';
import { LOW_STOCK_THRESHOLD } from '@/lib/format';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'AI 选型助手 · 苍穹硬件组物料库',
  description: '基于本地物料库库存的元器件选型参考',
};

export default function AiPage() {
  let inventoryCount = 0;
  let categoryCount = 0;
  let lowStockCount = 0;
  let inventoryReady = false;

  try {
    const items = readInventory();
    inventoryReady = true;
    inventoryCount = items.length;
    categoryCount = new Set(
      items
        .map((item) => String(item.一级分类 ?? '').trim())
        .filter(Boolean),
    ).size;
    lowStockCount = items.filter(
      (item) => (Number(item.数量) || 0) < LOW_STOCK_THRESHOLD,
    ).length;
  } catch (error) {
    console.error('[ai] 读取物料库失败:', error);
  }

  return (
    <AiChat
      inventoryCount={inventoryCount}
      categoryCount={categoryCount}
      lowStockCount={lowStockCount}
      inventoryReady={inventoryReady}
    />
  );
}
