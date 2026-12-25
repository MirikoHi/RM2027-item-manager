'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft,
  ArrowUp,
  Bot,
  Boxes,
  CircleAlert,
  Database,
  Eraser,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Sparkles,
  Square,
  TriangleAlert,
  User,
  WandSparkles,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { formatCount, LOW_STOCK_THRESHOLD } from '@/lib/format';

const MAX_INPUT_CHARS = 4000;
const PARAM_CACHE_KEY = 'cangqiong_ai_param_cache_v1';

// 本轮对话的元件参数缓存在 sessionStorage：同标签页刷新保留，关闭标签页或清空对话后清除
function readParamCache() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(PARAM_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeParamCache(cache) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PARAM_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // 存储不可用或超出配额时忽略，不影响对话
  }
}

const SUGGESTIONS = [
  '我要做一个 3.3V 供电的 MCU 最小系统，物料库里有哪些可用元件？',
  '列出物料库里所有低库存的关键物料，并给出替代或采购建议。',
  '设计一个 USB 转串口电路，优先使用库内元件，给出选型清单。',
  '库里有适合 12V 电源输入的 TVS 或稳压二极管吗？请给出防护方案。',
];

function MarkdownTable({ children }) {
  return (
    <div className="chat-table">
      <table>{children}</table>
    </div>
  );
}

const MARKDOWN_COMPONENTS = { table: MarkdownTable };

function parseSseBlock(block) {
  let event = 'message';
  const dataLines = [];

  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (!dataLines.length) return null;

  try {
    return { event, data: JSON.parse(dataLines.join('\n')) };
  } catch {
    return null;
  }
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-label="正在生成回复">
      <span className="typing-dot" />
      <span className="typing-dot" />
      <span className="typing-dot" />
    </span>
  );
}

