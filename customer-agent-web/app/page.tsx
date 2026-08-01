"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

type ConnectionState = "idle" | "checking" | "online" | "offline";
type MessageRole = "user" | "assistant" | "system" | "error";
type LogLevel = "info" | "warn" | "error" | "debug";
type RightTab = "metrics" | "memory" | "config" | "logs";

type Usage = {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
};

type ChatResponse = {
  text?: string;
  finishReason?: string;
  usage?: Usage;
  runId?: string;
  message?: string;
};

type Message = {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  tokens?: number;
  latency?: number;
};

type LogEntry = {
  id: string;
  level: LogLevel;
  message: string;
  timestamp: string;
  meta?: string;
};

type RunRecord = {
  id: string;
  success: boolean;
  latency: number;
  tokens: number;
};

const DEFAULT_ENDPOINT =
  "http://127.0.0.1:4111/custom/customer-service/chat";

const TOOLS = [
  "query_order",
  "query_logistics",
  "query_inventory",
  "query_after_sales",
  "create_after_sales_request",
  "cancel_order",
  "transfer_to_human",
];

const QUICK_PROMPTS = [
  "幫我查一下訂單 ORD20260001 的配送進度",
  "SKU-SPEAKER-PRO-BLACK 在台北市還有庫存嗎？",
  "想確認售後單 AS20260001 的處理進度",
  "客服跟我要簡訊驗證碼，這可以給嗎？",
];

const INITIAL_MESSAGES: Message[] = [
  {
    id: "system",
    role: "system",
    content: "AI 客服小語已上線 · 本機 QLoRA · 已註冊 7 個客服工具",
    timestamp: "--:--:--",
  },
  {
    id: "welcome",
    role: "assistant",
    content:
      "嗨，我是 AI 客服小語。嘴上可能會念兩句，但訂單、物流、庫存和售後問題，我還是會認真幫您處理好啦。",
    timestamp: "--:--:--",
  },
];

