/**
 * 元件电气参数在线查询（服务端使用）
 *
 * 依次尝试多个公开接口，任一策略拿到参数即返回；全部失败则抛出错误。
 * 不下载/解析 PDF，只取接口返回的结构化参数与规格描述文本。
 */

const LCSC_DETAIL_URL = (code) =>
  `https://wmsc.lcsc.com/wmsc/product/detail?productCode=${encodeURIComponent(code)}`;
const LCSC_SEARCH_URL = (code) =>
  `https://wmsc.lcsc.com/wmsc/search/global?keyword=${encodeURIComponent(code)}&currentPage=1&pageSize=10`;
const LCEDA_SEARCH_URL = 'https://pro.lceda.cn/api/v2/eda/product/search';
const EASYEDA_COMPONENT_URL = (code) =>
  `https://easyeda.com/api/products/${encodeURIComponent(code)}/components?version=6.5.51`;

const COMMON_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
};

const MAX_PARAMS = 40;

export function normalizeComponentCode(rawCode) {
  const code = String(rawCode ?? '').trim().toUpperCase();
  return /^C\d{1,10}$/.test(code) ? code : null;
}

function cleanText(value, maxLength = 160) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function dedupeParams(list) {
  const seen = new Set();
  const out = [];
  for (const param of list) {
    const name = cleanText(param?.name, 60);
    const value = cleanText(param?.value, 160);
    if (!name || !value) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, value });
    if (out.length >= MAX_PARAMS) break;
  }
  return out;
}

// 从 paramVOList 等数组中提取参数
function paramsFromParamArray(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const name =
      item.paramNameEn ||
      item.paramName ||
      item.paramNameCn ||
      item.key ||
      item.name ||
      '';
    const value =
      item.paramValueEn ||
      item.paramValue ||
      item.paramValueCn ||
      item.value ||
      '';
    if (name && value) out.push({ name, value });
  }
  return out;
}

// 从 attributes / c_para 字典中提取参数（过滤内部标识等非电气信息）
const SKIP_ATTRIBUTE_KEY =
  /^(supplier part|supplier footprint|manufacturer part|supplier|jlcpcb part class|add into bom|convert to pcb|symbol|designator|footprint|datasheet|name|3d model.*)$/i;

function paramsFromAttributes(attributes) {
  if (!attributes || typeof attributes !== 'object') return [];
  const out = [];
  for (const [key, raw] of Object.entries(attributes)) {
    if (raw == null) continue;
    const lowerKey = key.toLowerCase();
    if (lowerKey.includes('image') || SKIP_ATTRIBUTE_KEY.test(key)) continue;
    const value =
      typeof raw === 'object' ? raw.value ?? raw.text ?? raw.label ?? '' : raw;
    if (value === '') continue;
    out.push({ name: key, value });
  }
  return out;
}

// 在任意 JSON 结构中递归查找参数数组（限制深度与节点数）
function findParamArrays(root) {
  const results = [];
  const queue = [{ node: root, depth: 0 }];
  let visited = 0;

  while (queue.length && visited < 400) {
    const { node, depth } = queue.shift();
    visited += 1;
    if (node == null || depth > 7) continue;

    if (Array.isArray(node)) {
      const params = paramsFromParamArray(node);
      if (params.length) results.push(...params);
      if (depth < 4) {
        for (const child of node.slice(0, 20)) {
          queue.push({ node: child, depth: depth + 1 });
        }
      }
    } else if (typeof node === 'object') {
      for (const child of Object.values(node)) {
        queue.push({ node: child, depth: depth + 1 });
      }
    }
  }

  return results;
}

// 在任意 JSON 结构中查找规格描述文本
function findDescription(root) {
  const queue = [{ node: root, depth: 0 }];
  let visited = 0;

  while (queue.length && visited < 300) {
    const { node, depth } = queue.shift();
    visited += 1;
    if (node == null || depth > 6) continue;

    if (typeof node === 'object') {
      for (const key of ['productDesc', 'productDescEn', 'description', 'describe']) {
        const value = node[key];
        if (typeof value === 'string' && value.trim()) {
          return cleanText(value, 240);
        }
      }
      for (const child of Object.values(node)) {
        if (child && typeof child === 'object') {
          queue.push({ node: child, depth: depth + 1 });
        }
      }
    }
  }
  return '';
}

