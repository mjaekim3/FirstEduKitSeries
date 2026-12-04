// 저장 규칙: 선생님이 직접 폴더/파일 이름 규칙을 정함 (테스트: 이 브라우저에만 저장)
export type Rules = { folder: string; file: string };
export const DEFAULT_RULES: Rules = { folder: "{월}월 {주}주차", file: "{반}" };
const KEY = "wlpe-rules";

export function loadRules(): Rules {
  try { return { ...DEFAULT_RULES, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return DEFAULT_RULES; }
}
export function saveRules(r: Rules) {
  try { localStorage.setItem(KEY, JSON.stringify(r)); } catch {}
}

const clean = (s: string) => s.replace(/[\\:*?"<>|]/g, "").trim();

// "12월2주차", "1-3" → 이름 만들기
export function applyRule(rule: string, weekLabel: string, classKey: string) {
  const m = /(\d+)월\s*(\d+)주/.exec(weekLabel);
  const v: Record<string, string> = {
    연도: String(new Date().getFullYear()),
    월: m?.[1] ?? "", 주: m?.[2] ?? "", 주차: weekLabel,
    학년: classKey.split("-")[0], 반: classKey,
  };
  return rule.replace(/\{(연도|월|주차|주|학년|반)\}/g, (_, k) => v[k]);
}

export const folderParts = (path: string) => path.split("/").map(clean).filter(Boolean);
export const fileName = (rule: string, week: string, ck: string) => (clean(applyRule(rule, week, ck)) || ck) + ".jpg";

// ── 폴더에 바로 저장 (크롬·엣지) ──
type Dir = { getDirectoryHandle(n: string, o: { create: boolean }): Promise<Dir>; getFileHandle(n: string, o: { create: boolean }): Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }>; queryPermission?(o: object): Promise<string>; requestPermission?(o: object): Promise<string> };
export const canPickFolder = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

// 고른 폴더를 기억 (IndexedDB)
function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    const o = indexedDB.open("wlpe", 1);
    o.onupgradeneeded = () => o.result.createObjectStore("h");
    o.onerror = () => no(o.error);
    o.onsuccess = () => { const r = fn(o.result.transaction("h", mode).objectStore("h")); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); };
  });
}

export async function getRootFolder(forcePick = false): Promise<Dir> {
  const opt = { mode: "readwrite" };
  if (!forcePick) {
    const saved = await idb<Dir | undefined>("readonly", s => s.get("root")).catch(() => undefined);
    if (saved && ((await saved.queryPermission?.(opt)) === "granted" || (await saved.requestPermission?.(opt)) === "granted")) return saved;
  }
  const dir: Dir = await (window as unknown as { showDirectoryPicker(o: object): Promise<Dir> }).showDirectoryPicker(opt);
  await idb("readwrite", s => s.put(dir, "root")).catch(() => {});
  return dir;
}

export async function writeFile(root: Dir, parts: string[], name: string, blob: Blob) {
  let d = root;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
  const w = await (await d.getFileHandle(name, { create: true })).createWritable();
  await w.write(blob); await w.close(); // 같은 이름이면 덮어씀
}