const INITIAL_LOGS: LogEntry[] = [
  {
    id: "boot",
    level: "info",
    message: "前端除錯工作階段已啟動",
    timestamp: "--:--:--",
    meta: "agent=customer-service-agent",
  },
  {
    id: "tools",
    level: "debug",
    message: "工具註冊表已載入",
    timestamp: "--:--:--",
    meta: "tools=7 max_steps=4",
  },
];

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function currentTime() {
  return new Date().toLocaleTimeString("zh-CN", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDuration(ms?: number) {
  if (typeof ms !== "number") return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function StatusBadge({ state }: { state: ConnectionState }) {
  const data = {
    idle: { label: "尚未檢測", color: "var(--color-text-muted)" },
    checking: { label: "連線中", color: "var(--color-amber)" },
    online: { label: "已連線", color: "var(--color-green)" },
    offline: { label: "連線失敗", color: "var(--color-red)" },
  }[state];

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-mono text-xs"
      style={{
        color: data.color,
        border: "1px solid var(--color-border)",
        background: "var(--color-surface-2)",
      }}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${state === "checking" ? "animate-pulse-dot" : ""}`}
        style={{ background: data.color }}
      />
      {data.label}
    </span>
  );
}

function ModelBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-xs"
      style={{
        color: "var(--color-accent)",
        background: "var(--color-accent-dim)",
        border: "1px solid rgba(0,212,255,0.2)",
      }}
    >
      ◆ qwen3-32b-qlora
    </span>
  );
}

function AgentIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="M9 2C5.134 2 2 5.134 2 9s3.134 7 7 7 7-3.134 7-7-3.134-7-7-7z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M6 9h6M9 6v6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.5" />
      <circle cx="9" cy="9" r="2" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function MessageBubble({ message }: { message: Message }) {
  if (message.role === "system") {
    return (
      <div className="animate-fade-in-up flex items-start">
        <div
          className="flex items-center gap-2 rounded px-3 py-1.5 font-mono text-xs"
          style={{
            color: "var(--color-text-dim)",
            background: "var(--color-surface-2)",
            border: "1px solid var(--color-border)",
          }}
        >
          <span style={{ color: "var(--color-text-muted)" }}>SYS</span>
          <span>{message.content}</span>
          <span>{message.timestamp}</span>
        </div>
      </div>
    );
  }

  const isUser = message.role === "user";
  const isError = message.role === "error";
  const accent = isUser
    ? "var(--color-accent)"
    : isError
      ? "var(--color-red)"
      : "var(--color-purple)";
  const dim = isUser
    ? "var(--color-accent-dim)"
    : isError
      ? "var(--color-red-dim)"
      : "var(--color-purple-dim)";

  return (
    <div className={`animate-fade-in-up flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div
        className="mt-1 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold"
        style={{ background: dim, border: `1px solid ${accent}55`, color: accent }}
      >
        {isUser ? "U" : isError ? "!" : "A"}
      </div>
      <div className={`flex max-w-[82%] flex-col gap-1 ${isUser ? "items-end" : "items-start"}`}>
        <div className="flex items-center gap-2">
          {!isUser && !isError && <ModelBadge />}
          <span className="font-mono text-xs" style={{ color: "var(--color-text-dim)" }}>
            {message.timestamp}
          </span>
          {message.tokens ? (
            <span className="font-mono text-xs" style={{ color: "var(--color-text-dim)" }}>
              {message.tokens}t
            </span>
          ) : null}
          {message.latency ? (
            <span className="font-mono text-xs" style={{ color: "var(--color-text-dim)" }}>
              {formatDuration(message.latency)}
            </span>
          ) : null}
        </div>
        <div
          className="whitespace-pre-wrap rounded-xl px-4 py-3 text-sm leading-relaxed"
          style={{
            background: isUser ? "var(--color-accent-dim)" : "var(--color-surface-2)",
            border: `1px solid ${isUser ? "rgba(0,212,255,0.2)" : isError ? "rgba(255,77,106,0.3)" : "var(--color-border)"}`,
            color: isError ? "var(--color-red)" : "var(--color-text)",
          }}
        >
          {message.content}
        </div>
      </div>
    </div>
  );
}

function AgentSidebar({ collapsed, onToggle, state }: {
  collapsed: boolean;
  onToggle: () => void;
  state: ConnectionState;
}) {
  return (
    <aside
      className="flex h-full flex-col overflow-hidden"
      style={{ background: "var(--color-surface)", borderRight: "1px solid var(--color-border)" }}
    >
      <div
        className="flex min-h-[52px] flex-shrink-0 items-center px-3 py-3"
        style={{ borderBottom: "1px solid var(--color-border)" }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="grid-mark" aria-hidden="true"><i /><i /><i /><i /></span>
          {!collapsed && (
            <div className="flex min-w-0 flex-col">
              <span className="font-mono text-xs font-semibold uppercase leading-none tracking-widest" style={{ color: "var(--color-accent)" }}>
                AI 客服
              </span>
              <span className="mt-0.5 text-xs" style={{ color: "var(--color-text-dim)" }}>共 1 個</span>
            </div>
          )}
        </div>
        <button
          onClick={onToggle}
          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md transition-colors hover:bg-white/[0.06]"
          style={{ color: "var(--color-text-dim)" }}
          title={collapsed ? "展開側欄" : "收起側欄"}
          type="button"
        >
          <span style={{ transform: collapsed ? "rotate(180deg)" : "none" }}>‹</span>
        </button>
      </div>

      <div className="flex-1 px-2 py-2">
        <button
          className="relative flex w-full items-center rounded-lg"
          style={{
            gap: collapsed ? 0 : 10,
            padding: collapsed ? "10px 0" : "9px 10px",
            justifyContent: collapsed ? "center" : "flex-start",
            background: "var(--color-surface-3)",
            border: "1px solid var(--color-border-bright)",
          }}
          type="button"
        >
          <span
            className="relative flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md"
            style={{
              color: "var(--color-accent)",
              background: "var(--color-accent-dim)",
              border: "1px solid rgba(0,212,255,0.25)",
            }}
          >
            <AgentIcon size={16} />
            <i
              className="absolute -right-1 -top-1 h-2 w-2 rounded-full border"
              style={{
                background: state === "online" ? "var(--color-green)" : "var(--color-text-dim)",
                borderColor: "var(--color-surface)",
              }}
            />
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1 text-left">
              <strong className="block truncate text-sm font-medium" style={{ color: "var(--color-text)" }}>
                小語｜AI 客服
              </strong>
              <small className="mt-0.5 block truncate font-mono text-xs" style={{ color: "var(--color-text-dim)" }}>
                customer-service-agent
              </small>
            </span>
          )}
        </button>
      </div>

      <div className="flex-shrink-0 p-2" style={{ borderTop: "1px solid var(--color-border)" }}>
        <div
          className="flex items-center rounded-lg"
          style={{
            padding: collapsed ? "8px 0" : "8px 10px",
            justifyContent: collapsed ? "center" : "flex-start",
            border: "1px dashed var(--color-border)",
            color: "var(--color-text-dim)",
          }}
        >
          <span className="font-mono text-xs">{collapsed ? "1" : "7 個工具 · 4 steps"}</span>
        </div>
      </div>
    </aside>
  );
}

function MetricsPanel({ runs, usage, runId, finishReason }: {
  runs: RunRecord[];
  usage: Usage;
  runId: string;
  finishReason: string;
}) {
  const total = runs.length;
  const successes = runs.filter((run) => run.success).length;
  const average = total ? Math.round(runs.reduce((sum, run) => sum + run.latency, 0) / total) : 0;
  const successRate = total ? ((successes / total) * 100).toFixed(1) : "—";
  const maxLatency = Math.max(...runs.map((run) => run.latency), 1);

  return (
    <div className="flex-1 space-y-5 overflow-y-auto p-4">
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: "本次工作階段執行", value: String(total), color: "var(--color-accent)" },
          { label: "平均延遲", value: total ? formatDuration(average) : "—", color: "var(--color-green)" },
          { label: "成功率", value: successRate === "—" ? "—" : `${successRate}%`, color: "var(--color-green)" },
          { label: "最近 Token", value: usage.totalTokens?.toLocaleString("zh-TW") ?? "—", color: "var(--color-purple)" },
        ].map((item) => (
          <div key={item.label} className="rounded-lg p-3" style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}>
            <p className="mb-1 font-mono text-xs" style={{ color: "var(--color-text-dim)" }}>{item.label}</p>
            <p className="font-mono text-xl font-semibold" style={{ color: item.color }}>{item.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg p-4" style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}>
        <p className="mb-4 font-mono text-xs font-medium" style={{ color: "var(--color-text-muted)" }}>延遲分布 — 目前工作階段</p>
        <div className="flex h-20 items-end gap-1.5">
          {runs.length ? runs.slice(-12).map((run) => (
            <div
              key={run.id}
              className="min-h-1 flex-1 rounded-sm"
              style={{
                height: `${Math.max(8, (run.latency / maxLatency) * 72)}px`,
                background: run.success ? "var(--color-accent)" : "var(--color-red)",
                opacity: 0.75,
              }}
              title={`${formatDuration(run.latency)} · ${run.tokens} tokens`}
            />
          )) : (
            <div className="flex h-full w-full items-center justify-center font-mono text-xs" style={{ color: "var(--color-text-dim)" }}>
              傳送訊息後顯示執行資料
            </div>
          )}
        </div>
      </div>

      <div className="rounded-lg p-4" style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}>
        <p className="mb-3 font-mono text-xs font-medium" style={{ color: "var(--color-text-muted)" }}>最近一次執行</p>
        <dl className="space-y-2 font-mono text-xs">
          <div className="flex justify-between gap-3"><dt style={{ color: "var(--color-text-dim)" }}>輸入 Token</dt><dd>{usage.inputTokens ?? "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: "var(--color-text-dim)" }}>輸出 Token</dt><dd>{usage.outputTokens ?? "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: "var(--color-text-dim)" }}>結束原因</dt><dd>{finishReason}</dd></div>
          <div className="flex justify-between gap-3"><dt style={{ color: "var(--color-text-dim)" }}>Run ID</dt><dd className="truncate" title={runId}>{runId || "—"}</dd></div>
        </dl>
      </div>
    </div>
  );
}

