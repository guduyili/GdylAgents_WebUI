"use client";

import Link from "next/link";
import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useQueryState } from "nuqs";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Assistant } from "@langchain/langgraph-sdk";
import { getConfig, StandaloneConfig } from "@/lib/config";
import { ClientProvider, useClient } from "@/providers/ClientProvider";
import { Button } from "@/components/ui/button";
import { MarkmapView } from "@/app/components/MarkmapView";
import { useChat } from "@/app/hooks/useChat";

function MindmapStreamView({ assistant }: { assistant: Assistant | null }) {
  const [threadId] = useQueryState("threadId");
  const { files, messages, isThreadLoading } = useChat({ activeAssistant: assistant });

  const mindmapContent = useMemo(() => {
    // Primary: read from thread file state
    const raw = files["/mindmap.md"] ?? files["mindmap.md"];
    if (raw) {
      if (typeof raw === "object" && raw !== null && "content" in raw) {
        const content = (raw as { content?: unknown }).content;
        if (Array.isArray(content)) {
          return content.join("\n");
        }
        return String(content ?? "");
      }
      return String(raw ?? "");
    }

    // Fallback: scan AI messages for mindmap markdown content
    // Look for the last AI message whose text content contains a mindmap heading pattern
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.type !== "ai") continue;
      let text = "";
      if (typeof msg.content === "string") {
        text = msg.content;
      } else if (Array.isArray(msg.content)) {
        text = msg.content
          .map((block: unknown) => {
            if (typeof block === "string") return block;
            if (
              typeof block === "object" &&
              block !== null &&
              "type" in block &&
              (block as { type: string }).type === "text" &&
              "text" in block
            ) {
              return (block as { text: string }).text;
            }
            return "";
          })
          .join("");
      }
      // Heuristic: mindmap markdown starts with a heading and contains "##" sub-sections
      if (text.includes("# ") && text.includes("## ") && text.includes("- ")) {
        // Extract just the markdown portion (strip any surrounding prose)
        const match = text.match(/(#\s+.+[\s\S]+)/);
        if (match) return match[1].trim();
      }
    }

    return "";
  }, [files, messages]);

  const handleRefresh = useCallback(() => {
    window.location.reload();
  }, []);

  return (
    <div className="flex h-screen flex-col bg-background">
      <header className="flex h-16 items-center justify-between border-b border-border px-6">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link href={threadId ? `/?threadId=${encodeURIComponent(threadId)}` : "/"}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
          <div>
            <h1 className="text-lg font-semibold">Mindmap</h1>
            <p className="text-xs text-muted-foreground">
              Preview `mindmap.md` from the current thread file state
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </header>

      <div className="flex-1 overflow-hidden p-6">
        <div className="flex h-full flex-col rounded-lg border border-border bg-card">
          {!threadId ? (
            <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
              Open this page with a `threadId` query parameter.
            </div>
          ) : !assistant ? (
            <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
              Loading assistant...
            </div>
          ) : isThreadLoading && !mindmapContent ? (
            <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
              Loading thread state...
            </div>
          ) : !mindmapContent ? (
            <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
              No `mindmap.md` file found in the current thread state.
            </div>
          ) : (
            <div className="h-full w-full overflow-hidden p-2">
              <MarkmapView content={mindmapContent} />
            </div>
          )}
        </div>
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
      } catch (error) {
        console.error("Failed to fetch assistant:", error);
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
        if (defaultAssistant === undefined) {
          throw new Error("No default assistant found");
        }
        setAssistant(defaultAssistant);
      } catch (error) {
        console.error(
          "Failed to find default assistant from graph_id: try setting the assistant_id directly:",
          error
        );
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
    if (savedConfig) {
      setConfig(savedConfig);
    }
  }, []);

  const langsmithApiKey =
    config?.langsmithApiKey || process.env.NEXT_PUBLIC_LANGSMITH_API_KEY || "";

  if (!config) {
    return (
      <div className="flex h-screen items-center justify-center p-8 text-center">
        <div>
          <h1 className="text-2xl font-bold">Mindmap</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Configure the app first from the home page.
          </p>
          <Button asChild className="mt-4">
            <Link href="/">Go Home</Link>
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
