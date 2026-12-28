'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useAppSelector } from '@/redux/hooks';
import {
  analyzeFrameMatteAndCrop,
  createChromaKeyRenderer,
  CropBounds,
  santaCartMotion,
} from '@/lib/chromaKeyWebgl';

const DEFAULT_CROP: CropBounds = {
  uMin: 0.04,
  vMin: 0.14,
  uSize: 0.92,
  vSize: 0.74,
};

const CHROMA_OPTIONS = {
  defaultCrop: DEFAULT_CROP,
  similarity: 0.135,
  smoothness: 0.08,
  spill: 0.75,
  lumaWeight: 0.54,
  maskRect: { uMin: 0.915, vMin: 0.78, uMax: 1, vMax: 1 },
  padXRatio: 0.02,
  padTopRatio: 0.03,
  padBottomRatio: 0,
};

const INITIAL_DELAY_MS = 1200;
const RUN_GAP_MS = 50_000; // 50-second gap between appearances
const RUN_DURATION_MS = 11_500; // smooth crossing across the viewport

export default function SantaCartOverlay() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const snowfallEnabled = useAppSelector((s) => s.theme.snowfallEnabled);
  const [mounted, setMounted] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<number>(1.85);
  const aspectRatioRef = useRef<number>(1.85);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !snowfallEnabled) {
      santaCartMotion.active = false;
      setIsRunning(false);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      santaCartMotion.active = false;
      return;
    }

    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const renderer = createChromaKeyRenderer(canvas, CHROMA_OPTIONS);
    if (!renderer) return;

    const sampleCanvas = document.createElement('canvas');
    let keyColor: [number, number, number] = [0.05, 0.72, 0.16];
    let crop: CropBounds = DEFAULT_CROP;
    let calibrated = false;
    let rafId = 0;
    let gapTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    let runActive = false;
    let runStartTs = 0;
    let startX = 0;
    let endX = 0;

    const ensureCalibration = () => {
      if (calibrated || video.readyState < 2) return;
      const result = analyzeFrameMatteAndCrop(video, sampleCanvas, CHROMA_OPTIONS);
      if (!result) return;
      keyColor = result.keyColor;
      crop = result.crop;
      const croppedAspect =
        (crop.uSize * video.videoWidth) / Math.max(1, crop.vSize * video.videoHeight);
      if (Number.isFinite(croppedAspect) && croppedAspect > 0.6 && croppedAspect < 3.2) {
        aspectRatioRef.current = croppedAspect;
        setAspectRatio(croppedAspect);
      }
      calibrated = true;
    };

    const stopRunAndScheduleNext = () => {
      runActive = false;
      santaCartMotion.active = false;
      setIsRunning(false);
      video.pause();
      if (gapTimer) clearTimeout(gapTimer);
      gapTimer = setTimeout(() => {
        if (!disposed) {
          startRun();
        }
      }, RUN_GAP_MS);
    };

    const step = (now: number) => {
      if (disposed || !runActive) return;

      const vh = window.innerHeight;
      const displayH = Math.min(185, Math.max(115, vh * 0.165));
      const displayW = displayH * aspectRatioRef.current;

      const elapsed = now - runStartTs;
      const progress = Math.min(1, elapsed / RUN_DURATION_MS);
      const currentX = startX + (endX - startX) * progress;

      if (containerRef.current) {
        containerRef.current.style.transform = `translate3d(${currentX}px, 0, 0)`;
      }

      santaCartMotion.active = true;
      santaCartMotion.x = currentX;
      santaCartMotion.width = displayW;
      santaCartMotion.height = displayH;

      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        ensureCalibration();

        const targetH = Math.min(360, Math.max(220, displayH * 2));
        const targetW = Math.max(180, Math.round(targetH * aspectRatioRef.current));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        renderer.render(video, crop, keyColor);
      }

      if (progress >= 1) {
        stopRunAndScheduleNext();
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    const startRun = () => {
      if (disposed) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const displayH = Math.min(185, Math.max(115, vh * 0.165));
      const displayW = displayH * aspectRatioRef.current;

      // Start tucked behind the bottom-right Christmas tree and gallop across to the left corner
      startX = vw - Math.max(95, Math.min(150, displayW * 0.48));
      endX = -displayW - 30;
      runStartTs = performance.now();
      runActive = true;
      setIsRunning(true);

      if (containerRef.current) {
        containerRef.current.style.transform = `translate3d(${startX}px, 0, 0)`;
      }

      video.currentTime = 0;
      video.play().catch(() => {
        // Ignore deferred autoplay errors
      });

      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(step);
    };

    gapTimer = setTimeout(() => {
      if (!disposed) {
        startRun();
      }
    }, INITIAL_DELAY_MS);

    return () => {
      disposed = true;
      runActive = false;
      santaCartMotion.active = false;
      if (gapTimer) clearTimeout(gapTimer);
      window.cancelAnimationFrame(rafId);
      video.pause();
    };
  }, [mounted, snowfallEnabled]);

  if (!mounted || !snowfallEnabled) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`fixed bottom-[5px] left-0 pointer-events-none select-none z-[10001] transition-opacity duration-300 ${
        isRunning ? 'opacity-100' : 'opacity-0'
      }`}
      style={{ willChange: 'transform' }}
    >
      <video
        ref={videoRef}
        src="/assets/videos/santa-cart.mp4"
        loop
        muted
        playsInline
        preload="auto"
        style={{ position: 'fixed', width: 2, height: 2, opacity: 0.001, pointerEvents: 'none' }}
      />
      <canvas
        ref={canvasRef}
        style={{
          height: 'clamp(115px, 16.5vh, 185px)',
          width: 'auto',
          aspectRatio: `${aspectRatio}`,
          filter: 'drop-shadow(0 5px 12px rgba(15, 23, 42, 0.25))',
        }}
        className="block"
      />
    </div>
  );
}