function ConfigPanel({ endpoint, onEndpointChange, onCheck, connection }: {
  endpoint: string;
  onEndpointChange: (value: string) => void;
  onCheck: () => void;
  connection: ConnectionState;
}) {
  return (
    <div className="flex-1 space-y-5 overflow-y-auto p-4">
      <section className="space-y-4 rounded-lg p-4" style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}>
        <p className="font-mono text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--color-text-muted)" }}>介面設定</p>
        <label className="block">
          <span className="mb-1.5 block font-mono text-xs" style={{ color: "var(--color-text-dim)" }}>Chat Endpoint</span>
          <textarea
            rows={4}
            value={endpoint}
            onChange={(event) => onEndpointChange(event.target.value)}
            className="w-full resize-none rounded-lg px-3 py-2 font-mono text-xs leading-relaxed outline-none"
            style={{ background: "var(--color-surface-3)", border: "1px solid var(--color-border-bright)", color: "var(--color-text-muted)" }}
          />
        </label>
        <button
          onClick={onCheck}
          disabled={connection === "checking"}
          className="w-full rounded-lg py-2 font-mono text-xs font-medium disabled:opacity-50"
          style={{ background: "var(--color-accent)", color: "var(--color-background)" }}
          type="button"
        >
          {connection === "checking" ? "檢測中…" : "檢測連線"}
        </button>
      </section>

      <section className="space-y-3 rounded-lg p-4" style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}>
        <p className="font-mono text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--color-text-muted)" }}>執行設定</p>
        <div className="space-y-2 font-mono text-xs">
          <div className="flex justify-between"><span style={{ color: "var(--color-text-dim)" }}>模型</span><span>Qwen3-32B QLoRA</span></div>
          <div className="flex justify-between"><span style={{ color: "var(--color-text-dim)" }}>Agent ID</span><span>customer-service-agent</span></div>
          <div className="flex justify-between"><span style={{ color: "var(--color-text-dim)" }}>最大步驟</span><span>4</span></div>
        </div>
      </section>

      <section className="space-y-2 rounded-lg p-4" style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}>
        <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--color-text-muted)" }}>已啟用工具</p>
        {TOOLS.map((tool) => (
          <div key={tool} className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: "var(--color-surface-3)", border: "1px solid var(--color-border)" }}>
            <i className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--color-green)" }} />
            <span className="font-mono text-xs" style={{ color: "var(--color-text-muted)" }}>{tool}</span>
          </div>
        ))}
      </section>
    </div>
  );
}

