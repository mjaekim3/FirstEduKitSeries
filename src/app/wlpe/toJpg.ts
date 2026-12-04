// 브라우저에서 PDF → JPG 변환 + 아래 여백 자르기 (Render 파이썬 서버와 같은 결과)
const DENSITY = 0.05; // 진한 픽셀이 5% 이상인 행만 내용으로 봄

let pdfjs: typeof import("pdfjs-dist") | null = null;
async function lib() {
  if (!pdfjs) {
    pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  }
  return pdfjs;
}

export async function pdfToJpg(pdf: ArrayBuffer, DPI = 300): Promise<Blob> {
  const PAD = Math.round((14 / 72) * DPI); // 아래 여백 14pt
  const { getDocument } = await lib();
  const task = getDocument({ data: pdf.slice(0) });
  const doc = await task.promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: DPI / 72 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
  await task.destroy();

  const W = canvas.width, H = canvas.height;
  const d = ctx.getImageData(0, 0, W, H).data;
  let bot = H - 1;
  for (; bot > 0; bot--) {
    let n = 0;
    for (let i = (bot * W) * 4, end = i + W * 4; i < end; i += 4)
      if (d[i] + d[i + 1] + d[i + 2] < 600) n++;
    if (n / W >= DENSITY) break;
  }
  const h = Math.min(H, bot + 1 + PAD);
  const out = document.createElement("canvas");
  out.width = W; out.height = h;
  out.getContext("2d")!.drawImage(canvas, 0, 0);
  return new Promise((ok, no) => out.toBlob(b => (b ? ok(b) : no(new Error("JPG 변환 실패"))), "image/jpeg", 0.92));
}

// 구글은 짧은 시간에 내보내기가 몰리면 거절(429)하므로 한 번에 1개씩 받음
let active = 0;
const queue: (() => void)[] = [];
async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= 1) await new Promise<void>(r => queue.push(r));
  active++;
  try { return await fn(); } finally { active--; queue.shift()?.(); }
}

const isPdf = (b: ArrayBuffer) => new TextDecoder().decode(b.slice(0, 5)) === "%PDF-";

// 화면에 진행 상황을 알려주기 위한 연결 고리
let onStart: (gid: string) => void = () => {};
let onWait: (sec: number) => void = () => {};
export function setListeners(start: typeof onStart, wait: typeof onWait) { onStart = start; onWait = wait; }

async function download(gid: string): Promise<ArrayBuffer> {
  for (let i = 0; ; i++) {
    const r = await limited(() => { onStart(gid); return fetch(`/api/sheets?action=export&gid=${encodeURIComponent(gid)}`); });
    const b = r.ok ? await r.arrayBuffer() : null;
    if (b && isPdf(b)) return b;
    if (i >= 4) throw new Error(`PDF 가져오기 실패 (${r.status}) — 1분 뒤 다시 눌러 주세요`);
    const sec = [5, 10, 20, 30][i];
    onWait(sec);
    await new Promise(res => setTimeout(res, sec * 1000)); // 구글 제한이 풀릴 때까지 기다렸다 재시도
  }
}

// PDF는 한 번만 받아서 재사용 (미리 받아두기용)
const cache = new Map<string, Promise<ArrayBuffer>>();
export function getPdf(gid: string) {
  let p = cache.get(gid);
  if (!p) {
    p = download(gid);
    p.catch(() => cache.delete(gid));
    cache.set(gid, p);
  }
  return p;
}

export async function fetchJpg(gid: string, dpi = 300): Promise<Blob> {
  return pdfToJpg(await getPdf(gid), dpi);
}
