# 苍穹硬件组物料库

基于本地 `data/item.xlsx` 的硬件物料库存管理系统，使用 Next.js App Router 构建。支持物料查询、入库/出库、Excel 导入导出、立创编号联网补全，以及基于当前库存的 AI 选型助手。

## 功能

- 物料浏览、搜索、排序、低库存筛选与统计
- 单项入库 / 出库，支持快捷数量与低库存提示
- 手动新增、编辑物料，Excel 批量导入预览与导出
- 按立创编号联网获取名称、封装和分类
- 深浅色主题，移动端卡片布局
- AI 选型助手：读取服务端物料库，按库存给出选型参考

## 快速开始

```bash
npm install
cp .env.example .env.local   # Windows 可手动复制并填写
npm run dev
```

开发服务默认运行在 <http://localhost:3000>。生产构建：

```bash
npm run build
npm run start
```

## 物料数据

数据保存在 `data/item.xlsx`，列固定为：

```text
名称, 封装, 数量, 编号, 一级分类, 货架, 修改时间, 修改人
```

服务端通过 `src/lib/excelUtils.js` 读写该文件。写入时请避免用 WPS / Excel 同时打开文件。

## AI 选型助手

页面：`/ai`，后端接口：`POST /api/ai/chat`。

后端会在每次请求时读取当前物料库，把物料名称、编号、封装、数量、分类和货架作为上下文发送给 AI。提问涉及具体编号或关键词匹配到的候选物料（最多 20 项）时，服务端会在线查询立创接口补充电气参数（不下载 PDF），查到的参数与未查到结果缓存在浏览器 `sessionStorage` 的本轮对话中，清空对话或关闭标签页后失效。

API Key 有两种来源：

1. 页面顶部的输入框（优先）。密钥只保存在当前页面内存，随请求通过 `X-AI-Api-Key` 头转发给上游 AI 服务；服务端不写入磁盘、缓存或日志，刷新页面后需重新输入。
2. 服务端环境变量 `AI_API_KEY`，作为页面未填写时的默认值。

> `.env.example` 只是配置模板，Next.js 不会读取。请复制为 `.env.local`（或 `.env`）后重启服务。

使用 DeepSeek 的 Anthropic 兼容接口时：

```env
AI_BASE_URL=https://api.deepseek.com/anthropic
AI_MODEL=deepseek-flash
```

在 `.env.local` 中配置：

| 变量 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `AI_API_KEY` | 否 | — | 服务端默认密钥；也兼容 `ANTHROPIC_API_KEY`。页面输入框留空时使用 |
| `AI_BASE_URL` | 否 | `https://api.anthropic.com` | Anthropic 兼容的 API 地址，不要带末尾 `/v1` |
| `AI_MODEL` | 否 | `claude-opus-5-5` | 模型 ID |
| `AI_MAX_TOKENS` | 否 | `8192` | 单次回复上限，范围 256–8192 |
| `AI_DISABLE_FALLBACKS` | 否 | 空 | 设为 `1` 关闭 Opus 5.5 服务端 refusal fallback |

说明：

- 仅支持 Anthropic Messages API 协议。使用第三方中转时，请确认其兼容 Anthropic 协议。
- 自定义 `AI_BASE_URL` 默认不启用服务端 fallback 与 adaptive thinking，以避免网关不认识新参数。
- 页面未输入且服务端未配置密钥时，页面可正常打开，发送消息会提示填写 API Key。
- 通过 HTTP 部署时，API Key 会在局域网中明文传输；生产环境建议启用 HTTPS。
- AI 只提供选型建议，不会修改库存；出入库仍需在物料库页面操作。

修改环境变量后需要重启服务。

## 常用接口

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/inventory` | 读取全部物料 |
| `POST /api/inventory` | 新增、更新、出库、入库 |
| `POST /api/inventory/upload` | 解析上传的 Excel |
| `GET /api/lcsc?code=C1592` | 按立创编号获取元件信息 |
| `POST /api/ai/chat` | AI 选型对话（SSE 流式响应） |

## 脚本

```bash
npm run dev
npm run build
npm run start
npm run lint
```