async function requestJson(url, { options = {}, timeoutMs = 5000, signal } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(300, timeoutMs));
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort);

  try {
    const res = await fetch(url, {
      ...options,
      cache: 'no-store',
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const trimmed = text.trimStart();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      throw new Error('接口返回非 JSON 内容');
    }
    return JSON.parse(trimmed);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

// 策略 1：立创商城商品详情（paramVOList 最完整）
async function fetchViaLcscDetail(code, timeoutMs, signal) {
  const json = await requestJson(LCSC_DETAIL_URL(code), {
    timeoutMs,
    signal,
    options: {
      headers: {
        ...COMMON_HEADERS,
        Referer: 'https://www.lcsc.com/',
        Origin: 'https://www.lcsc.com',
      },
    },
  });
  const params = dedupeParams([
    ...findParamArrays(json),
    ...paramsFromParamArray(json?.result?.paramVOList),
  ]);
  const description = findDescription(json);
  if (description && !params.some((p) => p.name === '规格描述')) {
    params.push({ name: '规格描述', value: description });
  }
  return dedupeParams(params);
}

// 策略 2：立创商城搜索（结果中可能带 paramVOList）
async function fetchViaLcscSearch(code, timeoutMs, signal) {
  const json = await requestJson(LCSC_SEARCH_URL(code), {
    timeoutMs,
    signal,
    options: {
      headers: {
        ...COMMON_HEADERS,
        Referer: 'https://www.lcsc.com/',
        Origin: 'https://www.lcsc.com',
      },
    },
  });
  const list =
    json?.result?.productSearchResultVOList ||
    json?.result?.productList ||
    json?.result?.list ||
    [];
  const product = Array.isArray(list)
    ? list.find(
        (item) =>
          String(item?.productCode || item?.code || '').toUpperCase() === code,
      )
    : null;
  const source = product || json;
  const params = dedupeParams([
    ...findParamArrays(source),
    ...paramsFromAttributeLists(source),
  ]);
  const description = findDescription(source);
  if (description && !params.some((p) => p.name === '规格描述')) {
    params.push({ name: '规格描述', value: description });
  }
  return dedupeParams(params);
}

function paramsFromAttributeLists(node) {
  if (!node || typeof node !== 'object') return [];
  const out = [];
  for (const key of ['attributes', 'paramList', 'params', 'productParamList']) {
    const value = node[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      out.push(...paramsFromAttributes(value));
    }
  }
  return out;
}

// 策略 3：LCEDA 商品搜索（原有补全接口，attributes 可能含部分参数）
async function fetchViaLceda(code, timeoutMs, signal) {
  const body = new URLSearchParams({
    keyword: code,
    currPage: '1',
    pageSize: '50',
    needAggs: 'true',
  }).toString();
  const json = await requestJson(LCEDA_SEARCH_URL, {
    timeoutMs,
    signal,
    options: {
      method: 'POST',
      headers: {
        ...COMMON_HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: 'https://pro.lceda.cn/',
        Origin: 'https://pro.lceda.cn',
      },
      body,
    },
  });
  const productList = json?.result?.productList;
  if (!Array.isArray(productList)) return [];
  const product = productList.find(
    (item) => String(item?.code || '').toUpperCase() === code,
  );
  if (!product) return [];

  const params = dedupeParams([
    ...paramsFromAttributes(product.device_info?.attributes),
    ...findParamArrays(product),
  ]);
  const description = cleanText(product.productDesc || product.description || '', 240);
  if (description && !params.some((p) => p.name === '规格描述')) {
    params.push({ name: '规格描述', value: description });
  }
  return dedupeParams(params);
}

// 策略 4：EasyEDA 元件接口兜底（c_para 可能只有封装等基础信息）
async function fetchViaEasyeda(code, timeoutMs, signal) {
  const json = await requestJson(EASYEDA_COMPONENT_URL(code), {
    timeoutMs,
    signal,
    options: {
      headers: {
        ...COMMON_HEADERS,
        Referer: 'https://easyeda.com/',
      },
    },
  });
  const result = json?.result;
  if (!result || typeof result !== 'object') return [];
  const cPara = result.dataStr?.head?.c_para || {};
  return dedupeParams(
    paramsFromAttributes(cPara).filter(
      (p) => !['name', 'package', 'Manufacturer Part'].includes(p.name),
    ),
  );
}

const STRATEGIES = [
  { name: 'lcsc-detail', run: fetchViaLcscDetail },
  { name: 'lcsc-search', run: fetchViaLcscSearch },
  { name: 'lceda-search', run: fetchViaLceda },
  { name: 'easyeda', run: fetchViaEasyeda },
];

/**
 * 查询单个编号的电气参数
 * @param {string} rawCode 立创编号，如 C1592
 * @param {{ timeoutMs?: number, signal?: AbortSignal }} options 总超时与外部中断信号
 * @returns {Promise<{ code: string, params: {name:string,value:string}[], source: string }>}
 */
export async function fetchComponentParams(rawCode, { timeoutMs = 6000, signal } = {}) {
  const code = normalizeComponentCode(rawCode);
  if (!code) throw new Error('编号格式无效');

  const deadline = Date.now() + timeoutMs;

  for (const strategy of STRATEGIES) {
    if (signal?.aborted) throw new Error('已取消');
    const remaining = deadline - Date.now();
    if (remaining < 300) break;

    try {
      const params = await strategy.run(code, Math.min(remaining, 5000), signal);
      if (params.length) {
        return { code, params, source: strategy.name };
      }
    } catch {
      // 当前策略失败，继续尝试下一个
    }
  }

  throw new Error('未查到电气参数');
}
