export interface StandaloneConfig {
  deploymentUrl: string;
  assistantId: string;
  langsmithApiKey?: string;
}

const CONFIG_KEY = "deep-agent-config";

export function getConfig(): StandaloneConfig | null {
  if (typeof window === "undefined") return null;

  const stored = localStorage.getItem(CONFIG_KEY);
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // fall through to env defaults
    }
  }

  // 没有 localStorage 时，从环境变量读取默认值（服务器部署时自动跳过弹窗）
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  const envAssistant = process.env.NEXT_PUBLIC_ASSISTANT_ID;
  if (envUrl && envAssistant) {
    return { deploymentUrl: envUrl, assistantId: envAssistant };
  }

  return null;
}

export function saveConfig(config: StandaloneConfig): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

export const ASSISTANT_OPTIONS = [
  { value: "research", label: "research（深度搜索）" },
  { value: "ralph", label: "ralph（自主循环）" },
  { value: "tester", label: "tester（测试用例）" },
] as const;