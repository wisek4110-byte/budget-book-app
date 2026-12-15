"use client";
// 사진 처리 (브라우저 전용): 불러오기·축소·압축, 문서 윤곽 찾기, 원근 보정, 스캔 보정
export type Pt = { x: number; y: number };
export type Quad = [Pt, Pt, Pt, Pt]; // 왼쪽위, 오른쪽위, 오른쪽아래, 왼쪽아래

const MAX_UPLOAD = 3.6 * 1024 * 1024; // 서버 한도(4MB) 아래로

export function canScan() {
  return typeof window !== "undefined" && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
}

export function newCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
const ctx2d = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!;

// 파일 → 캔버스 (사진 방향 정보 반영, 긴 변 maxSide로 축소)
export async function fileToCanvas(file: Blob, maxSide = 2600): Promise<HTMLCanvasElement> {
  let src: CanvasImageSource & { width: number; height: number };
  try {
    src = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  } catch {
    src = await new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("이 형식의 사진은 열 수 없어요 (JPG/PNG로 다시 시도해 주세요)")); };
      img.src = url;
    });
  }
  const w = (src as any).naturalWidth || src.width;
  const h = (src as any).naturalHeight || src.height;
  const s = Math.min(1, maxSide / Math.max(w, h));
  const c = newCanvas(w * s, h * s);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, c.width, c.height);
  if ("close" in src && typeof (src as ImageBitmap).close === "function") (src as ImageBitmap).close();
  return c;
}

export function scaleCanvas(src: HTMLCanvasElement, maxSide: number) {
  const s = Math.min(1, maxSide / Math.max(src.width, src.height));
  if (s === 1) return src;
  const c = newCanvas(src.width * s, src.height * s);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

// 캔버스 → JPEG (용량이 크면 품질·크기를 낮춰 다시)
export async function canvasToJpeg(c: HTMLCanvasElement, maxSide = 2000, quality = 0.85): Promise<Blob> {
  let cur = scaleCanvas(c, maxSide);
  let q = quality;
  for (let i = 0; i < 6; i++) {
    const blob = await new Promise<Blob | null>((r) => cur.toBlob(r, "image/jpeg", q));
    if (!blob) throw new Error("사진을 저장하지 못했어요");
    if (blob.size <= MAX_UPLOAD) return blob;
    if (q > 0.6) q -= 0.1;
    else cur = scaleCanvas(cur, Math.max(cur.width, cur.height) * 0.8);
  }
  throw new Error("사진이 너무 커요");
}

// ───────── 문서 윤곽 찾기 (밝은 종이가 배경보다 밝다고 가정) ─────────
export function detectDocument(src: HTMLCanvasElement | HTMLVideoElement, sw?: number, sh?: number): Quad | null {
  const W0 = sw ?? (src as HTMLCanvasElement).width;
  const H0 = sh ?? (src as HTMLCanvasElement).height;
  if (!W0 || !H0) return null;
  const s = 220 / Math.max(W0, H0);
  const w = Math.max(8, Math.round(W0 * s));
  const h = Math.max(8, Math.round(H0 * s));
  const c = newCanvas(w, h);
  const g = ctx2d(c);
  g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const n = w * h;
  const gray = new Uint8Array(n);
  const hist = new Array(256).fill(0);
  for (let i = 0; i < n; i++) {
    const v = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) | 0;
    gray[i] = v;
    hist[v]++;
  }
  // 오츠(Otsu) 임계값
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; thr = t; }
  }
  // 밝은 영역 중 가장 큰 덩어리
  const label = new Int32Array(n).fill(-1);
  const stack = new Int32Array(n);
  let bestSize = 0, bestLabel = -1, cur = 0;
  for (let i = 0; i < n; i++) {
    if (gray[i] <= thr || label[i] !== -1) continue;
    let sp = 0, size = 0;
    stack[sp++] = i;
    label[i] = cur;
    while (sp) {
      const p = stack[--sp];
      size++;
      const x = p % w, y = (p / w) | 0;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) if (q >= 0 && label[q] === -1 && gray[q] > thr) { label[q] = cur; stack[sp++] = q; }
    }
    if (size > bestSize) { bestSize = size; bestLabel = cur; }
    cur++;
  }
  if (bestLabel < 0 || bestSize < n * 0.12 || bestSize > n * 0.97) return null;
  // 네 모서리: x+y 최소/최대, x−y 최소/최대
  let tl = 0, br = 0, tr = 0, bl = 0;
  let mTL = Infinity, mBR = -Infinity, mTR = -Infinity, mBL = Infinity;
  for (let i = 0; i < n; i++) {
    if (label[i] !== bestLabel) continue;
    const x = i % w, y = (i / w) | 0;
    if (x + y < mTL) { mTL = x + y; tl = i; }
    if (x + y > mBR) { mBR = x + y; br = i; }
    if (x - y > mTR) { mTR = x - y; tr = i; }
    if (x - y < mBL) { mBL = x - y; bl = i; }
  }
  const pt = (i: number): Pt => ({ x: ((i % w) + 0.5) / s, y: (((i / w) | 0) + 0.5) / s });
  const q: Quad = [pt(tl), pt(tr), pt(br), pt(bl)];
  // 너무 납작하거나 꼬인 모양이면 실패로 처리
  const area = Math.abs(shoelace(q));
  if (area < W0 * H0 * 0.1) return null;
  return q;
}

