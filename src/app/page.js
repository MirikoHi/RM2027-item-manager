'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Boxes,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Layers3,
  Plus,
  RefreshCcw,
  Search,
  Sparkles,
  Tags,
  TriangleAlert,
  Upload,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import InventoryCardList from '@/components/InventoryCardList';
import InventoryTable from '@/components/InventoryTable';
import ItemFormModal from '@/components/ItemFormModal';
import PreviewModal from '@/components/PreviewModal';
import RegisterModal from '@/components/RegisterModal';
import StatTile from '@/components/StatTile';
import StockAdjustDialog from '@/components/StockAdjustDialog';
import ThemeToggle from '@/components/ThemeToggle';
import ToastStack from '@/components/ToastStack';
import { copyText } from '@/lib/clipboard';
import { formatCount, LOW_STOCK_THRESHOLD } from '@/lib/format';

const EMPTY_FORM = { 名称: '', 封装: '', 数量: 1, 编号: '', 一级分类: '', 货架: '' };
const SEARCH_FIELDS = [
  { key: '名称', label: '名称' },
  { key: '编号', label: '编号' },
  { key: '封装', label: '封装' },
  { key: '一级分类', label: '分类' },
];
const EXPORT_HEADERS = ['名称', '封装', '数量', '编号', '一级分类', '货架', '修改时间', '修改人'];

