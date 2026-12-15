"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { canScan, canvasToJpeg, defaultQuad, detectDocument, enhance, fileToCanvas, newCanvas, warpQuad, type Pt, type Quad } from "@/lib/image";
import { useApp } from "./AppContext";
import Icon from "./Icon";
import { useBackClose } from "./Sheet";

export type LocalPhoto = { key: string; blob: Blob; url: string; scanned?: boolean };
const MAX_PHOTOS = 10;
let seq = 0;
const mk = (blob: Blob, scanned = false): LocalPhoto => ({ key: `p${Date.now()}-${seq++}`, blob, url: URL.createObjectURL(blob), scanned });

// ───────── 사진 첨부 칸: 촬영 · 스캔 · 갤러리 ─────────
export default function PhotoPicker({ photos, onChange, existing = 0 }: { photos: LocalPhoto[]; onChange: (p: LocalPhoto[]) => void; existing?: number }) {
  const { toast } = useApp();
  const id = useId();
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const [scanOk, setScanOk] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [editing, setEditing] = useState<{ photo: LocalPhoto; canvas: HTMLCanvasElement } | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(photos);
  latest.current = photos;
  const left = MAX_PHOTOS - existing - photos.length;

  useEffect(() => setScanOk(canScan()), []);
  // 화면을 떠날 때 미리보기 주소 정리
  useEffect(() => () => latest.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files].slice(0, Math.max(0, left));
    if (files.length > list.length) toast(`사진은 한 거래에 ${MAX_PHOTOS}장까지 붙일 수 있어요`, true);
    setBusy(true);
    const added: LocalPhoto[] = [];
    for (const f of list) {
      try {
        const c = await fileToCanvas(f, 2600);
        added.push(mk(await canvasToJpeg(c, 2000, 0.85)));
      } catch (e: any) {
        toast(e.message || "사진을 불러오지 못했어요", true);
      }
    }
    setBusy(false);
    if (added.length) onChange([...latest.current, ...added]);
  }

  function remove(p: LocalPhoto) {
    URL.revokeObjectURL(p.url);
    onChange(photos.filter((x) => x.key !== p.key));
  }

  async function openEditor(p: LocalPhoto) {
    try {
      setEditing({ photo: p, canvas: await fileToCanvas(p.blob, 2600) });
    } catch (e: any) {
      toast(e.message, true);
    }
  }

  const onScanned = useCallback(
    (blob: Blob) => {
      setScanning(false);
      onChange([...latest.current, mk(blob, true)]);
    },
    [onChange]
  );

  return (
    <div className="field">
      <span className="field-label" id={`${id}-l`}>
        사진 <span className="faint">(선택 · 노션 페이지 본문에 첨부)</span>
      </span>
      <div className="photo-actions" role="group" aria-labelledby={`${id}-l`}>
        <button type="button" className="btn small" disabled={left <= 0 || busy} onClick={() => camRef.current?.click()}>
          <Icon name="camera" size={18} />촬영
        </button>
        {scanOk && (
          <button type="button" className="btn small" disabled={left <= 0 || busy} onClick={() => setScanning(true)}>
            <Icon name="scan" size={18} />스캔
          </button>
        )}
        <button type="button" className="btn small" disabled={left <= 0 || busy} onClick={() => galRef.current?.click()}>
          <Icon name="image" size={18} />갤러리
        </button>
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <input ref={galRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      </div>
      {(photos.length > 0 || busy) && (
        <ul className="thumbs" aria-label="첨부할 사진">
          {photos.map((p, i) => (
            <li key={p.key} className="thumb">
              <button type="button" className="thumb-img" onClick={() => openEditor(p)} aria-label={`사진 ${i + 1} 자르기·보정`}>
                <img src={p.url} alt="" />
                {p.scanned && <span className="thumb-tag">스캔</span>}
              </button>
              <button type="button" className="thumb-x" onClick={() => remove(p)} aria-label={`사진 ${i + 1} 빼기`}>
                <Icon name="x" size={16} stroke={2.5} />
              </button>
            </li>
          ))}
          {busy && <li className="thumb loading" aria-label="사진 처리 중"><span className="spinner-sm" /></li>}
        </ul>
      )}
      {photos.length > 0 && <p className="faint" style={{ margin: 0 }}>사진을 누르면 자르기·스캔 보정을 할 수 있어요.</p>}

      {scanning && <ScanCamera onDone={onScanned} onClose={() => setScanning(false)} />}
      {editing && (
        <CornerEditor
          canvas={editing.canvas}
          title="자르기·보정"
          onCancel={() => setEditing(null)}
          onDone={(blob) => {
            URL.revokeObjectURL(editing.photo.url);
            const np = { ...mk(blob, true), key: editing.photo.key };
            onChange(latest.current.map((x) => (x.key === editing.photo.key ? np : x)));
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

// ───────── 전체 화면 레이어 공통 (뒤로가기·Esc로 닫힘) ─────────
function Layer({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useBackClose(true, onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // 아래 시트까지 닫히지 않게
      close.current();
    };
    window.addEventListener("keydown", onKey, true);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  return createPortal(
    <div className="layer" ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} data-noswipe>
      {children}
    </div>,
    document.body
  );
}

// ───────── 스캔 카메라: 실시간으로 문서 윤곽을 찾아 표시 ─────────
function ScanCamera({ onDone, onClose }: { onDone: (b: Blob) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [session, setSession] = useState(0);
  const [error, setError] = useState("");
  const [found, setFound] = useState(false);
  const [torch, setTorch] = useState<null | boolean>(null); // null = 지원 안 함
  const [shot, setShot] = useState<HTMLCanvasElement | null>(null);
  const [taking, setTaking] = useState(false);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    let stop = false;
    let timer: number | undefined;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1440 } },
        });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play().catch(() => {});
        const caps: any = stream.getVideoTracks()[0].getCapabilities?.() || {};
        setTorch(caps.torch ? false : null);
        const loop = () => {
          if (stop) return;
          drawGuide();
          timer = window.setTimeout(loop, 280);
        };
        loop();
      } catch (e: any) {
        if (stop) return;
        setError(
          e?.name === "NotAllowedError"
            ? "카메라 권한이 없어요. 브라우저 설정에서 카메라를 허용하거나, 일반 촬영을 이용해 주세요."
            : "이 기기에서는 스캔 카메라를 열 수 없어요. 일반 촬영을 이용해 주세요."
        );
      }
    })();
    return () => {
      stop = true;
      clearTimeout(timer);
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  function drawGuide() {
    const v = videoRef.current, c = overlayRef.current;
    if (!v || !c || !v.videoWidth) return;
    const cw = c.clientWidth, ch = c.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(cw * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    const q = detectDocument(v, v.videoWidth, v.videoHeight);
    setFound(!!q);
    if (!q) return;
    const s = Math.max(cw / v.videoWidth, ch / v.videoHeight);
    const ox = (cw - v.videoWidth * s) / 2, oy = (ch - v.videoHeight * s) / 2;
    g.beginPath();
    q.forEach((p, i) => (i ? g.lineTo(p.x * s + ox, p.y * s + oy) : g.moveTo(p.x * s + ox, p.y * s + oy)));
    g.closePath();
    g.fillStyle = "rgba(29,100,200,0.18)";
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = "#4da3ff";
    g.stroke();
  }

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || torch === null) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as any] });
      setTorch(!torch);
    } catch {}
  }

  async function capture() {
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    setTaking(true);
    let canvas: HTMLCanvasElement | null = null;
    // 지원하면 고해상도 사진으로, 아니면 화면 프레임으로
    try {
      const IC = (window as any).ImageCapture;
      const track = streamRef.current?.getVideoTracks()[0];
      if (IC && track) {
        const blob: Blob = await Promise.race([
          new IC(track).takePhoto(),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 3500)),
        ]);
        canvas = await fileToCanvas(blob, 3000);
      }
    } catch {}
    if (!canvas) {
      canvas = newCanvas(v.videoWidth, v.videoHeight);
      canvas.getContext("2d")!.drawImage(v, 0, 0);
    }
    stopStream();
    setTaking(false);
    setShot(canvas);
  }

  return (
    <Layer label="스캔 카메라" onClose={onClose}>
      {shot ? (
        <EditorBody
          canvas={shot}
          onCancel={onClose}
          onRetake={() => { setShot(null); setFound(false); setError(""); setSession((n) => n + 1); }}
          onDone={onDone}
        />
      ) : (
        <div className="cam">
          <video ref={videoRef} playsInline muted autoPlay />
          <canvas ref={overlayRef} className="cam-overlay" aria-hidden />
          <div className="cam-top">
            <button className="cam-btn" onClick={onClose} aria-label="스캔 닫기"><Icon name="x" /></button>
            <span className="cam-hint" aria-live="polite">
              {error ? "" : found ? "문서를 찾았어요 · 촬영하세요" : "영수증·문서를 어두운 바닥에 놓고 화면에 맞춰 주세요"}
            </span>
            {torch !== null ? (
              <button className="cam-btn" onClick={toggleTorch} aria-pressed={torch} aria-label="플래시"><Icon name="flash" /></button>
            ) : <span style={{ width: 44 }} />}
          </div>
          {error ? (
            <div className="cam-error" role="alert">
              <Icon name="alert" />
              <p>{error}</p>
              <button className="btn" onClick={onClose}>닫기</button>
            </div>
          ) : (
            <div className="cam-bottom">
              <button className={`shutter ${found ? "ready" : ""}`} onClick={capture} disabled={taking} aria-label="사진 찍기">
                {taking && <span className="spinner-sm" />}
              </button>
            </div>
          )}
        </div>
      )}
    </Layer>
  );
}