function LogsPanel({ logs }: { logs: LogEntry[] }) {
  const levelColor = {
    info: "var(--color-accent)",
    warn: "var(--color-amber)",
    error: "var(--color-red)",
    debug: "var(--color-text-dim)",
  };

  return (
    <div className="flex-1 space-y-0.5 overflow-y-auto p-3 font-mono text-xs">
      {logs.map((log) => (
        <div key={log.id} className="group rounded px-1 py-1 hover:bg-white/[0.02]">
          <div className="flex items-start gap-2">
            <span className="flex-shrink-0" style={{ color: "var(--color-text-dim)" }}>{log.timestamp}</span>
            <span className="w-10 flex-shrink-0 text-right uppercase font-semibold" style={{ color: levelColor[log.level] }}>{log.level}</span>
          </div>
          <p className="ml-[104px]" style={{ color: "var(--color-text-muted)" }}>{log.message}</p>
          {log.meta ? <p className="ml-[104px] truncate" style={{ color: "var(--color-text-dim)" }}>{log.meta}</p> : null}
        </div>
      ))}
      <div className="flex items-center gap-2 px-1 py-1">
        <span style={{ color: "var(--color-text-dim)" }}>LIVE</span>
        <span className="inline-block h-3 w-1 animate-blink" style={{ background: "var(--color-accent)" }} />
      </div>
    </div>
  );
}