export default function InventoryDashboard() {
  const [data, setData] = useState([]);
  const [searchKey, setSearchKey] = useState('名称');
  const [searchWord, setSearchWord] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  // 操作认证：修改人 + 密钥，两项都填写后才能执行出入库操作
  const [operator, setOperator] = useState('');
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const canOperate = Boolean(operator.trim() && secret.trim());

  const [sortKey, setSortKey] = useState(null);
  const [sortOrder, setSortOrder] = useState('asc');

  const [toasts, setToasts] = useState([]);
  const toastSeq = useRef(0);

  const [isFetchingRemote, setIsFetchingRemote] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 控制单条入库 / 编辑弹窗
  const [showModal, setShowModal] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [manualForm, setManualForm] = useState(EMPTY_FORM);

  // 导入预览弹窗（null = 关闭）
  const [preview, setPreview] = useState(null);

  // 单项入库 / 出库数量弹窗（null = 关闭）
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustQty, setAdjustQty] = useState(1);

  const searchRef = useRef(null);

  // 预览编辑时的重算防抖、请求序号与最新值引用
  const previewRef = useRef(null);
  const previewSeq = useRef(0);
  const recomputeTimer = useRef(null);

  useEffect(() => {
    previewRef.current = preview;
  }, [preview]);

  // 卸载时清理重算定时器
  useEffect(
    () => () => {
      if (recomputeTimer.current) clearTimeout(recomputeTimer.current);
    },
    [],
  );

  const pushToast = useCallback((message, tone = 'success') => {
    const id = ++toastSeq.current;
    setToasts((list) => [...list.slice(-3), { id, message, tone }]);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const fetchData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/inventory');
        const json = await res.json();
        if (json.success) {
          setData(json.data);
        } else {
          pushToast(json.message || '加载库存失败', 'error');
        }
      } catch (error) {
        console.error('加载数据失败:', error);
        pushToast('加载库存失败，请检查服务是否正常', 'error');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [pushToast],
  );

  useEffect(() => {
    const init = async () => {
      await fetchData();
    };
    init();
  }, [fetchData]);

  // 按 “/” 快速聚焦搜索框
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const isEditable =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;
      event.preventDefault();
      searchRef.current?.focus();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 查询 / 低库存过滤
  const keyword = searchWord.trim().toLowerCase();
  const isSearching = Boolean(keyword);
  const filteredData = useMemo(
    () =>
      data.filter((item) => {
        const matchesKeyword =
          !keyword || String(item[searchKey] ?? '').toLowerCase().includes(keyword);
        const matchesLow = !lowOnly || (Number(item.数量) || 0) < LOW_STOCK_THRESHOLD;
        return matchesKeyword && matchesLow;
      }),
    [data, searchKey, keyword, lowOnly],
  );

  // 搜索状态切换时清除手动表头排序，回到默认排序
  const prevSearching = useRef(false);
  useEffect(() => {
    if (prevSearching.current !== isSearching) {
      prevSearching.current = isSearching;
      setSortKey(null);
      setSortOrder('asc');
    }
  }, [isSearching]);

  // 排序后的列表：手动表头排序 > 搜索时按名称升序 > 不搜索时按修改时间降序
  const sortedData = useMemo(() => {
    const compareValues = (va, vb) => {
      if (typeof va === 'number' && typeof vb === 'number') {
        return va - vb;
      }
      return String(va ?? '').localeCompare(String(vb ?? ''), 'zh-Hans-CN', {
        numeric: true,
        sensitivity: 'base',
      });
    };

    if (sortKey) {
      return [...filteredData].sort((a, b) => {
        const cmp = compareValues(a[sortKey], b[sortKey]);
        return sortOrder === 'asc' ? cmp : -cmp;
      });
    }

    if (isSearching) {
      return [...filteredData].sort((a, b) => compareValues(a.名称, b.名称));
    }

    return [...filteredData].sort((a, b) =>
      String(b.修改时间 ?? '').localeCompare(String(a.修改时间 ?? '')),
    );
  }, [filteredData, sortKey, sortOrder, isSearching]);

  const stats = useMemo(() => {
    const sku = data.length;
    let totalQty = 0;
    let lowStock = 0;
    const categoryCounts = new Map();

    for (const item of data) {
      const quantity = Number(item.数量) || 0;
      totalQty += quantity;
      if (quantity < LOW_STOCK_THRESHOLD) lowStock += 1;
      const category = String(item.一级分类 || '').trim() || '未分类';
      categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);
    }

    const topCategory = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1])[0];

    return {
      sku,
      totalQty,
      lowStock,
      lowPct: sku ? Math.round((lowStock / sku) * 100) : 0,
      averageQty: sku ? Math.round(totalQty / sku) : 0,
      categoryCount: categoryCounts.size,
      topCategory: topCategory?.[0] || '',
      topCategoryCount: topCategory?.[1] || 0,
    };
  }, [data]);

  // 点击表头：同列切换升降序，新列默认升序
  const handleSort = (key) => {
    if (sortKey === key) {
      setSortOrder((order) => (order === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortOrder('asc');
    }
  };

  // 统一提交出入库数据到 API
  const submitAction = async (action, items) => {
    const labels = { inbound: '入库', outbound: '出库', edit: '保存' };
    const label = labels[action] || '操作';
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/inventory/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, items, operator, secret }),
      });
      const result = await res.json().catch(() => ({}));

      if (result.success) {
        pushToast(result.message || `${label}成功`, 'success');
        await fetchData(true);
        return true;
      }

      const detail =
        Array.isArray(result.errors) && result.errors.length
          ? result.errors.join('\n')
          : result.message || '未知错误';
      pushToast(`${label}失败：${detail}`, 'error');
      return false;
    } catch (error) {
      console.error(`${label}失败:`, error);
      pushToast('网络请求失败，请稍后重试', 'error');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  // 单项入库：在当前库存基础上增加数量
  const handleInboundOne = (item) => {
    if (!canOperate) {
      pushToast('请先填写操作人员与密钥', 'info');
      return;
    }

    setAdjustQty(1);
    setAdjustTarget({ mode: 'inbound', item });
  };

  // 单项出库：特权操作人弹出编辑弹窗（权限由后端判断），否则询问数量
  const handleOutboundOne = async (item) => {
    if (!canOperate) {
      pushToast('请先填写操作人员与密钥', 'info');
      return;
    }

    let privileged = false;
    try {
      const res = await fetch('/api/inventory/privilege', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operator, secret }),
      });
      const json = await res.json();
      privileged = Boolean(json.privileged);
    } catch {
      privileged = false;
    }

    if (privileged) {
      setEditTarget(item);
      setManualForm({
        名称: item.名称 || '',
        封装: item.封装 || '',
        数量: Number(item.数量) || 0,
        编号: item.编号 || '',
        一级分类: item.一级分类 || '',
        货架: item.货架 || '',
      });
      setShowModal(true);
      return;
    }

    setAdjustQty(1);
    setAdjustTarget({ mode: 'outbound', item });
  };

  const confirmAdjust = async () => {
    if (!adjustTarget) return;
    const { mode, item } = adjustTarget;
    const quantity = Number(adjustQty);
    const current = Number(item.数量) || 0;
    const isInbound = mode === 'inbound';

    if (!Number.isFinite(quantity) || quantity <= 0) {
      pushToast(`${isInbound ? '入库' : '出库'}数量必须大于 0`, 'error');
      return;
    }
    if (!isInbound && quantity > current) {
      pushToast('出库数量不能超过当前库存', 'error');
      return;
    }

    const ok = await submitAction(mode, [{ ...item, 数量: quantity }]);
    if (ok) setAdjustTarget(null);
  };

  // 请求后端生成导入预览（匹配与数量变更计算在服务端 action 路由完成）
  const fetchPreview = async (action, items, preserveChecked = false) => {
    const seq = ++previewSeq.current;
    try {
      const res = await fetch('/api/inventory/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, items, preview: true }),
      });
      const result = await res.json();

      if (seq !== previewSeq.current) return; // 已有更新的请求，丢弃旧结果
      if (result.success && result.data) {
        setPreview((previous) => {
          const oldItems = preserveChecked ? previous?.items || [] : [];
          // 重算后保留用户已勾选状态（仅当该条目仍可操作时）
          const newItems = result.data.map((item, index) => ({
            ...item,
            checked: oldItems[index] ? oldItems[index].checked && !item.disabled : item.checked,
          }));
          return {
            action,
            title: action === 'inbound' ? '购物车入库预览' : 'BOM 出库预览',
            items: newItems,
          };
        });
      } else {
        pushToast(result.message || '预览生成失败，请重试', 'error');
      }
    } catch {
      if (seq === previewSeq.current) pushToast('网络请求失败，请稍后重试', 'error');
    }
  };

  // 编辑预览条目字段：更新本地值，并延迟重算数量变更
  const updatePreviewField = (index, field, value) => {
    setPreview((previous) => {
      if (!previous) return previous;
      const items = previous.items.map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      );
      return { ...previous, items };
    });
    if (recomputeTimer.current) clearTimeout(recomputeTimer.current);
    recomputeTimer.current = setTimeout(() => {
      const currentPreview = previewRef.current;
      if (currentPreview) fetchPreview(currentPreview.action, currentPreview.items, true);
    }, 350);
  };

  // 切换某条勾选（禁用条目不可勾选）
  const togglePreviewItem = (index) => {
    setPreview((previous) => {
      if (!previous) return previous;
      const items = previous.items.map((item, i) =>
        i === index && !item.disabled ? { ...item, checked: !item.checked } : item,
      );
      return { ...previous, items };
    });
  };

  // 全选 / 全不选（跳过禁用条目）
  const togglePreviewAll = () => {
    setPreview((previous) => {
      if (!previous) return previous;
      const allOn = previous.items.every((item) => item.disabled || item.checked);
      const items = previous.items.map((item) =>
        item.disabled ? item : { ...item, checked: !allOn },
      );
      return { ...previous, items };
    });
  };

  // 确认提交：仅提交勾选条目
  const confirmPreview = async () => {
    if (!preview) return;
    const checked = preview.items.filter((item) => item.checked);
    if (checked.length === 0) {
      pushToast('请至少勾选一条', 'info');
      return;
    }
    const safe = checked.map(({ 名称, 封装, 数量, 编号, 一级分类, 货架 }) => ({
      名称,
      封装,
      数量,
      编号,
      一级分类,
      货架,
    }));
    const ok = await submitAction(preview.action, safe);
    if (ok) setPreview(null);
  };

  // 读取 Excel 第一个工作表，解析失败时给出可读提示
  const readExcelRows = (file, onRows) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const workbook = XLSX.read(event.target?.result, { type: 'binary' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        onRows(XLSX.utils.sheet_to_json(sheet));
      } catch (error) {
        console.error('Excel 解析失败:', error);
        pushToast('文件解析失败，请确认是有效的 Excel 文件', 'error');
      }
    };
    reader.onerror = () => pushToast('文件读取失败，请重试', 'error');
    reader.readAsBinaryString(file);
  };

  // Excel 解析：购物车入库映射
  const handleInboundExcel = (event) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    readExcelRows(file, (rawData) => {
      const mappedItems = rawData
        .map((row) => ({
          名称: row['商品型号'] || row['名称'],
          封装: row['封装规格'] || row['封装'],
          数量: row['购买数量'] || row['数量'],
          编号: row['商品编号'] || row['物料编码'] || row['编号'],
          一级分类: String(row['商品分类'] ?? '').split('/')[0] || '未分类',
        }))
        .filter((item) => item.名称 && item.数量);

      if (mappedItems.length > 0) {
        fetchPreview('inbound', mappedItems);
      } else {
        pushToast('未识别到有效的购物车文件', 'error');
      }
    });
  };

  // Excel 解析：BOM 出库映射
  const handleOutboundExcel = (event) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    readExcelRows(file, (rawData) => {
      const mappedItems = rawData
        .map((row) => ({
          名称: row.Device || row.Name || row['名称'],
          数量: row.Quantity || row['数量'],
          编号: row['Supplier Part'] || row['Manufacturer Part'] || row['编号'],
          封装: row.Footprint || row['封装'],
          一级分类:
            row['Secondary Category'] || String(row['分类'] ?? '').split('/')[0] || '',
        }))
        .filter((item) => item.名称 && item.数量);

      if (mappedItems.length > 0) {
        fetchPreview('outbound', mappedItems);
      } else {
        pushToast('未识别到有效的 BOM 表', 'error');
      }
    });
  };

  const openCreateModal = () => {
    setEditTarget(null);
    setManualForm(EMPTY_FORM);
    setShowModal(true);
  };

  const closeItemModal = () => {
    setShowModal(false);
    setEditTarget(null);
  };

  // 提交单条入库 / 编辑表单
  const handleManualSubmit = async () => {
    const name = String(manualForm.名称 || '').trim();
    const code = String(manualForm.编号 || '').trim();
    if (!name && !code) {
      pushToast('元件名称或编号不能为空', 'error');
      return;
    }
    const quantity = Number(manualForm.数量);
    if (!Number.isFinite(quantity) || quantity < 0) {
      pushToast('数量不能小于 0', 'error');
      return;
    }

    const payload = { ...manualForm, 名称: name, 编号: code, 数量: quantity };
    const ok = editTarget
      ? await submitAction('edit', [
          {
            原编号: editTarget.编号,
            原名称: editTarget.名称,
            原封装: editTarget.封装,
            ...payload,
          },
        ])
      : await submitAction('inbound', [payload]);

    if (ok) {
      setShowModal(false);
      setEditTarget(null);
      setManualForm(EMPTY_FORM);
    }
  };

  // 联网获取立创数据
  const handleFetchRemoteData = async () => {
    const code = String(manualForm.编号 || '').trim();
    if (!code) {
      pushToast('请先输入物料编号，如 C10000', 'info');
      return;
    }

    setIsFetchingRemote(true);
    try {
      const res = await fetch(`/api/lcsc?code=${encodeURIComponent(code)}`);
      const json = await res.json().catch(() => ({}));

      if (json.success && json.data) {
        setManualForm((previous) => ({
          ...previous,
          名称: json.data.名称 || previous.名称,
          封装: json.data.封装 || previous.封装,
          一级分类: json.data.一级分类 || previous.一级分类,
        }));
        pushToast(`已获取 ${code} 的元件信息`, 'success');
      } else {
        pushToast(json.message || '获取失败，请手动填写', 'error');
      }
    } catch {
      pushToast('网络请求失败，请稍后重试', 'error');
    } finally {
      setIsFetchingRemote(false);
    }
  };

  const copyCode = async (code) => {
    const text = String(code ?? '').trim();
    if (!text) {
      pushToast('该物料没有可复制的编号', 'info');
      return;
    }

    const copied = await copyText(text);
    if (copied) {
      pushToast(`已复制编号 ${text}`, 'info');
    } else {
      pushToast('复制失败，请手动选择编号', 'error');
    }
  };

  const exportList = () => {
    if (sortedData.length === 0) {
      pushToast('当前没有可导出的物料', 'info');
      return;
    }

    try {
      const rows = sortedData.map(
        ({ 名称, 封装, 数量, 编号, 一级分类, 货架, 修改时间, 修改人 }) => ({
          名称,
          封装,
          数量,
          编号,
          一级分类,
          货架,
          修改时间,
          修改人,
        }),
      );
      const sheet = XLSX.utils.json_to_sheet(rows, { header: EXPORT_HEADERS });
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, '物料库');
      XLSX.writeFile(workbook, `物料库_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`);
      pushToast(`已导出 ${rows.length} 条物料`);
    } catch (error) {
      console.error('导出失败:', error);
      pushToast('导出失败，请重试', 'error');
    }
  };

  const clearFilters = () => {
    setSearchWord('');
    setLowOnly(false);
  };

  return (
    <div className="relative min-h-dvh">
      <div className="app-bg" aria-hidden="true" />

      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg-glass)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3 px-4 py-3 md:px-8 md:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="logo-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <Boxes size={20} strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-strong md:text-lg">
                苍穹硬件组物料库
              </h1>
              <p className="hidden items-center gap-1.5 text-[11px] text-muted sm:flex">
                本地 xlsx 库存管理
                <span className="text-[var(--border-strong)]">/</span>
                <span className="inline-flex items-center gap-1">
                  <Database size={10} /> item.xlsx
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden max-w-[16rem] items-center gap-1.5 truncate rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-muted lg:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
              {loading ? '正在同步物料库…' : `已载入 ${formatCount(data.length)} 种物料`}
            </span>
            <Link
              href="/ai"
              className="btn btn-default min-h-10 px-2.5 text-xs"
              title="打开 AI 选型助手"
              aria-label="打开 AI 选型助手"
            >
              <Sparkles size={15} className="text-accent" />
              <span className="hidden sm:inline">AI 选型</span>
            </Link>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => fetchData()}
              className="icon-btn disabled:cursor-not-allowed disabled:opacity-50"
              title="刷新物料库"
              aria-label="刷新物料库"
              disabled={loading}
            >
              <RefreshCcw size={17} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1480px] space-y-4 px-4 pb-14 pt-5 md:space-y-5 md:px-8 md:pt-7">
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="库存概览">
          <StatTile
            icon={Boxes}
            tone="accent"
            label="物料种类"
            value={formatCount(stats.sku)}
            hint={stats.sku ? `覆盖 ${stats.categoryCount} 个分类` : '暂无物料'}
          />
          <StatTile
            icon={Layers3}
            tone="cyan"
            label="库存总量"
            value={formatCount(stats.totalQty)}
            hint={stats.sku ? `平均每项 ${formatCount(stats.averageQty)} 件` : '暂无库存'}
          />
          <StatTile
            icon={TriangleAlert}
            tone="warning"
            label="低库存物料"
            value={formatCount(stats.lowStock)}
            hint={
              stats.sku
                ? `低于 ${LOW_STOCK_THRESHOLD} 件 · 占 ${stats.lowPct}%`
                : '暂无物料'
            }
            meter={stats.lowPct}
          />
          <StatTile
            icon={Tags}
            tone="violet"
            label="分类数量"
            value={formatCount(stats.categoryCount)}
            hint={
              stats.topCategory
                ? `最大分类 ${stats.topCategory} · ${stats.topCategoryCount} 项`
                : '暂无分类'
            }
          />
        </section>

        <section className="panel p-3 md:p-4" aria-label="查询与操作">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="input-icon" size={16} />
              <input
                ref={searchRef}
                type="text"
                className="input-dark pl-9 pr-16"
                placeholder="搜索物料…"
                value={searchWord}
                onChange={(event) => setSearchWord(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setSearchWord('');
                }}
                aria-label="搜索物料"
              />
              <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                {searchWord ? (
                  <button
                    type="button"
                    onClick={() => setSearchWord('')}
                    className="icon-btn icon-btn-ghost h-7 w-7"
                    aria-label="清空搜索"
                  >
                    <X size={14} />
                  </button>
                ) : (
                  <kbd className="kbd hidden sm:inline-flex">/</kbd>
                )}
              </div>
            </div>

            <div
              className="segmented self-start overflow-x-auto"
              role="group"
              aria-label="查询字段"
            >
              {SEARCH_FIELDS.map((field) => (
                <button
                  key={field.key}
                  type="button"
                  className="segmented-item"
                  aria-pressed={searchKey === field.key}
                  onClick={() => setSearchKey(field.key)}
                >
                  {field.label}
                </button>
              ))}
            </div>

            {stats.lowStock > 0 ? (
              <button
                type="button"
                className="chip self-start"
                aria-pressed={lowOnly}
                onClick={() => setLowOnly((value) => !value)}
                title={`只看数量低于 ${LOW_STOCK_THRESHOLD} 的物料`}
              >
                <TriangleAlert size={13} />
                低库存
                <span className="rounded-full bg-[var(--warning-soft)] px-1.5 text-[10px] font-semibold tabular-nums">
                  {stats.lowStock}
                </span>
              </button>
            ) : null}
          </div>

          <div className="mt-3 flex flex-col gap-3 border-t border-[var(--border)] pt-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative sm:w-44">
                <User className="input-icon" size={15} />
                <input
                  type="text"
                  className="input-dark pl-9"
                  placeholder="操作人员"
                  value={operator}
                  onChange={(event) => setOperator(event.target.value)}
                  aria-label="操作人员"
                  autoComplete="username"
                />
              </div>
              <div className="relative sm:w-44">
                <KeyRound className="input-icon" size={15} />
                <input
                  type={showSecret ? 'text' : 'password'}
                  className="input-dark pl-9 pr-10"
                  placeholder="密钥"
                  value={secret}
                  onChange={(event) => setSecret(event.target.value)}
                  aria-label="密钥"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((value) => !value)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted transition-colors hover:bg-[var(--bg-hover)] hover:text-strong"
                  aria-label={showSecret ? '隐藏密钥' : '显示密钥'}
                  title={showSecret ? '隐藏密钥' : '显示密钥'}
                >
                  {showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-1 text-[11px] ${
                  canOperate ? 'text-success' : 'text-muted'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    canOperate ? 'bg-[var(--success)]' : 'bg-[var(--border-strong)]'
                  }`}
                />
                {canOperate ? '认证信息已填写' : '填写后可操作'}
              </span>
              <button
                type="button"
                onClick={() => setShowRegister(true)}
                className="btn btn-default min-h-8 px-2.5 py-1 text-xs"
                title="注册新的操作人员账号"
              >
                <UserPlus size={14} />
                注册
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:flex sm:justify-end">
              <input
                type="file"
                accept=".xlsx,.xls"
                id="inboundFile"
                className="hidden"
                onChange={handleInboundExcel}
              />
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                id="outboundFile"
                className="hidden"
                onChange={handleOutboundExcel}
              />

              <button
                type="button"
                onClick={openCreateModal}
                disabled={!canOperate}
                title={canOperate ? '' : '请先填写操作人员与密钥'}
                className="btn btn-primary px-2 text-xs sm:px-3 sm:text-sm"
              >
                <Plus size={16} />
                单条入库
              </button>

              <label
                htmlFor="inboundFile"
                title={canOperate ? '' : '请先填写操作人员与密钥'}
                className={`btn btn-default px-2 text-center text-xs sm:px-3 sm:text-sm ${
                  canOperate ? 'cursor-pointer' : 'pointer-events-none select-none opacity-50'
                }`}
              >
                <FileSpreadsheet size={16} className="text-accent" />
                购物车入库
              </label>

              <label
                htmlFor="outboundFile"
                title={canOperate ? '' : '请先填写操作人员与密钥'}
                className={`btn btn-default px-2 text-center text-xs sm:px-3 sm:text-sm ${
                  canOperate ? 'cursor-pointer' : 'pointer-events-none select-none opacity-50'
                }`}
              >
                <Upload size={16} className="text-danger" />
                BOM出库
              </label>
            </div>
          </div>
        </section>

        <section className="panel overflow-hidden" aria-label="物料清单" aria-busy={loading}>
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 md:px-5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-strong">物料清单</h2>
              <span className="badge badge-neutral tabular-nums">{sortedData.length} 项</span>
              {lowOnly ? <span className="badge badge-warning">仅看低库存</span> : null}
              {searchWord ? (
                <span className="hidden items-center gap-1 text-[11px] text-muted sm:inline-flex">
                  搜索「{searchWord}」
                </span>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center justify-end gap-2">
              <span className="hidden items-center gap-1.5 text-[11px] text-muted md:inline-flex">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--danger)]" />
                {`数量 < ${LOW_STOCK_THRESHOLD} 会标红`}
              </span>
              <button
                type="button"
                onClick={exportList}
                disabled={sortedData.length === 0}
                className="btn btn-default min-h-8 px-2.5 py-1 text-xs"
              >
                <Download size={14} />
                导出列表
              </button>
            </div>
          </div>

          <InventoryCardList
            items={sortedData}
            loading={loading}
            hasAnyData={data.length > 0}
            onInbound={handleInboundOne}
            onOutbound={handleOutboundOne}
            onCopyCode={copyCode}
            onClearFilters={clearFilters}
          />

          <InventoryTable
            items={sortedData}
            loading={loading}
            hasAnyData={data.length > 0}
            sortKey={sortKey}
            sortOrder={sortOrder}
            onSort={handleSort}
            onInbound={handleInboundOne}
            onOutbound={handleOutboundOne}
            onCopyCode={copyCode}
            onClearFilters={clearFilters}
          />
        </section>

        <footer className="flex flex-col items-center justify-between gap-1.5 pt-1 text-[11px] text-muted sm:flex-row">
          <span className="inline-flex items-center gap-1.5">
            <Database size={12} />
            数据存储于 data/item.xlsx · 修改即时写入
          </span>
          <span>苍穹硬件组 · 本地库存管理</span>
        </footer>
      </main>

      <ItemFormModal
        open={showModal}
        mode={editTarget ? 'edit' : 'create'}
        form={manualForm}
        onChange={(patch) => setManualForm((previous) => ({ ...previous, ...patch }))}
        onClose={closeItemModal}
        onSubmit={handleManualSubmit}
        onFetchRemote={handleFetchRemoteData}
        isFetchingRemote={isFetchingRemote}
        isSubmitting={isSubmitting}
      />

      <PreviewModal
        preview={preview}
        onClose={() => setPreview(null)}
        onToggleItem={togglePreviewItem}
        onToggleAll={togglePreviewAll}
        onUpdateField={updatePreviewField}
        onConfirm={confirmPreview}
        isSubmitting={isSubmitting}
      />

      <RegisterModal
        open={showRegister}
        onClose={() => setShowRegister(false)}
        onRegistered={(name, key) => {
          setOperator(name);
          setSecret(key);
          pushToast(`注册成功：${name}，已自动填入操作信息`, 'success');
        }}
      />

      <StockAdjustDialog
        mode={adjustTarget?.mode}
        item={adjustTarget?.item || null}
        quantity={adjustQty}
        onQuantityChange={setAdjustQty}
        onClose={() => setAdjustTarget(null)}
        onConfirm={confirmAdjust}
        isSubmitting={isSubmitting}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
