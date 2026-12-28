'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useAppSelector } from '@/redux/hooks';
import {
  analyzeFrameMatteAndCrop,
  createChromaKeyRenderer,
  CropBounds,
} from '@/lib/chromaKeyWebgl';

const DEFAULT_CROP: CropBounds = {
  uMin: 0.28,
  vMin: 0.04,
  uSize: 0.44,
  vSize: 0.94,
};

const CHROMA_OPTIONS = {
  defaultCrop: DEFAULT_CROP,
  similarity: 0.145,
  smoothness: 0.085,
  spill: 0.72,
  lumaWeight: 0.48,
  padXRatio: 0.06,
  padTopRatio: 0.05,
  padBottomRatio: 0,
};

export default function ChristmasTreeOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const snowfallEnabled = useAppSelector((s) => s.theme.snowfallEnabled);
  const [mounted, setMounted] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<number>(0.78);
  const aspectRatioRef = useRef<number>(0.78);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !snowfallEnabled) {
      setReady(false);
      return;
    }

    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const renderer = createChromaKeyRenderer(canvas, CHROMA_OPTIONS);
    if (!renderer) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const sampleCanvas = document.createElement('canvas');
    let keyColor: [number, number, number] = [0.08, 0.75, 0.18];
    let crop: CropBounds = DEFAULT_CROP;
    let calibrated = false;
    let rafId = 0;
    let disposed = false;

    const ensureCalibration = () => {
      if (calibrated || video.readyState < 2) return;
      const result = analyzeFrameMatteAndCrop(video, sampleCanvas, CHROMA_OPTIONS);
      if (!result) return;
      keyColor = result.keyColor;
      crop = result.crop;
      const croppedAspect =
        (crop.uSize * video.videoWidth) / Math.max(1, crop.vSize * video.videoHeight);
      if (Number.isFinite(croppedAspect) && croppedAspect > 0.2 && croppedAspect < 2.5) {
        aspectRatioRef.current = croppedAspect;
        setAspectRatio(croppedAspect);
      }
      calibrated = true;
      setReady(true);
    };

    const renderFrame = () => {
      if (disposed) return;

      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        ensureCalibration();

        const targetH = Math.min(540, Math.max(320, (canvas.clientHeight || 240) * 2));
        const targetW = Math.max(120, Math.round(targetH * aspectRatioRef.current));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        renderer.render(video, crop, keyColor);
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const startPlayback = () => {
      if (!prefersReducedMotion) {
        video.play().catch(() => {
          // Ignore autoplay promise rejections if browser defers playback until interaction
        });
      }
      renderFrame();
    };

    video.addEventListener('loadeddata', startPlayback);
    if (video.readyState >= 2) {
      startPlayback();
    } else if (!prefersReducedMotion) {
      rafId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      video.removeEventListener('loadeddata', startPlayback);
      video.pause();
    };
  }, [mounted, snowfallEnabled]);

  if (!mounted || !snowfallEnabled) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed bottom-0 right-2 sm:right-4 pointer-events-none select-none z-[10002]"
    >
      <video
        ref={videoRef}
        src="/assets/videos/christmas-tree.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        style={{ position: 'fixed', width: 2, height: 2, opacity: 0.001, pointerEvents: 'none' }}
      />
      <canvas
        ref={canvasRef}
        style={{
          height: 'clamp(180px, 24vh, 268px)',
          width: 'auto',
          aspectRatio: `${aspectRatio}`,
          filter: 'drop-shadow(0 6px 14px rgba(15, 23, 42, 0.28))',
        }}
        className={`block transition-opacity duration-500 ${ready ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
