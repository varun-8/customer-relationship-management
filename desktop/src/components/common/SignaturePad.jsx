import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Trash2, Upload, PenTool } from 'lucide-react';

/**
 * Reusable HiDPI pointer-event signature pad with undo, clear, and optional image upload.
 * Emits a PNG/image data URL via `onChange(dataUrl)` or `''` when cleared.
 */
export const SignaturePad = ({
  value = '',
  onChange,
  height = 140,
  allowUpload = false,
  placeholder = 'Draw signature here using mouse, trackpad, or touch',
  penColor = '#0F172A',
}) => {
  const canvasRef = useRef(null);
  const strokesRef = useRef([]);
  const activeStrokeRef = useRef(null);
  const [hasDrawing, setHasDrawing] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const redraw = (strokes) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = penColor;

    for (const pts of strokes) {
      if (!pts.length) continue;
      ctx.beginPath();
      if (pts.length === 1) {
        ctx.arc(pts[0].x, pts[0].y, 1.2, 0, Math.PI * 2);
        ctx.fillStyle = penColor;
        ctx.fill();
        continue;
      }
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) {
        const prev = pts[i - 1];
        const curr = pts[i];
        ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + curr.x) / 2, (prev.y + curr.y) / 2);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(260, Math.round(rect.width * dpr));
      const h = Math.round(height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        redraw(strokesRef.current);
      }
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);

  const emitCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas || strokesRef.current.length === 0) {
      setHasDrawing(false);
      onChange && onChange('');
      return;
    }
    setHasDrawing(true);
    onChange && onChange(canvas.toDataURL('image/png'));
  };

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    setUploadError('');
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(e.pointerId);
    const pt = getPos(e);
    activeStrokeRef.current = [pt];
    strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
    redraw(strokesRef.current);
  };

  const handlePointerMove = (e) => {
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.push(getPos(e));
    redraw(strokesRef.current);
  };

  const handlePointerUp = () => {
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current = null;
    emitCanvas();
  };

  const handleUndo = () => {
    if (!strokesRef.current.length) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    redraw(strokesRef.current);
    emitCanvas();
  };

  const handleClear = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    redraw([]);
    setHasDrawing(false);
    setUploadError('');
    onChange && onChange('');
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
      setUploadError('Please upload a PNG, JPG, or WebP signature image.');
      return;
    }
    if (file.size > 1024 * 1024) {
      setUploadError('Image must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 420;
        const maxH = 150;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const off = document.createElement('canvas');
        off.width = Math.max(1, Math.round(img.width * scale));
        off.height = Math.max(1, Math.round(img.height * scale));
        off.getContext('2d').drawImage(img, 0, 0, off.width, off.height);
        const outUrl = off.toDataURL('image/png');
        if (outUrl.length > 340000) {
          setUploadError('Signature image is too detailed. Try a simpler image or draw it directly.');
          return;
        }
        strokesRef.current = [];
        setHasDrawing(false);
        onChange && onChange(outUrl);
      };
      img.onerror = () => setUploadError('Could not read that image.');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const hasSavedImage = Boolean(value && !hasDrawing && strokesRef.current.length === 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div
        style={{
          position: 'relative',
          border: '1.5px dashed #CBD5E1',
          borderRadius: 12,
          background: '#F8FAFC',
          overflow: 'hidden',
          minHeight: height,
        }}
      >
        {hasSavedImage ? (
          <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12, background: '#FFFFFF' }}>
            <img src={value} alt="Saved signature" style={{ maxHeight: height - 24, maxWidth: '100%', objectFit: 'contain' }} />
          </div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ width: '100%', height, display: 'block', touchAction: 'none', cursor: 'crosshair' }}
            />
            {!hasDrawing && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  color: '#94A3B8',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <PenTool size={14} />
                <span>{placeholder}</span>
              </div>
            )}
          </>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {!hasSavedImage && (
            <button type="button" className="cs-secondary" style={{ height: 30, fontSize: 12 }} onClick={handleUndo} disabled={!hasDrawing}>
              <RotateCcw size={13} /> Undo
            </button>
          )}
          <button type="button" className="cs-secondary" style={{ height: 30, fontSize: 12 }} onClick={handleClear} disabled={!value && !hasDrawing}>
            <Trash2 size={13} /> {hasSavedImage ? 'Remove / Re-draw' : 'Clear'}
          </button>
          {allowUpload && (
            <label className="cs-secondary" style={{ height: 30, fontSize: 12, cursor: 'pointer' }}>
              <Upload size={13} /> Upload signature
              <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleFileUpload} />
            </label>
          )}
        </div>
        {value && (
          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#047857' }}>
            E-signature ready
          </span>
        )}
      </div>

      {uploadError && <span style={{ fontSize: 12, fontWeight: 600, color: '#B91C1C' }}>{uploadError}</span>}
    </div>
  );
};