function AssistantContent({ message }) {
  return (
    <div className="flex gap-2.5">
      <span className="stat-icon stat-icon-accent mt-1 h-8 w-8 rounded-full">
        <Bot size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2 text-[11px] text-muted">
          <span className="font-medium">AI 选型助手</span>
          {message.streaming ? <Loader2 size={11} className="animate-spin" /> : null}
        </div>
        <div
          className={`rounded-2xl rounded-tl-md border px-4 py-3 ${
            message.error
              ? 'border-[color-mix(in_srgb,var(--danger)_28%,var(--border))] bg-[var(--danger-soft)]'
              : 'border-[var(--border)] bg-[var(--bg-subtle)]'
          }`}
        >
          {message.content ? (
            <div className="chat-markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
                {message.content}
              </ReactMarkdown>
              {message.streaming ? <span className="stream-caret" aria-hidden="true" /> : null}
            </div>
          ) : message.streaming ? (
            <div className="flex flex-wrap items-center gap-2">
              <TypingDots />
              {message.status ? (
                <span className="text-xs text-muted">{message.status}</span>
              ) : null}
            </div>
          ) : message.status ? (
            <p className="text-xs leading-5 text-muted">{message.status}</p>
          ) : null}

          {message.error ? (
            <p className="flex items-start gap-1.5 text-xs leading-5 text-danger">
              <CircleAlert size={13} className="mt-0.5 shrink-0" />
              {message.error}
            </p>
          ) : null}

          {message.notice ? (
            <p className="mt-2 text-[11px] leading-5 text-warning">{message.notice}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function UserContent({ message }) {
  return (
    <div className="flex justify-end gap-2.5">
      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[var(--accent)] px-4 py-2.5 text-sm leading-6 text-[var(--accent-contrast)] shadow-[0_8px_20px_-12px_var(--accent-shadow)]">
        {message.content}
      </div>
      <span className="avatar mt-1 h-7 w-7 text-[11px]">
        <User size={14} />
      </span>
    </div>
  );
}

export default function AiChat({
  inventoryCount = 0,
  categoryCount = 0,
  lowStockCount = 0,
  inventoryReady = true,
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  // 仅保存在当前页面内存，刷新即清空；不会写入服务端
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [meta, setMeta] = useState(null);

  const scrollRef = useRef(null);
  const textareaRef = useRef(null);
  const keyRef = useRef(null);
  const abortRef = useRef(null);
  const busyRef = useRef(false);
  const stickRef = useRef(true);
  const idRef = useRef(0);
  const paramCacheRef = useRef(null);
  if (paramCacheRef.current === null) {
    paramCacheRef.current = readParamCache();
  }

  // 离开页面时中断仍在进行的生成请求
  useEffect(() => () => abortRef.current?.abort(), []);

  // 输入框随内容增高，最多约 6 行
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  // 用户停留在底部时才自动跟随新内容，避免打断向上翻看
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, isStreaming]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const patchAssistant = useCallback((id, patch) => {
    setMessages((list) =>
      list.map((message) => (message.id === id ? { ...message, ...patch } : message)),
    );
  }, []);

  const finishAssistant = useCallback((id, patch = {}) => {
    setMessages((list) =>
      list.flatMap((message) => {
        if (message.id !== id) return [message];
        const next = { ...message, ...patch, streaming: false };
        if (!next.content && !next.error && !next.notice) return [];
        return [next];
      }),
    );
  }, []);

  const sendPrompt = async (raw) => {
    const text = String(raw ?? '').trim();
    if (!text || busyRef.current) return;

    busyRef.current = true;
    setIsStreaming(true);
    setInput('');
    stickRef.current = true;

    const history = messages
      .filter((message) => !message.error && message.content)
      .map(({ role, content }) => ({ role, content }));
    history.push({ role: 'user', content: text });

    idRef.current += 1;
    const userId = idRef.current;
    idRef.current += 1;
    const assistantId = idRef.current;

    setMessages((list) => [
      ...list,
      { id: userId, role: 'user', content: text },
      { id: assistantId, role: 'assistant', content: '', streaming: true },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    const key = apiKey.trim();

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(key ? { 'X-AI-Api-Key': key } : {}),
        },
        body: JSON.stringify({ messages: history, paramCache: paramCacheRef.current }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let message = `请求失败（HTTP ${response.status}）`;
        try {
          const payload = await response.json();
          if (payload?.message) message = payload.message;
        } catch {
          // 上游返回了非 JSON 错误页
        }
        finishAssistant(assistantId, { error: message });
        if (response.status === 401 || response.status === 403) {
          keyRef.current?.focus();
        }
        return;
      }

      if (!response.body) {
        finishAssistant(assistantId, { error: '浏览器未收到流式响应，请重试。' });
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let failed = false;
      let notice = '';
      let paramSummary = '';

      const handleBlock = (block) => {
        const parsed = parseSseBlock(block);
        if (!parsed) return;

        const { event, data } = parsed;
        if (event === 'meta') {
          setMeta({
            model: data?.model || '',
            inventoryCount: Number(data?.inventoryCount) || 0,
            lowStockThreshold: Number(data?.lowStockThreshold) || LOW_STOCK_THRESHOLD,
          });
        } else if (event === 'status' && data?.message) {
          patchAssistant(assistantId, { status: String(data.message) });
        } else if (event === 'params' && data?.entries && typeof data.entries === 'object') {
          const entries = data.entries;
          const nextCache = { ...(paramCacheRef.current || {}) };
          let okCount = 0;
          let missCount = 0;
          for (const [code, entry] of Object.entries(entries)) {
            if (!entry || typeof entry !== 'object') continue;
            nextCache[code] = entry;
            if (Array.isArray(entry.params) && entry.params.length > 0) okCount += 1;
            else missCount += 1;
          }
          paramCacheRef.current = nextCache;
          writeParamCache(nextCache);
          if (okCount || missCount) {
            paramSummary = `已补充 ${okCount} 项元件参数${missCount ? `，${missCount} 项未查到` : ''}`;
            patchAssistant(assistantId, { status: paramSummary });
          }
        } else if (event === 'delta' && data?.text) {
          setMessages((list) =>
            list.map((message) =>
              message.id === assistantId
                ? { ...message, content: message.content + data.text, status: '' }
                : message,
            ),
          );
        } else if (event === 'error') {
          failed = true;
          patchAssistant(assistantId, {
            error: data?.message || 'AI 回复失败，请稍后重试。',
            streaming: false,
          });
          if (data?.status === 401 || data?.status === 403) {
            keyRef.current?.focus();
          }
        } else if (event === 'done') {
          notice = data?.notice || '';
        }
      };

      while (!failed) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';
        blocks.forEach(handleBlock);
      }

      if (!failed) {
        buffer += decoder.decode();
        if (buffer.trim()) handleBlock(buffer);
        finishAssistant(
          assistantId,
          notice || paramSummary
            ? { notice: [notice, paramSummary].filter(Boolean).join(' · ') }
            : {},
        );
      } else {
        await reader.cancel().catch(() => {});
      }
    } catch (error) {
      if (error?.name === 'AbortError') {
        finishAssistant(assistantId);
      } else {
        finishAssistant(assistantId, {
          error: '无法连接 AI 服务，请检查网络或稍后重试。',
        });
      }
    } finally {
      abortRef.current = null;
      busyRef.current = false;
      setIsStreaming(false);
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
  };

  const clearConversation = () => {
    abortRef.current?.abort();
    setMessages([]);
    setMeta(null);
    setInput('');
    stickRef.current = true;
    paramCacheRef.current = {};
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(PARAM_CACHE_KEY);
      } catch {
        // 忽略存储异常
      }
    }
    textareaRef.current?.focus();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    sendPrompt(input);
  };

  const handleKeyDown = (event) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent?.isComposing
    ) {
      event.preventDefault();
      sendPrompt(input);
    }
  };

  const showEmpty = messages.length === 0;
  const charCount = input.length;

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <div className="app-bg" aria-hidden="true" />

      <header className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-glass)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href="/" className="icon-btn icon-btn-ghost -ml-1 h-9 w-9" aria-label="返回物料库">
              <ArrowLeft size={18} />
            </Link>
            <div className="logo-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <Sparkles size={20} strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-strong md:text-lg">
                AI 选型助手
              </h1>
              <p className="hidden items-center gap-1.5 text-[11px] text-muted sm:flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    inventoryReady ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'
                  }`}
                />
                {inventoryReady
                  ? `已连接本地物料库 · ${formatCount(inventoryCount)} 项物料`
                  : '物料库未就绪，AI 可能无法给出库内建议'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden max-w-[15rem] items-center gap-1.5 truncate rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-muted lg:inline-flex">
              <Database size={11} />
              {meta?.model || 'AI 推荐引擎'}
            </span>
            {messages.length > 0 ? (
              <button
                type="button"
                onClick={clearConversation}
                className="icon-btn"
                title="清空对话"
                aria-label="清空对话"
              >
                <Eraser size={16} />
              </button>
            ) : null}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-3 pb-3 pt-3 md:px-6 md:pb-5 md:pt-5">
        <section className="panel flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2.5 md:px-5">
            <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
              <span className="hidden shrink-0 text-[11px] font-medium text-secondary sm:inline">
                API Key
              </span>
              <div className="relative min-w-0 flex-1">
                <KeyRound size={14} className="input-icon" />
                <input
                  ref={keyRef}
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value.slice(0, 512))}
                  placeholder="API Key（留空则使用服务端配置）"
                  aria-label="AI API Key"
                  autoComplete="off"
                  spellCheck={false}
                  className="input-dark h-9 min-h-9 pl-9 pr-10 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((visible) => !visible)}
                  className="icon-btn icon-btn-ghost absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
                  title={showKey ? '隐藏 API Key' : '显示 API Key'}
                  aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                >
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              <span
                className="hidden shrink-0 items-center gap-1 text-[10px] leading-4 text-muted sm:flex"
                title="密钥只保存在当前页面内存，刷新后需重新输入；服务端不会保存"
              >
                仅本页内存 · 服务端不保存
              </span>
            </div>
          </div>

          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          >
            {showEmpty ? (
              <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center px-4 py-8 md:px-6">
                <div className="flex flex-col items-center text-center">
                  <div className="logo-mark flex h-14 w-14 items-center justify-center rounded-2xl">
                    <WandSparkles size={26} strokeWidth={1.8} />
                  </div>
                  <h2 className="mt-4 text-xl font-semibold tracking-tight text-strong md:text-2xl">
                    今天想做什么选型？
                  </h2>
                  <p className="mt-1.5 max-w-md text-sm leading-6 text-secondary">
                    告诉我你的电路需求，我会从本地物料库中查找可用元件，给出带编号、封装和库存的选型建议。
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                    <span className="badge badge-info">
                      <Boxes size={11} />
                      {inventoryReady ? `${formatCount(inventoryCount)} 项物料` : '物料库未就绪'}
                    </span>
                    <span className="badge badge-neutral">
                      <Database size={11} />
                      {formatCount(categoryCount)} 个分类
                    </span>
                    <span className={`badge ${lowStockCount ? 'badge-warning' : 'badge-success'}`}>
                      <TriangleAlert size={11} />
                      低库存 {formatCount(lowStockCount)} 项
                    </span>
                  </div>
                </div>

                <div className="mt-7 grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendPrompt(prompt)}
                      className="group flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 text-left text-xs leading-5 text-secondary transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-strong"
                    >
                      <Sparkles
                        size={14}
                        className="mt-0.5 shrink-0 text-accent transition-transform group-hover:scale-110"
                      />
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>

                <p className="mt-5 text-center text-[11px] leading-5 text-muted">
                  低库存判定：少于 {LOW_STOCK_THRESHOLD} 件 · AI 建议仅供参考，上机前请核对数据手册
                </p>
              </div>
            ) : (
              <div
                role="log"
                aria-live="polite"
                aria-busy={isStreaming}
                aria-label="AI 对话记录"
                className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 md:px-6"
              >
                {messages.map((message) =>
                  message.role === 'user' ? (
                    <UserContent key={message.id} message={message} />
                  ) : (
                    <AssistantContent key={message.id} message={message} />
                  ),
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--bg-surface)] px-3 py-3 md:px-5 md:py-4">
            <div className="mx-auto w-full max-w-3xl">
              <form onSubmit={handleSubmit}>
                <div className="flex items-end gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-inset)] p-2 pl-4 transition-colors focus-within:border-[var(--accent)] focus-within:shadow-[0_0_0_3px_var(--ring)]">
                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(event) => setInput(event.target.value.slice(0, MAX_INPUT_CHARS))}
                    onKeyDown={handleKeyDown}
                    rows={1}
                    maxLength={MAX_INPUT_CHARS}
                    aria-label="输入选型问题"
                    placeholder="描述你的电路需求，或直接提问…"
                    className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-sm leading-6 text-strong outline-none placeholder:text-muted"
                  />
                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--danger-soft)] text-[var(--danger-text)] transition-colors hover:bg-[var(--danger)] hover:text-white"
                      title="停止生成"
                      aria-label="停止生成"
                    >
                      <Square size={15} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] shadow-[0_8px_20px_-10px_var(--accent-shadow)] transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                      title="发送"
                      aria-label="发送"
                    >
                      <ArrowUp size={18} />
                    </button>
                  )}
                </div>
              </form>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-muted">
                <span>
                  Enter 发送 · Shift+Enter 换行
                  {charCount > 3200 ? ` · ${charCount}/${MAX_INPUT_CHARS}` : ''}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CircleAlert size={10} />
                  建议仅供参考，请核对数据手册
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
