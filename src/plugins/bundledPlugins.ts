import { pluginCommand, pluginError, type InstalledPlugin } from "./client";

// 随应用内封的社区片源（poisonhs/HGhub-Plugin），首次启动时自动导入插件目录。
const sources = import.meta.glob("../bundled-plugins/*.js", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const BUNDLED_KEY = "hpp.bundled.v1";

interface BundledPlugin { id: string; code: string }

function pluginId(code: string, path: string): string {
  const match = /export\s+const\s+meta\s*=\s*\{[\s\S]*?\bid\s*:\s*['"]([^'"]+)['"]/.exec(code);
  if (!match) throw new Error(`内封片源缺少 meta.id：${path}`);
  return match[1];
}

const bundled: BundledPlugin[] = Object.entries(sources).map(([path, code]) => ({ id: pluginId(code, path), code }));
let syncing: Promise<boolean> | null = null;

// 一次性补齐缺失的内封片源；标记写入后不再自动安装，用户删除片源不会在下次启动时被装回。
export function syncBundledPlugins(): Promise<boolean> {
  try { if (localStorage.getItem(BUNDLED_KEY) === "1") return Promise.resolve(false); } catch { /* storage may be unavailable */ }
  if (syncing) return syncing;
  syncing = (async () => {
    const installed = await pluginCommand<InstalledPlugin[]>("list");
    const have = new Set(installed.map(p => p.meta.id));
    const missing = bundled.filter(p => !have.has(p.id));
    const failed: string[] = [];
    for (const plugin of missing) {
      try {
        await pluginCommand("import", { code: plugin.code, source: `内封片源 ${plugin.id}`, allowDowngrade: false, installOnly: false });
      } catch (e) {
        failed.push(`${plugin.id}：${pluginError(e)}`);
      }
    }
    if (failed.length) throw new Error(`内封片源导入失败：${failed.join("；")}`);
    try { localStorage.setItem(BUNDLED_KEY, "1"); } catch { /* cache is best-effort */ }
    return missing.length > 0;
  })().finally(() => { syncing = null; });
  return syncing;
}
