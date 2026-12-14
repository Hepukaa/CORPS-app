import React, { useEffect, useRef, useState } from 'react';
import { Crop, Image as ImageIcon, Upload, X } from 'lucide-react';
import { HexTileOverlay, makeSafeId } from '../lib/storage';
import { CompactNumInput } from './FormFields';
import { backdropDismissProps } from '../utils/modalBackdrop';

interface HexTileCropModalProps {
  open: boolean;
  onClose: () => void;
  activeZ: number;
  gridCols: number;
  gridRows: number;
  onConfirm: (overlay: HexTileOverlay) => void;
}

const SQRT3 = Math.sqrt(3);

export const HexTileCropModal: React.FC<HexTileCropModalProps> = ({
  open,
  onClose,
  activeZ,
  gridCols,
  gridRows,
  onConfirm,
}) => {
  const [rawSrc, setRawSrc] = useState<string>('');
  const [urlInput, setUrlInput] = useState<string>('');
  const [label, setLabel] = useState<string>('Floor Texture');
  const [q, setQ] = useState<number>(0);
  const [r, setR] = useState<number>(0);
  const [z, setZ] = useState<number>(activeZ);
  const [spanCols, setSpanCols] = useState<number>(Math.min(6, gridCols));
  const [spanRows, setSpanRows] = useState<number>(Math.min(6, gridRows));
  const [opacity, setOpacity] = useState<number>(0.92);

  // Normalized crop rectangle in 0..100 percent of source image
  const [cropX, setCropX] = useState<number>(0);
  const [cropY, setCropY] = useState<number>(0);
  const [cropW, setCropW] = useState<number>(100);
  const [cropH, setCropH] = useState<number>(100);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);

  const previewRef = useRef<HTMLDivElement | null>(null);
  const dragModeRef = useRef<'move' | 'se' | null>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    cropX: number;
    cropY: number;
    cropW: number;
    cropH: number;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setZ(activeZ);
      setErrorMsg('');
    }
  }, [open, activeZ]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const mode = dragModeRef.current;
      const start = dragStartRef.current;
      const box = previewRef.current?.getBoundingClientRect();
      if (!mode || !start || !box || box.width <= 0 || box.height <= 0) return;

      const dxPct = ((e.clientX - start.clientX) / box.width) * 100;
      const dyPct = ((e.clientY - start.clientY) / box.height) * 100;

      if (mode === 'move') {
        const nextX = Math.max(0, Math.min(100 - start.cropW, start.cropX + dxPct));
        const nextY = Math.max(0, Math.min(100 - start.cropH, start.cropY + dyPct));
        setCropX(Math.round(nextX));
        setCropY(Math.round(nextY));
      } else if (mode === 'se') {
        const nextW = Math.max(10, Math.min(100 - start.cropX, start.cropW + dxPct));
        const nextH = Math.max(10, Math.min(100 - start.cropY, start.cropH + dyPct));
        setCropW(Math.round(nextW));
        setCropH(Math.round(nextH));
      }
    };
    const onUp = () => {
      dragModeRef.current = null;
      dragStartRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  if (!open) return null;

  function loadImageFile(file: File) {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select an image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setRawSrc(dataUrl);
      setLabel(file.name.replace(/\.[^.]+$/, '').slice(0, 48) || 'Map Tile');
      setCropX(0);
      setCropY(0);
      setCropW(100);
      setCropH(100);
    };
    reader.readAsDataURL(file);
  }

  function applyUrlSource() {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      setErrorMsg('Image URL must start with https:// or http://.');
      return;
    }
    setErrorMsg('');
    setRawSrc(trimmed);
    setCropX(0);
    setCropY(0);
    setCropW(100);
    setCropH(100);
  }

  function matchHexAspectRatio() {
    if (!imgDims || imgDims.w <= 0 || imgDims.h <= 0) return;
    // Target hex block width / height in world units
    const hexBlockW = SQRT3 * (spanCols + 0.5);
    const hexBlockH = 1.5 * spanRows + 0.5;
    const targetAspect = hexBlockW / hexBlockH;
    const imgAspect = imgDims.w / imgDims.h;

    if (imgAspect > targetAspect) {
      const newW = Math.max(15, Math.min(100, Math.round((targetAspect / imgAspect) * 100)));
      setCropW(newW);
      setCropH(100);
      setCropX(Math.round((100 - newW) / 2));
      setCropY(0);
    } else {
      const newH = Math.max(15, Math.min(100, Math.round((imgAspect / targetAspect) * 100)));
      setCropW(100);
      setCropH(newH);
      setCropX(0);
      setCropY(Math.round((100 - newH) / 2));
    }
  }

  async function handleConfirm() {
    if (!rawSrc) {
      setErrorMsg('Upload an image or paste an image URL first.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      let finalSrc = rawSrc;
      const isDataUrl = rawSrc.startsWith('data:image/');
      if (isDataUrl) {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not decode uploaded image.'));
          el.src = rawSrc;
        });
        const sx = Math.floor((cropX / 100) * img.naturalWidth);
        const sy = Math.floor((cropY / 100) * img.naturalHeight);
        const sw = Math.max(8, Math.floor((cropW / 100) * img.naturalWidth));
        const sh = Math.max(8, Math.floor((cropH / 100) * img.naturalHeight));

        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(sw, sh));
        const tw = Math.max(32, Math.round(sw * scale));
        const th = Math.max(32, Math.round(sh * scale));

        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
          // Compress iteratively to keep under ~110 KB for crisp cloud/party map syncing
          let qStep = 0.84;
          let out = canvas.toDataURL('image/webp', qStep);
          if (!out.startsWith('data:image/webp')) {
            out = canvas.toDataURL('image/jpeg', qStep);
          }
          while (out.length > 115_000 && qStep > 0.35) {
            qStep -= 0.12;
            out = canvas.toDataURL('image/jpeg', qStep);
          }
          finalSrc = out;
        }
      }

      const overlay: HexTileOverlay = {
        id: makeSafeId('tile'),
        label: (label.trim() || 'Map Tile').slice(0, 60),
        imageData: finalSrc,
        q: Math.max(0, Math.min(gridCols - 1, Math.round(q))),
        r: Math.max(0, Math.min(gridRows - 1, Math.round(r))),
        z: Math.max(-5, Math.min(10, Math.round(z))),
        spanCols: Math.max(1, Math.min(gridCols, Math.round(spanCols))),
        spanRows: Math.max(1, Math.min(gridRows, Math.round(spanRows))),
        opacity: Math.max(0.15, Math.min(1, opacity)),
      };
      onConfirm(overlay);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to crop image.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Upload and Crop Map Tile Texture"
      {...backdropDismissProps(onClose)}
    >
      <div className="w-full max-w-2xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm text-[var(--ink-main)]">
            <Crop className="w-4 h-4 text-[var(--accent)]" />
            Upload &amp; Crop Map Tile Texture
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close crop modal"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          {/* Source Upload / URL */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold cursor-pointer hover:opacity-90">
              <Upload className="w-3.5 h-3.5" /> Choose Image File
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) loadImageFile(f);
                  e.target.value = '';
                }}
              />
            </label>
            <div className="flex-1 min-w-[200px] flex items-center gap-1">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Or paste https:// image URL…"
                className="flex-1 px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
              <button
                type="button"
                onClick={applyUrlSource}
                className="px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Load
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="px-2.5 py-1.5 border border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--danger)]">
              {errorMsg}
            </div>
          )}

          {/* Hex Coverage Settings */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-[var(--bg-well)] p-2.5 border border-[var(--border-line)]">
            <label className="col-span-2">
              <span className="block text-[10px] uppercase text-[var(--ink-muted)] mb-0.5">Tile Label</span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={60}
                className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </label>
            <label>
              <span className="block text-[10px] uppercase text-[var(--ink-muted)] mb-0.5">Span Cols</span>
              <CompactNumInput
                min={1}
                max={gridCols}
                fallback={1}
                value={spanCols}
                onChange={(n) => setSpanCols(Math.max(1, Math.min(gridCols, n)))}
                className="w-full px-2 py-1 font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </label>
            <label>
              <span className="block text-[10px] uppercase text-[var(--ink-muted)] mb-0.5">Span Rows</span>
              <CompactNumInput
                min={1}
                max={gridRows}
                fallback={1}
                value={spanRows}
                onChange={(n) => setSpanRows(Math.max(1, Math.min(gridRows, n)))}
                className="w-full px-2 py-1 font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </label>
            <label>
              <span className="block text-[10px] uppercase text-[var(--ink-muted)] mb-0.5">Anchor Q</span>
              <CompactNumInput
                min={0}
                max={gridCols - 1}
                value={q}
                onChange={(n) => setQ(Math.max(0, Math.min(gridCols - 1, n)))}
                className="w-full px-2 py-1 font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </label>
            <label>
              <span className="block text-[10px] uppercase text-[var(--ink-muted)] mb-0.5">Anchor R</span>
              <CompactNumInput
                min={0}
                max={gridRows - 1}
                value={r}
                onChange={(n) => setR(Math.max(0, Math.min(gridRows - 1, n)))}
                className="w-full px-2 py-1 font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </label>
            <label className="col-span-2 sm:col-span-2">
              <span className="block text-[10px] uppercase text-[var(--ink-muted)] mb-0.5">Z-Layer (Elevation)</span>
              <CompactNumInput
                min={-3}
                max={5}
                value={z}
                onChange={(n) => setZ(Math.max(-3, Math.min(5, n)))}
                className="w-full px-2 py-1 font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </label>
            <label className="col-span-2 sm:col-span-2">
              <span className="block text-[10px] uppercase text-[var(--ink-muted)] mb-0.5">
                Opacity ({Math.round(opacity * 100)}%)
              </span>
              <input
                type="range"
                min={20}
                max={100}
                value={Math.round(opacity * 100)}
                onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                className="w-full accent-[var(--accent)]"
              />
            </label>
            <div className="col-span-2 flex items-end">
              <button
                type="button"
                disabled={!imgDims}
                onClick={matchHexAspectRatio}
                className="w-full px-2 py-1 border border-[var(--accent-sec)] text-[var(--accent-sec)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] font-medium cursor-pointer disabled:opacity-40"
              >
                Fit Crop to {spanCols}×{spanRows} Hex Aspect
              </button>
            </div>
          </div>

          {/* Interactive Crop Preview */}
          {rawSrc ? (
            <div className="space-y-2">
              <div className="text-[11px] text-[var(--ink-muted)] flex flex-wrap justify-between gap-2">
                <span>
                  Drag inside the cyan box to pan crop, or drag the bottom-right corner handle to resize.
                </span>
                <span className="font-mono-num">
                  Crop: X {cropX}% · Y {cropY}% · W {cropW}% · H {cropH}%
                </span>
              </div>
              <div className="flex justify-center bg-neutral-950 p-2 border border-[var(--border-line)]">
                <div ref={previewRef} className="relative inline-block max-w-full max-h-[340px] select-none overflow-hidden">
                  <img
                    src={rawSrc}
                    alt="Crop source preview"
                    draggable={false}
                    onLoad={(e) => {
                      const el = e.currentTarget;
                      setImgDims({ w: el.naturalWidth, h: el.naturalHeight });
                    }}
                    className="block max-w-full max-h-[330px] object-contain pointer-events-none"
                  />
                  {/* Dimmed outside mask via box-shadow on crop frame */}
                  <div
                    onPointerDown={(e) => {
                      e.preventDefault();
                      dragModeRef.current = 'move';
                      dragStartRef.current = {
                        clientX: e.clientX,
                        clientY: e.clientY,
                        cropX,
                        cropY,
                        cropW,
                        cropH,
                      };
                    }}
                    style={{
                      left: `${cropX}%`,
                      top: `${cropY}%`,
                      width: `${cropW}%`,
                      height: `${cropH}%`,
                      boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.58)',
                    }}
                    className="absolute border-2 border-cyan-400 cursor-move"
                  >
                    {/* Subtle hex division guide lines */}
                    <div
                      className="w-full h-full pointer-events-none opacity-45"
                      style={{
                        backgroundImage:
                          'linear-gradient(to right, rgba(34,211,238,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.45) 1px, transparent 1px)',
                        backgroundSize: `${100 / Math.max(1, spanCols)}% ${100 / Math.max(1, spanRows)}%`,
                      }}
                    />
                    <div className="absolute top-1 left-1 px-1 py-0.5 bg-black/75 text-cyan-300 font-mono text-[10px] pointer-events-none">
                      {spanCols}×{spanRows} hexes (Z{z >= 0 ? `+${z}` : z})
                    </div>
                    {/* Resize SE Handle */}
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        dragModeRef.current = 'se';
                        dragStartRef.current = {
                          clientX: e.clientX,
                          clientY: e.clientY,
                          cropX,
                          cropY,
                          cropW,
                          cropH,
                        };
                      }}
                      title="Drag to resize crop region"
                      className="absolute -bottom-2 -right-2 w-4 h-4 bg-cyan-400 border border-neutral-950 cursor-nwse-resize"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="border-2 border-dashed border-[var(--border-line)] bg-[var(--bg-well)] py-10 px-4 text-center text-[var(--ink-muted)] space-y-2">
              <ImageIcon className="w-8 h-8 mx-auto opacity-50" />
              <div>
                Upload a floor plan, metal decking, stone tile, or terrain texture to crop and snap onto a{' '}
                <strong>{spanCols} × {spanRows}</strong> hex region.
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!rawSrc || busy}
            onClick={() => void handleConfirm()}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Cropping…' : `Apply ${spanCols}×${spanRows} Tile to Z${z >= 0 ? `+${z}` : z}`}
          </button>
        </div>
      </div>
    </div>
  );
};
