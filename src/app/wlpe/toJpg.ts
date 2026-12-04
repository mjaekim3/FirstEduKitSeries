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

// PDF는 한 번만 받아서 재사용 (미리 받아두기용)
const cache = new Map<string, Promise<ArrayBuffer>>();
export function getPdf(gid: string) {
  let p = cache.get(gid);
  if (!p) {
    p = fetch(`/api/sheets?action=export&gid=${encodeURIComponent(gid)}`).then(r => {
      if (!r.ok) throw new Error(`PDF 가져오기 실패 (${r.status})`);
      return r.arrayBuffer();
    });
    p.catch(() => cache.delete(gid));
    cache.set(gid, p);
  }
  return p;
}

export async function fetchJpg(gid: string, dpi = 300): Promise<Blob> {
  return pdfToJpg(await getPdf(gid), dpi);
}
