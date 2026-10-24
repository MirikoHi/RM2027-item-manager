/**
 * 立创商城 / EasyEDA 元件数据获取
 *
 * 参考 EasyKiConverter 的双接口策略，均为公开接口，无需 API Key：
 *   1. LCEDA 商品搜索：按编号精确搜索，返回型号、封装和中文分类
 *   2. EasyEDA 元件接口：按编号直取，兼容 C10000 等老编号
 */

const LCEDA_SEARCH_URL = 'https://pro.lceda.cn/api/v2/eda/product/search';
const EASYEDA_COMPONENT_URL = (code) =>
  `https://easyeda.com/api/products/${encodeURIComponent(code)}/components?version=6.5.51`;

const REQUEST_TIMEOUT_MS = 12000;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;

const COMMON_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
};

// 成功结果缓存：同一物料反复入库时减少请求，降低触发风控的概率
const resultCache = new Map();

export class LcscLookupError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.name = 'LcscLookupError';
    this.status = status;
  }
}

/**
 * 统一的内部模型映射
 */
function mapToInternalModel(name, footprint, cate1) {
  const toText = (value) => (value == null ? '' : String(value).trim());
  return {
    名称: toText(name),
    封装: toText(footprint),
    一级分类: toText(cate1),
  };
}

function normalizeCode(rawCode) {
  const code = String(rawCode ?? '').trim().toUpperCase();
  return /^C\d{1,10}$/.test(code) ? code : null;
}

function readCache(code) {
  const entry = resultCache.get(code);
  if (!entry) return null;
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    resultCache.delete(code);
    return null;
  }
  return { ...entry.data };
}

function writeCache(code, data) {
  if (resultCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = resultCache.keys().next().value;
    if (oldestKey !== undefined) resultCache.delete(oldestKey);
  }
  resultCache.set(code, { at: Date.now(), data });
}

/**
 * 统一的 JSON 请求：超时、非 JSON 响应（风控页）和网络错误都转换为 LcscLookupError
 */
async function requestJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      ...options,
      cache: 'no-store',
      signal: controller.signal,
    });
    const text = await res.text();

    if (!res.ok) {
      throw new LcscLookupError(
        `接口请求失败 (HTTP ${res.status})`,
        res.status === 404 ? 404 : 502,
      );
    }

    const contentType = res.headers.get('content-type') || '';
    const trimmed = text.trimStart();
    if (!contentType.includes('json') && !trimmed.startsWith('{')) {
      throw new LcscLookupError('接口返回非 JSON 内容（可能被风控拦截）', 502);
    }

    try {
      return JSON.parse(text);
    } catch {
      throw new LcscLookupError('接口返回内容无法解析', 502);
    }
  } catch (error) {
    if (error instanceof LcscLookupError) throw error;
    if (error.name === 'AbortError') {
      throw new LcscLookupError('请求超时', 504);
    }
    throw new LcscLookupError(`网络请求失败：${error.message}`, 502);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 策略 1：LCEDA 商品搜索（精确匹配编号，绝不采用模糊结果）
 */
async function fetchViaLcedaSearch(code) {
  const body = new URLSearchParams({
    keyword: code,
    currPage: '1',
    pageSize: '50',
    needAggs: 'true',
  }).toString();

  const json = await requestJson(LCEDA_SEARCH_URL, {
    method: 'POST',
    headers: {
      ...COMMON_HEADERS,
      'Content-Type': 'application/x-www-form-urlencoded',
      'X-Requested-With': 'XMLHttpRequest',
      Referer: 'https://pro.lceda.cn/',
      Origin: 'https://pro.lceda.cn',
    },
    body,
  });

  const productList = json?.result?.productList;
  if (!Array.isArray(productList)) {
    throw new LcscLookupError('立创搜索接口返回格式异常', 502);
  }

  // 搜索是模糊匹配，必须按编号精确命中（例如搜索 C10000 的首条结果是 C338233）
  const product = productList.find(
    (item) => String(item?.code || '').toUpperCase() === code,
  );
  if (!product) {
    throw new LcscLookupError('立创搜索未找到该编号', 404);
  }

  const attributes = product.device_info?.attributes || {};
  const name =
    product.model ||
    attributes['Manufacturer Part'] ||
    product.device_info?.display_title ||
    product.name;
  const footprint = product.standard || attributes['Supplier Footprint'];
  const cate1 = product.catalogName || product.device_info?.tags?.child_tag?.name_cn;

  if (!name) {
    throw new LcscLookupError('立创搜索返回的元件缺少型号信息', 502);
  }

  return mapToInternalModel(name, footprint, cate1);
}

/**
 * 策略 2：EasyEDA 元件接口（兜底，兼容老编号）
 */
async function fetchViaEasyeda(code) {
  const json = await requestJson(EASYEDA_COMPONENT_URL(code), {
    headers: {
      ...COMMON_HEADERS,
      Referer: 'https://easyeda.com/',
    },
  });

  if (json?.success === false) {
    const notFound = json.code === 404 || /not found/i.test(json.message || '');
    throw new LcscLookupError(
      notFound ? 'EasyEDA 中未找到该元件' : json.message || 'EasyEDA 接口返回失败',
      notFound ? 404 : 502,
    );
  }

  const result = json?.result;
  if (!result || typeof result !== 'object') {
    throw new LcscLookupError('EasyEDA 接口未返回元件数据', 404);
  }

  const cPara = result.dataStr?.head?.c_para || {};
  // 优先取原厂型号，避免 result.title 里的 "_C10000" 后缀
  const name = cPara['Manufacturer Part'] || cPara.name || result.title;
  const footprint =
    cPara.package ||
    result.packageDetail?.title ||
    result.packageDetail?.dataStr?.head?.c_para?.package;
  const cate1 = Array.isArray(result.tags) ? result.tags[0] : '';

  if (!name) {
    throw new LcscLookupError('EasyEDA 返回的元件缺少型号信息', 502);
  }

  return mapToInternalModel(name, footprint, cate1);
}

function mergeFailureStatus(errors) {
  const statuses = errors.map((error) => error?.status);
  if (statuses.every((status) => status === 404)) return 404;
  if (statuses.includes(504)) return 504;
  if (statuses.includes(502)) return 502;
  return 500;
}

/**
 * 暴露给外部的 Remote 服务入口：双层策略调度
 */
export async function fetchComponentFromLCSC(rawCode) {
  const code = normalizeCode(rawCode);
  if (!code) {
    throw new LcscLookupError(
      '物料编号格式无效，请输入 C 开头的立创编号（如 C1592）',
      400,
    );
  }

  const cached = readCache(code);
  if (cached) return cached;

  const failures = [];

  try {
    console.log(`[LCSC Remote] 尝试通过立创搜索获取: ${code}`);
    const data = await fetchViaLcedaSearch(code);
    writeCache(code, data);
    return data;
  } catch (error) {
    console.warn(`[LCSC Remote] 立创搜索失败:`, error.message);
    failures.push(error);
  }

  try {
    console.log(`[LCSC Remote] 尝试通过 EasyEDA 兜底获取: ${code}`);
    const data = await fetchViaEasyeda(code);
    writeCache(code, data);
    return data;
  } catch (error) {
    console.warn(`[LCSC Remote] EasyEDA 兜底失败:`, error.message);
    failures.push(error);
  }

  const detail = failures
    .map((error) => error.message)
    .filter(Boolean)
    .join('；');

  throw new LcscLookupError(
    `无法获取编号 ${code} 的元件数据：${detail}`,
    mergeFailureStatus(failures),
  );
}