function MemoryPanel({ messages }: { messages: Message[] }) {
  const entries = [
    { key: "session.messages", value: messages.length, type: "number", color: "var(--color-accent)" },
    { key: "agent.id", value: "customer-service-agent", type: "string", color: "var(--color-green)" },
    { key: "memory.last_messages", value: 20, type: "number", color: "var(--color-accent)" },
    { key: "memory.semantic_recall", value: false, type: "boolean", color: "var(--color-red)" },
  ];

  return (
    <div className="flex-1 space-y-2 overflow-y-auto p-3">
      <div className="mb-3 rounded-lg p-3 font-mono text-xs leading-relaxed" style={{ color: "var(--color-amber)", background: "var(--color-amber-dim)", border: "1px solid rgba(255,179,64,0.25)" }}>
        目前精簡介面未接收 threadId；這裡顯示前端工作階段狀態與 Agent 的靜態 Memory 設定。
      </div>
      {entries.map((entry) => (
        <div key={entry.key} className="rounded-lg px-3 py-2.5" style={{ border: "1px solid var(--color-border)" }}>
          <div className="mb-1 flex items-center gap-2">
            <span className="font-mono text-xs font-medium">{entry.key}</span>
            <span className="rounded px-1 font-mono text-xs" style={{ color: entry.color, background: `${entry.color}22` }}>{entry.type}</span>
          </div>
          <pre className="overflow-x-auto font-mono text-xs" style={{ color: "var(--color-text-muted)" }}>{JSON.stringify(entry.value)}</pre>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const [endpoint, setEndpoint] = useState(DEFAULT_ENDPOINT);
  const [connection, setConnection] = useState<ConnectionState>("idle");
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [logs, setLogs] = useState<LogEntry[]>(INITIAL_LOGS);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [usage, setUsage] = useState<Usage>({});
  const [runId, setRunId] = useState("");
  const [finishReason, setFinishReason] = useState("—");
  const [input, setInput] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [traceView, setTraceView] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>("metrics");
  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem("mastra-chat-endpoint");
    if (saved) setEndpoint(saved);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isRunning]);

  const addLog = useCallback((level: LogLevel, message: string, meta?: string) => {
    setLogs((current) => [...current, { id: makeId(), level, message, meta, timestamp: currentTime() }]);
  }, []);

  const totalContextTokens = useMemo(
    () => messages.reduce((sum, message) => sum + (message.tokens ?? 0), 0),
    [messages],
  );

  const updateEndpoint = useCallback((value: string) => {
    setEndpoint(value);
    setConnection("idle");
    window.localStorage.setItem("mastra-chat-endpoint", value);
  }, []);

  const checkConnection = useCallback(async () => {
    if (!endpoint.trim()) return;
    setConnection("checking");
    addLog("debug", "檢測 Mastra 介面", endpoint.trim());
    try {
      const response = await fetch(endpoint.trim(), { method: "OPTIONS" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setConnection("online");
      addLog("info", "Mastra 介面連線正常", `status=${response.status}`);
    } catch (error) {
      setConnection("offline");
      addLog("error", "Mastra 介面連線失敗", error instanceof Error ? error.message : "network_error");
    }
  }, [endpoint, addLog]);

  const handleSend = useCallback(async () => {
    const content = input.trim();
    if (!content || isRunning) return;

    const userTokens = Math.max(1, Math.ceil(content.length / 4));
    const userMessage: Message = {
      id: makeId(),
      role: "user",
      content,
      timestamp: currentTime(),
      tokens: userTokens,
    };
    setMessages((current) => [...current, userMessage]);
    setInput("");
    setIsRunning(true);
    setConnection("checking");
    addLog("info", "收到使用者訊息", `estimated_tokens=${userTokens}`);

    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = performance.now();

    try {
      const response = await fetch(endpoint.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content }),
        signal: controller.signal,
      });
      const body = (await response.json()) as ChatResponse;
      const elapsed = Math.round(performance.now() - startedAt);
      if (!response.ok) throw new Error(body.message || `HTTP ${response.status}`);

      const responseTokens = body.usage?.outputTokens ?? 0;
      setConnection("online");
      setUsage(body.usage ?? {});
      setRunId(body.runId ?? "");
      setFinishReason(body.finishReason ?? "—");
      setRuns((current) => [...current, { id: body.runId || makeId(), success: true, latency: elapsed, tokens: body.usage?.totalTokens ?? 0 }]);
      setMessages((current) => [...current, {
        id: makeId(),
        role: "assistant",
        content: body.text || "介面已回傳，但沒有回覆文字。",
        timestamp: currentTime(),
        tokens: responseTokens,
        latency: elapsed,
      }]);
      addLog("info", "回覆產生完成", `tokens=${responseTokens} latency=${elapsed}ms finish=${body.finishReason ?? "unknown"}`);
    } catch (error) {
      const elapsed = Math.round(performance.now() - startedAt);
      const aborted = error instanceof Error && error.name === "AbortError";
      if (!aborted) setConnection("offline");
      setRuns((current) => [...current, { id: makeId(), success: false, latency: elapsed, tokens: 0 }]);
      setMessages((current) => [...current, {
        id: makeId(),
        role: "error",
        content: aborted
          ? "本次要求已停止。"
          : `${error instanceof Error ? error.message : "要求失敗"}。請確認 Mastra 服務已啟動並允許跨網域存取。`,
        timestamp: currentTime(),
        latency: elapsed,
      }]);
      addLog(aborted ? "warn" : "error", aborted ? "使用者停止了要求" : "要求執行失敗", error instanceof Error ? error.message : undefined);
    } finally {
      abortRef.current = null;
      setIsRunning(false);
    }
  }, [input, isRunning, endpoint, addLog]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void handleSend();
    }
  }

  function clearSession() {
    abortRef.current?.abort();
    setMessages(INITIAL_MESSAGES);
    setRuns([]);
    setUsage({});
    setRunId("");
    setFinishReason("—");
    addLog("info", "已清空目前工作階段");
  }

  const rightTabs: { id: RightTab; label: string }[] = [
    { id: "metrics", label: "指標" },
    { id: "memory", label: "記憶" },
    { id: "config", label: "設定" },
    { id: "logs", label: "紀錄" },
  ];

  return (
    <main className="flex h-screen overflow-hidden" style={{ background: "var(--color-background)", fontFamily: "var(--font-sans)" }}>
      <div
        className="hidden flex-shrink-0 flex-col md:flex"
        style={{ width: sidebarCollapsed ? 56 : 220, transition: "width 0.22s cubic-bezier(0.4,0,0.2,1)" }}
      >
        <AgentSidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((value) => !value)} state={connection} />
      </div>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-shrink-0 items-center gap-3 px-5 py-3" style={{ borderBottom: "1px solid var(--color-border)", background: "var(--color-surface)" }}>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="truncate text-sm font-semibold">小語｜AI 客服</h1>
              <StatusBadge state={connection} />
              <ModelBadge />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTraceView((value) => !value)}
              className="rounded-lg px-3 py-1.5 font-mono text-xs transition-all"
              style={{
                background: traceView ? "var(--color-purple-dim)" : "transparent",
                border: `1px solid ${traceView ? "rgba(168,85,247,0.3)" : "var(--color-border)"}`,
                color: traceView ? "var(--color-purple)" : "var(--color-text-muted)",
              }}
              type="button"
            >
              ≡ 追踪
            </button>
            <button onClick={clearSession} className="rounded-lg px-3 py-1.5 font-mono text-xs" style={{ border: "1px solid var(--color-border)", color: "var(--color-text-muted)" }} type="button">
              ↺ 清空
            </button>
            <button
              onClick={() => isRunning ? abortRef.current?.abort() : void handleSend()}
              disabled={!isRunning && !input.trim()}
              className="rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition-all disabled:opacity-35"
              style={{
                background: isRunning ? "var(--color-red-dim)" : "var(--color-accent)",
                border: `1px solid ${isRunning ? "var(--color-red)" : "transparent"}`,
                color: isRunning ? "var(--color-red)" : "var(--color-background)",
              }}
              type="button"
            >
              {isRunning ? "■ 停止" : "▶ 執行"}
            </button>
          </div>
        </header>

        {traceView && (
          <div className="grid flex-shrink-0 grid-cols-3 gap-px font-mono text-xs" style={{ background: "var(--color-border)", borderBottom: "1px solid var(--color-border)" }}>
            {[
              ["01", "HTTP Client", "POST /custom/customer-service/chat"],
              ["02", "Mastra Agent", "Intent · tools · maxSteps 4"],
              ["03", "Local QLoRA", finishReason === "—" ? "等待執行" : `finish: ${finishReason}`],
            ].map(([step, title, description]) => (
              <div key={step} className="flex items-center gap-3 px-4 py-3" style={{ background: "var(--color-surface-2)" }}>
                <span style={{ color: "var(--color-purple)" }}>{step}</span>
                <span><strong className="block font-medium">{title}</strong><small style={{ color: "var(--color-text-dim)" }}>{description}</small></span>
              </div>
            ))}
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {messages.map((message) => <MessageBubble key={message.id} message={message} />)}
          {isRunning && (
            <div className="animate-fade-in-up flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-bold" style={{ background: "var(--color-purple-dim)", border: "1px solid rgba(168,85,247,0.3)", color: "var(--color-purple)" }}>A</div>
              <div className="flex items-center gap-1.5 rounded-xl px-4 py-3" style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}>
                {[0, 1, 2].map((index) => <i key={index} className="h-1.5 w-1.5 animate-pulse-dot rounded-full" style={{ background: "var(--color-text-dim)", animationDelay: `${index * 0.2}s` }} />)}
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="flex items-center gap-3 px-5 py-1.5" style={{ borderTop: "1px solid var(--color-border)", background: "var(--color-surface)" }}>
          <span className="font-mono text-xs" style={{ color: "var(--color-text-dim)" }}>上下文</span>
          <div className="h-1 flex-1 rounded-full" style={{ background: "var(--color-surface-3)" }}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, (totalContextTokens / 200000) * 100)}%`, minWidth: totalContextTokens ? 2 : 0, background: "var(--color-accent)" }} />
          </div>
          <span className="font-mono text-xs" style={{ color: "var(--color-text-dim)" }}>{totalContextTokens.toLocaleString("zh-CN")} / 200K tokens</span>
          <span className="hidden font-mono text-xs sm:block" style={{ color: "var(--color-text-dim)" }}>⌘↵ 傳送</span>
        </div>

        <div className="flex-shrink-0 px-5 py-4" style={{ background: "var(--color-surface)" }}>
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
            {QUICK_PROMPTS.map((prompt) => (
              <button key={prompt} onClick={() => setInput(prompt)} className="flex-shrink-0 rounded px-2 py-1 font-mono text-xs" style={{ color: "var(--color-text-dim)", border: "1px solid var(--color-border)" }} type="button">
                {prompt}
              </button>
            ))}
          </div>
          <div className="flex items-end gap-3 rounded-xl p-3" style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border-bright)" }}>
            <textarea
              rows={2}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="傳送訊息給小語…"
              className="flex-1 resize-none bg-transparent text-sm leading-relaxed outline-none"
              style={{ color: "var(--color-text)", caretColor: "var(--color-accent)" }}
            />
            <button
              onClick={() => void handleSend()}
              disabled={!input.trim() || isRunning}
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg transition-all disabled:opacity-30"
              style={{ background: "var(--color-accent)", color: "var(--color-background)" }}
              aria-label="傳送訊息"
              type="button"
            >
              ↑
            </button>
          </div>
        </div>
      </section>

      <aside className="hidden w-72 flex-shrink-0 flex-col lg:flex" style={{ borderLeft: "1px solid var(--color-border)", background: "var(--color-surface)" }}>
        <div className="flex flex-shrink-0 items-center gap-0.5 px-1 py-1" style={{ borderBottom: "1px solid var(--color-border)" }}>
          {rightTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setRightTab(tab.id)}
              className="flex-1 rounded-md px-2 py-1.5 font-mono text-xs transition-all"
              style={{
                background: rightTab === tab.id ? "var(--color-surface-3)" : "transparent",
                color: rightTab === tab.id ? "var(--color-text)" : "var(--color-text-dim)",
                border: rightTab === tab.id ? "1px solid var(--color-border)" : "1px solid transparent",
              }}
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex flex-1 flex-col overflow-hidden">
          {rightTab === "metrics" && <MetricsPanel runs={runs} usage={usage} runId={runId} finishReason={finishReason} />}
          {rightTab === "memory" && <MemoryPanel messages={messages} />}
          {rightTab === "config" && <ConfigPanel endpoint={endpoint} onEndpointChange={updateEndpoint} onCheck={() => void checkConnection()} connection={connection} />}
          {rightTab === "logs" && <LogsPanel logs={logs} />}
        </div>
        <div className="flex-shrink-0 px-4 py-3 font-mono text-xs" style={{ borderTop: "1px solid var(--color-border)" }}>
          <div className="mb-2 flex justify-between"><span style={{ color: "var(--color-text-dim)" }}>AI 客服 ID</span><span style={{ color: "var(--color-text-muted)" }}>customer-service-agent</span></div>
          <div className="flex justify-between"><span style={{ color: "var(--color-text-dim)" }}>工作階段</span><span style={{ color: "var(--color-text-muted)" }}>local-session</span></div>
        </div>
      </aside>
    </main>
  );
}