// ───────── 모서리 맞추기 → 보정 미리보기 ─────────
type Filter = "doc" | "color" | "none";
function CornerEditor({ canvas, title, onDone, onCancel }: { canvas: HTMLCanvasElement; title: string; onDone: (b: Blob) => void; onCancel: () => void }) {
  return (
    <Layer label={title} onClose={onCancel}>
      <EditorBody canvas={canvas} onDone={onDone} onCancel={onCancel} />
    </Layer>
  );
}

function EditorBody({ canvas, onDone, onCancel, onRetake }: { canvas: HTMLCanvasElement; onDone: (b: Blob) => void; onCancel: () => void; onRetake?: () => void }) {
  const [init] = useState(() => {
    const d = detectDocument(canvas);
    return { quad: d || defaultQuad(canvas.width, canvas.height, 0.04), auto: !!d };
  });
  const [quad, setQuad] = useState<Quad>(init.quad);
  const auto = init.auto;
  const [step, setStep] = useState<"corners" | "preview">("corners");
  const [filter, setFilter] = useState<Filter>("doc");
  const [warped, setWarped] = useState<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0, s: 1 });
  const imgUrl = useRef(canvas.toDataURL("image/jpeg", 0.8));
  const drag = useRef<number | null>(null);

  useEffect(() => {
    const fit = () => {
      const el = boxRef.current;
      if (!el) return;
      const s = Math.min(el.clientWidth / canvas.width, el.clientHeight / canvas.height);
      setBox({ w: canvas.width * s, h: canvas.height * s, s });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [canvas, step]);

  // 보정 미리보기
  useEffect(() => {
    if (step !== "preview" || !warped) return;
    const c = enhance(warped, filter);
    const url = c.toDataURL("image/jpeg", 0.85);
    setPreviewUrl(url);
  }, [step, warped, filter]);

  const onPointerDown = (i: number) => (e: React.PointerEvent) => {
    drag.current = i;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (drag.current === null || !boxRef.current) return;
    const r = boxRef.current.querySelector(".ce-stage")!.getBoundingClientRect();
    const x = Math.min(canvas.width, Math.max(0, (e.clientX - r.left) / box.s));
    const y = Math.min(canvas.height, Math.max(0, (e.clientY - r.top) / box.s));
    const i = drag.current;
    setQuad((q) => q.map((p, j) => (j === i ? { x, y } : p)) as Quad);
  };
  const nudge = (i: number) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 20 : 4;
    const d: Record<string, Pt> = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    setQuad((q) => q.map((p, j) => (j === i ? { x: Math.min(canvas.width, Math.max(0, p.x + v.x / box.s)), y: Math.min(canvas.height, Math.max(0, p.y + v.y / box.s)) } : p)) as Quad);
  };

  function next() {
    setBusy(true);
    requestAnimationFrame(() => {
      setWarped(warpQuad(canvas, quad, 2400));
      setStep("preview");
      setBusy(false);
    });
  }

  async function finish() {
    if (!warped) return;
    setBusy(true);
    try {
      onDone(await canvasToJpeg(enhance(warped, filter), 2400, filter === "doc" ? 0.8 : 0.85));
    } finally {
      setBusy(false);
    }
  }

  const corners = ["왼쪽 위", "오른쪽 위", "오른쪽 아래", "왼쪽 아래"];

  return (
    <div className="ce">
        <div className="cam-top">
          <button className="cam-btn" onClick={step === "preview" ? () => setStep("corners") : onCancel} aria-label={step === "preview" ? "모서리 다시 맞추기" : "닫기"}>
            <Icon name={step === "preview" ? "back" : "x"} />
          </button>
          <span className="cam-hint" aria-live="polite">
            {step === "corners" ? (auto ? "찾은 윤곽이에요 · 모서리를 끌어 맞추세요" : "네 모서리를 문서 끝에 맞춰 주세요") : "보정 방식을 고르세요"}
          </span>
          <span style={{ width: 44 }} />
        </div>

        <div className="ce-box" ref={boxRef} onPointerMove={onPointerMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
          {step === "corners" ? (
            <div className="ce-stage" style={{ width: box.w, height: box.h }}>
              <img src={imgUrl.current} alt="찍은 사진" draggable={false} />
              <svg width={box.w} height={box.h} aria-hidden>
                <polygon points={quad.map((p) => `${p.x * box.s},${p.y * box.s}`).join(" ")} />
              </svg>
              {quad.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  className="ce-handle"
                  style={{ left: p.x * box.s, top: p.y * box.s }}
                  onPointerDown={onPointerDown(i)}
                  onKeyDown={nudge(i)}
                  aria-label={`${corners[i]} 모서리 (방향키로 이동)`}
                />
              ))}
            </div>
          ) : previewUrl ? (
            <img className="ce-preview" src={previewUrl} alt="보정한 사진 미리보기" />
          ) : <span className="spinner" />}
        </div>

        <div className="ce-bottom">
          {step === "corners" ? (
            <div className="row">
              {onRetake ? (
                <button className="btn" onClick={onRetake}><Icon name="camera" size={18} />다시 찍기</button>
              ) : (
                <button className="btn" onClick={() => setQuad(defaultQuad(canvas.width, canvas.height, 0))}>전체 선택</button>
              )}
              <button className="btn primary" style={{ flex: 2 }} onClick={next} disabled={busy}>
                {busy ? <span className="spinner-sm" /> : "다음"}
              </button>
            </div>
          ) : (
            <>
              <div className="seg" role="group" aria-label="보정 방식" style={{ marginBottom: 10 }}>
                {([["doc", "문서(흑백)"], ["color", "컬러"], ["none", "원본"]] as [Filter, string][]).map(([k, l]) => (
                  <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
                ))}
              </div>
              <button className="btn primary block lg" onClick={finish} disabled={busy || !previewUrl}>
                {busy ? <><span className="spinner-sm" />저장 중…</> : <><Icon name="check" size={18} />이 사진 사용</>}
              </button>
            </>
          )}
        </div>
      </div>
  );
}
