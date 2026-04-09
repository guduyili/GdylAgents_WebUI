"use client";

import Link from "next/link";
import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQueryState } from "nuqs";
import { ArrowLeft, RefreshCw, Save, Edit2, Eye, Columns2 } from "lucide-react";
import { Assistant, Client } from "@langchain/langgraph-sdk";
import { getConfig, StandaloneConfig } from "@/lib/config";
import { ClientProvider, useClient } from "@/providers/ClientProvider";
import { Button } from "@/components/ui/button";
import { MarkmapView } from "@/app/components/MarkmapView";
import { useChat } from "@/app/hooks/useChat";
import { cn } from "@/lib/utils";

type ViewMode = "edit" | "preview" | "split";

function makeFileData(content: string) {
  const now = new Date().toISOString();
  return {
    content: content.split("\n").map((l) => l + "\n"),
    created_at: now,
    modified_at: now,
  };
}

function MindmapStreamView({ assistant }: { assistant: Assistant | null }) {
  const [threadId] = useQueryState("threadId");
  const { files, messages, isThreadLoading } = useChat({
    activeAssistant: assistant,
  });

  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [editContent, setEditContent] = useState<string>("");
  const [previewContent, setPreviewContent] = useState<string>("");
  const [isSaving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string>("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Parse mindmap content from thread files or messages
  const initialContent = useMemo(() => {
    const raw = files["/mindmap.md"] ?? files["mindmap.md"];
    if (raw) {
      if (typeof raw === "object" && raw !== null && "content" in raw) {
        const c = (raw as { content?: unknown }).content;
        if (Array.isArray(c)) return c.join("");
        return String(c ?? "");
      }
      return String(raw ?? "");
    }
    // Fallback: scan AI messages
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.type !== "ai") continue;
      let text = "";
      if (typeof msg.content === "string") {
        text = msg.content;
      } else if (Array.isArray(msg.content)) {
        text = msg.content
          .map((b: unknown) => {
            if (typeof b === "string") return b;
            if (
              typeof b === "object" &&
              b !== null &&
              "type" in b &&
              (b as { type: string }).type === "text" &&
              "text" in b
            )
              return (b as { text: string }).text;
            return "";
          })
          .join("");
      }
      if (text.includes("# ") && text.includes("## ") && text.includes("- ")) {
        const match = text.match(/(#\s+.+[\s\S]+)/);
        if (match) return match[1].trim();
      }
    }
    return "";
  }, [files, messages]);

  // Sync editContent when thread data loads
  useEffect(() => {
    if (initialContent && !editContent) {
      setEditContent(initialContent);
      setPreviewContent(initialContent);
    }
  }, [initialContent]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced preview update
  const handleEditChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const val = e.target.value;
      setEditContent(val);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        setPreviewContent(val);
      }, 300);
    },
    []
  );

  // Save back to LangGraph thread state
  const handleSave = useCallback(async () => {
    if (!threadId || !editContent) return;
    setSaving(true);
    setSaveMsg("");
    try {
      const config = getConfig();
      if (!config) throw new Error("No config found");
      const apiKey =
        config.langsmithApiKey ||
        process.env.NEXT_PUBLIC_LANGSMITH_API_KEY ||
        "";
      const client = new Client({
        apiUrl: config.deploymentUrl,
        defaultHeaders: apiKey ? { "X-Api-Key": apiKey } : {},
      });
      await client.threads.updateState(threadId, {
        values: {
          files: { "/mindmap.md": makeFileData(editContent) },
        },
      });
      setPreviewContent(editContent);
      setSaveMsg("✅ 已保存");
      setTimeout(() => setSaveMsg(""), 3000);
    } catch (err) {
      console.error("Save mindmap failed:", err);
      setSaveMsg("❌ 保存失败，请重试");
    } finally {
      setSaving(false);
    }
  }, [threadId, editContent]);

  const handleRefresh = useCallback(() => {
    window.location.reload();
  }, []);

  const isEmpty = !initialContent && !isThreadLoading;

  return (
    <div className="flex h-screen flex-col bg-background">
      {/* Header */}
      <header className="flex h-16 flex-shrink-0 items-center justify-between border-b border-border px-6">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link
              href={
                threadId ? `/?threadId=${encodeURIComponent(threadId)}` : "/"
              }
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
          <div>
            <h1 className="text-lg font-semibold">Mindmap</h1>
            <p className="text-xs text-muted-foreground">
              编辑并保存 `/mindmap.md` 到当前 thread 状态
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* View mode toggle */}
          <div className="flex items-center rounded-md border border-border">
            <button
              type="button"
              title="编辑模式"
              onClick={() => setViewMode("edit")}
              className={cn(
                "flex items-center gap-1 rounded-l-md px-3 py-1.5 text-xs transition-colors",
                viewMode === "edit"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent"
              )}
            >
              <Edit2 className="h-3.5 w-3.5" />
              编辑
            </button>
            <button
              type="button"
              title="分栏模式"
              onClick={() => setViewMode("split")}
              className={cn(
                "flex items-center gap-1 border-x border-border px-3 py-1.5 text-xs transition-colors",
                viewMode === "split"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent"
              )}
            >
              <Columns2 className="h-3.5 w-3.5" />
              分栏
            </button>
            <button
              type="button"
              title="预览模式"
              onClick={() => setViewMode("preview")}
              className={cn(
                "flex items-center gap-1 rounded-r-md px-3 py-1.5 text-xs transition-colors",
                viewMode === "preview"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent"
              )}
            >
              <Eye className="h-3.5 w-3.5" />
              预览
            </button>
          </div>

          {saveMsg && (
            <span className="text-xs text-muted-foreground">{saveMsg}</span>
          )}

          <Button variant="outline" size="sm" onClick={handleRefresh}>
            <RefreshCw className="mr-2 h-4 w-4" />
            刷新
          </Button>

          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving || !editContent || !threadId}
            className="bg-[#2F6868] text-white hover:bg-[#2F6868]/80"
          >
            <Save className="mr-2 h-4 w-4" />
            {isSaving ? "保存中..." : "保存"}
          </Button>
        </div>
      </header>

      {/* Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!threadId ? (
          <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
            请通过首页带 `threadId` 参数打开此页面。
          </div>
        ) : !assistant ? (
          <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
            Loading assistant...
          </div>
        ) : isThreadLoading && !initialContent ? (
          <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
            加载 thread 状态中...
          </div>
        ) : isEmpty ? (
          <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
            当前 thread 中未找到 `mindmap.md` 文件。
            <br />
            请先在对话中生成脑图，或在编辑区输入内容后点击保存。
          </div>
        ) : (
          <div
            className={cn(
              "flex h-full w-full overflow-hidden",
              viewMode === "split" ? "flex-row" : "flex-col"
            )}
          >
            {/* Editor panel */}
            {(viewMode === "edit" || viewMode === "split") && (
              <div
                className={cn(
                  "flex flex-col border-border",
                  viewMode === "split"
                    ? "w-1/2 border-r"
                    : "h-full w-full"
                )}
              >
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Markdown 编辑器
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {editContent.split("\n").length} 行 ·{" "}
                    {editContent.length} 字符
                  </span>
                </div>
                <textarea
                  value={editContent}
                  onChange={handleEditChange}
                  spellCheck={false}
                  className="h-0 flex-1 resize-none bg-background p-4 font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground"
                  placeholder="在此输入 Markdown 格式的脑图内容..."
                />
              </div>
            )}

            {/* Preview panel */}
            {(viewMode === "preview" || viewMode === "split") && (
              <div
                className={cn(
                  "flex flex-col",
                  viewMode === "split" ? "w-1/2" : "h-full w-full"
                )}
              >
                <div className="flex items-center border-b border-border bg-muted/40 px-4 py-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Markmap 预览（实时）
                  </span>
                </div>
                <div className="h-0 flex-1 overflow-hidden p-2">
                  {previewContent ? (
                    <MarkmapView content={previewContent} />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                      输入内容后自动预览
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function MindmapPageInner({ config }: { config: StandaloneConfig }) {
  const client = useClient();
  const [assistant, setAssistant] = useState<Assistant | null>(null);

  const fetchAssistant = useCallback(async () => {
    const isUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        config.assistantId
      );

    if (isUUID) {
      try {
        const data = await client.assistants.get(config.assistantId);
        setAssistant(data);
      } catch {
        setAssistant({
          assistant_id: config.assistantId,
          graph_id: config.assistantId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          config: {},
          metadata: {},
          version: 1,
          name: "Assistant",
          context: {},
        });
      }
    } else {
      try {
        const assistants = await client.assistants.search({
          graphId: config.assistantId,
          limit: 100,
        });
        const defaultAssistant = assistants.find(
          (item) => item.metadata?.["created_by"] === "system"
        );
        if (!defaultAssistant) throw new Error("No default assistant found");
        setAssistant(defaultAssistant);
      } catch {
        setAssistant({
          assistant_id: config.assistantId,
          graph_id: config.assistantId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          config: {},
          metadata: {},
          version: 1,
          name: config.assistantId,
          context: {},
        });
      }
    }
  }, [client, config.assistantId]);

  useEffect(() => {
    fetchAssistant();
  }, [fetchAssistant]);

  return <MindmapStreamView assistant={assistant} />;
}

function MindmapPageContent() {
  const [config, setConfig] = useState<StandaloneConfig | null>(null);

  useEffect(() => {
    const savedConfig = getConfig();
    if (savedConfig) setConfig(savedConfig);
  }, []);

  const langsmithApiKey =
    config?.langsmithApiKey || process.env.NEXT_PUBLIC_LANGSMITH_API_KEY || "";

  if (!config) {
    return (
      <div className="flex h-screen items-center justify-center p-8 text-center">
        <div>
          <h1 className="text-2xl font-bold">Mindmap</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            请先在首页完成配置。
          </p>
          <Button asChild className="mt-4">
            <Link href="/">返回首页</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ClientProvider deploymentUrl={config.deploymentUrl} apiKey={langsmithApiKey}>
      <MindmapPageInner config={config} />
    </ClientProvider>
  );
}

export default function MindmapPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center">
          <p className="text-muted-foreground">Loading...</p>
        </div>
      }
    >
      <MindmapPageContent />
    </Suspense>
  );
}