function shoelace(q: Quad) {
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i], r = q[(i + 1) % 4];
    a += p.x * r.y - r.x * p.y;
  }
  return a / 2;
}

export function defaultQuad(w: number, h: number, inset = 0.08): Quad {
  const dx = w * inset, dy = h * inset;
  return [{ x: dx, y: dy }, { x: w - dx, y: dy }, { x: w - dx, y: h - dy }, { x: dx, y: h - dy }];
}

// ───────── 원근 보정 ─────────
// dst(사각형) → src(사각형 네 점) 호모그래피
function homography(from: Pt[], to: Pt[]) {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i], { x: u, y: v } = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // 가우스 소거
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    const div = A[c][c] || 1e-12;
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / div;
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  return b.map((v, i) => v / A[i][i]).concat(1);
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export function warpQuad(src: HTMLCanvasElement, q: Quad, maxSide = 2400): HTMLCanvasElement {
  let W = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  let H = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const s = Math.min(1, maxSide / Math.max(W, H));
  W = Math.max(20, Math.round(W * s));
  H = Math.max(20, Math.round(H * s));
  const m = homography([{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }], q);
  const sd = ctx2d(src).getImageData(0, 0, src.width, src.height).data;
  const sw = src.width, sh = src.height;
  const out = newCanvas(W, H);
  const og = ctx2d(out);
  const img = og.createImageData(W, H);
  const od = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const z = m[6] * x + m[7] * y + m[8];
      let u = (m[0] * x + m[1] * y + m[2]) / z;
      let v = (m[3] * x + m[4] * y + m[5]) / z;
      u = Math.min(sw - 1.001, Math.max(0, u));
      v = Math.min(sh - 1.001, Math.max(0, v));
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      const o = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) {
        const top = sd[i00 + k] * (1 - fx) + sd[i10 + k] * fx;
        const bot = sd[i01 + k] * (1 - fx) + sd[i11 + k] * fx;
        od[o + k] = top * (1 - fy) + bot * fy;
      }
      od[o + 3] = 255;
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}

// ───────── 스캔 보정 ─────────
// doc: 흑백 문서(그림자·얼룩 제거, 글씨 선명) / color: 컬러 자동 보정
export function enhance(src: HTMLCanvasElement, mode: "doc" | "color" | "none"): HTMLCanvasElement {
  if (mode === "none") return src;
  const W = src.width, H = src.height;
  const out = newCanvas(W, H);
  const og = ctx2d(out);
  og.drawImage(src, 0, 0);
  const img = og.getImageData(0, 0, W, H);
  const d = img.data;
  if (mode === "doc") {
    // 배경(종이) 밝기 추정: 16px 칸마다 가장 밝은 값 → 살짝 흐림 → 부드럽게 확대
    const B = 16;
    const gw = Math.ceil(W / B), gh = Math.ceil(H / B);
    const gray = new Float32Array(W * H);
    const grid = new Float32Array(gw * gh);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        gray[y * W + x] = g;
        const gi = ((y / B) | 0) * gw + ((x / B) | 0);
        if (g > grid[gi]) grid[gi] = g;
      }
    }
    const blur = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        let acc = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
          acc += grid[yy * gw + xx]; cnt++;
        }
        blur[y * gw + x] = acc / cnt;
      }
    }
    for (let y = 0; y < H; y++) {
      const gy = Math.min(gh - 1, Math.max(0, y / B - 0.5));
      const y0 = gy | 0, y1 = Math.min(gh - 1, y0 + 1), fy = gy - y0;
      for (let x = 0; x < W; x++) {
        const gx = Math.min(gw - 1, Math.max(0, x / B - 0.5));
        const x0 = gx | 0, x1 = Math.min(gw - 1, x0 + 1), fx = gx - x0;
        const bgv =
          (blur[y0 * gw + x0] * (1 - fx) + blur[y0 * gw + x1] * fx) * (1 - fy) +
          (blur[y1 * gw + x0] * (1 - fx) + blur[y1 * gw + x1] * fx) * fy;
        let v = (gray[y * W + x] / Math.max(bgv, 40)) * 255; // 나누기로 그림자·얼룩 제거
        v = (v - 90) * (255 / (235 - 90)); // 글씨는 진하게, 종이는 하얗게
        v = v < 0 ? 0 : v > 255 ? 255 : v;
        const i = (y * W + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    }
  } else {
    // 채널별 1%~99% 구간을 펼침
    for (let k = 0; k < 3; k++) {
      const hist = new Uint32Array(256);
      for (let i = k; i < d.length; i += 4) hist[d[i]]++;
      const n = d.length / 4;
      let lo = 0, hi = 255, acc = 0;
      while (lo < 255 && (acc += hist[lo]) < n * 0.01) lo++;
      acc = 0;
      while (hi > 0 && (acc += hist[hi]) < n * 0.01) hi--;
      const span = Math.max(1, hi - lo);
      for (let i = k; i < d.length; i += 4) {
        const v = ((d[i] - lo) * 255) / span;
        d[i] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}
