import React, { useEffect, useRef } from 'react';
import { CANVAS_H, CANVAS_W, PixelArenaRenderer } from '../game/pixelRenderer';

interface ArenaCanvasProps {
  renderer: PixelArenaRenderer;
}

const SCALE = 2;

export const ArenaCanvas: React.FC<ArenaCanvasProps> = ({ renderer }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;

      renderer.update(rawDt);

      ctx.save();
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      renderer.render(ctx);
      ctx.restore();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [renderer]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#070A10] p-4 lg:p-5">
      <canvas
        ref={canvasRef}
        width={CANVAS_W * SCALE}
        height={CANVAS_H * SCALE}
        className="pixel-canvas h-full w-full object-contain rounded-[3px] border border-[#1E2633] shadow-[0_12px_40px_rgba(0,0,0,0.65)]"
      />
    </div>
  );
};
