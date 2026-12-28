'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { setSnowfallEnabled } from '@/redux/slices/themeSlice';
import { santaCartMotion } from '@/lib/chromaKeyWebgl';

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  opacity: number;
}

interface SprayParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
  volume: number;
}

interface SurfaceProfile {
  id: string;
  kind: 'card' | 'viewport-bottom';
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  edgeInset: number;
  borderRadius: number;
  bins: Float32Array;
  lastSeenFrame: number;
}

const BIN_WIDTH = 4; // px per heightmap bin for smooth organic snow curves
const MAX_FLAKES_DESKTOP = 90;
const MAX_FLAKES_MOBILE = 48;
const MAX_SPRAY_PARTICLES = 150;
const MAX_BIN_SLOPE = 2.6; // angle-of-repose limit per 4px bin

function createFlakeSprite(variant: 'dark' | 'light'): HTMLCanvasElement {
  const size = 24;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext('2d');
  if (!sctx) return sprite;

  const center = size / 2;
  const grad = sctx.createRadialGradient(center, center, 0.5, center, center, center);

  if (variant === 'dark') {
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.94)');
    grad.addColorStop(0.76, 'rgba(224, 242, 254, 0.35)');
    grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
  } else {
    // Crisp white pinpoint core with tight subtle cool-slate edge for light backgrounds
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.52, 'rgba(248, 250, 252, 0.95)');
    grad.addColorStop(0.74, 'rgba(148, 163, 184, 0.42)');
    grad.addColorStop(0.9, 'rgba(100, 116, 139, 0.14)');
    grad.addColorStop(1, 'rgba(100, 116, 139, 0)');
  }

  sctx.fillStyle = grad;
  sctx.beginPath();
  sctx.arc(center, center, center, 0, Math.PI * 2);
  sctx.fill();

  return sprite;
}

function createFlake(width: number, height: number, randomY: boolean): Snowflake {
  const radius = 0.65 + Math.random() * 0.85; // crisp tiny pinpoint specks (~1.3px - 3px)
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -10 - Math.random() * 30,
    radius,
    speedY: 0.4 + radius * 0.35 + Math.random() * 0.22,
    speedX: (Math.random() - 0.5) * 0.18,
    swayAmp: 0.2 + Math.random() * 0.36,
    swayFreq: 0.008 + Math.random() * 0.012,
    phase: Math.random() * Math.PI * 2,
    opacity: 0.55 + Math.random() * 0.4,
  };
}

function getBinCount(width: number): number {
  return Math.max(8, Math.ceil(width / BIN_WIDTH) + 1);
}

function resampleBins(prev: Float32Array, nextLen: number): Float32Array {
  if (prev.length === nextLen) return prev;
  const next = new Float32Array(nextLen);
  const scale = (prev.length - 1) / Math.max(1, nextLen - 1);
  for (let i = 0; i < nextLen; i++) {
    const src = i * scale;
    const lo = Math.floor(src);
    const hi = Math.min(prev.length - 1, lo + 1);
    const t = src - lo;
    next[i] = prev[lo] * (1 - t) + prev[hi] * t;
  }
  return next;
}

function getEdgeFactor(localX: number, width: number, edgeInset: number): number {
  if (edgeInset <= 0) return 1;
  const dist = Math.min(localX, width - localX);
  const startOffset = 4;
  const t = Math.min(1, Math.max(0, (dist - startOffset) / edgeInset));
  return t * t * (3 - 2 * t); // smoothstep taper into rounded corner
}

function getSurfaceBaseY(profile: SurfaceProfile, localX: number): number {
  if (profile.kind === 'viewport-bottom') {
    return profile.top;
  }
  const r = profile.borderRadius;
  const baseTop = profile.top + 1.5;
  if (r <= 0) return baseTop;
  const d = Math.min(localX, profile.width - localX);
  if (d >= r) return baseTop;
  const dx = r - d;
  const dy = r - Math.sqrt(Math.max(0, r * r - dx * dx));
  return baseTop + dy;
}

function addSnowDeposit(
  profile: SurfaceProfile,
  localX: number,
  amount: number,
  spreadBins: number,
  capMultiplier = 1
) {
  const centerBin = Math.floor(localX / BIN_WIDTH);
  const len = profile.bins.length;
  for (let offset = -spreadBins; offset <= spreadBins; offset++) {
    const idx = centerBin + offset;
    if (idx < 0 || idx >= len) continue;
    const dist = Math.abs(offset) / (spreadBins + 1);
    const weight = Math.cos(dist * Math.PI * 0.5);
    const binX = Math.min(profile.width, idx * BIN_WIDTH);
    const edgeFactor = getEdgeFactor(binX, profile.width, profile.edgeInset);
    const cap = profile.maxHeight * capMultiplier * edgeFactor;
    if (cap <= 0.1) continue;
    profile.bins[idx] = Math.min(cap, profile.bins[idx] + amount * weight);
  }
}

function slumpBins(profile: SurfaceProfile) {
  const bins = profile.bins;
  const len = bins.length;
  // Angle-of-repose slumping: steep pushed snowbanks settle naturally, cleared gaps stay clean
  for (let i = 0; i < len - 1; i++) {
    const diff = bins[i] - bins[i + 1];
    if (diff > MAX_BIN_SLOPE) {
      const transfer = (diff - MAX_BIN_SLOPE) * 0.35;
      bins[i] -= transfer;
      bins[i + 1] += transfer;
    } else if (-diff > MAX_BIN_SLOPE) {
      const transfer = (-diff - MAX_BIN_SLOPE) * 0.35;
      bins[i + 1] -= transfer;
      bins[i] += transfer;
    }
  }
  for (let i = 0; i < len; i++) {
    const binX = Math.min(profile.width, i * BIN_WIDTH);
    const edgeFactor = getEdgeFactor(binX, profile.width, profile.edgeInset);
    if (edgeFactor === 0) {
      bins[i] = 0;
    }
  }
}

function brushSurfaceSnow(
  profile: SurfaceProfile,
  px: number,
  py: number,
  dx: number,
  dy: number,
  sprayPool: SprayParticle[]
) {
  const localX = px - profile.left;
  if (localX < -16 || localX > profile.width + 16) return;

  const clampedX = Math.min(profile.width, Math.max(0, localX));
  const surfaceY = getSurfaceBaseY(profile, clampedX);
  const centerBin = Math.floor(clampedX / BIN_WIDTH);
  const bins = profile.bins;
  const len = bins.length;

  let localMax = 0;
  for (let o = -3; o <= 3; o++) {
    const idx = centerBin + o;
    if (idx >= 0 && idx < len && bins[idx] > localMax) {
      localMax = bins[idx];
    }
  }
  if (localMax < 0.25) return;

  // Check if cursor passes through the deposited snow band
  if (py < surfaceY - localMax - 12 || py > surfaceY + 8) return;

  const brushBins = 4; // ~16px half-width
  let totalRemoved = 0;

  for (let offset = -brushBins; offset <= brushBins; offset++) {
    const idx = centerBin + offset;
    if (idx < 0 || idx >= len) continue;
    const dist = Math.abs(offset) / (brushBins + 1);
    const strength = Math.cos(dist * Math.PI * 0.5);
    const current = bins[idx];
    if (current <= 0.05) continue;
    const clearAmount = current * Math.min(0.92, 0.55 + strength * 0.4);
    bins[idx] = Math.max(0, current - clearAmount);
    totalRemoved += clearAmount;
  }

  if (totalRemoved <= 0.2) return;

  // Push ~72% of displaced snow into adjacent mounds in the sweep direction
  const plowVolume = totalRemoved * 0.72;
  const dir = dx > 0.35 ? 1 : dx < -0.35 ? -1 : 0;
  const plowCapMultiplier = 1.45;

  if (dir !== 0) {
    const pushTargetX = clampedX + dir * (brushBins + 2) * BIN_WIDTH;
    addSnowDeposit(profile, pushTargetX, plowVolume * 0.22, 3, plowCapMultiplier);
  } else {
    addSnowDeposit(
      profile,
      clampedX - (brushBins + 2) * BIN_WIDTH,
      plowVolume * 0.11,
      2,
      plowCapMultiplier
    );
    addSnowDeposit(
      profile,
      clampedX + (brushBins + 2) * BIN_WIDTH,
      plowVolume * 0.11,
      2,
      plowCapMultiplier
    );
  }

  // Kick up ~28% as airborne snow spray particles that fall & re-deposit elsewhere
  const speed = Math.hypot(dx, dy);
  const spawnCount = Math.min(5, Math.max(1, Math.floor(totalRemoved * 0.08 + speed * 0.12)));
  for (let s = 0; s < spawnCount && sprayPool.length < MAX_SPRAY_PARTICLES; s++) {
    const jitterX = (Math.random() - 0.5) * 18;
    const spawnLocalX = Math.min(profile.width, Math.max(0, clampedX + jitterX));
    const spawnBaseY = getSurfaceBaseY(profile, spawnLocalX);
    const pushVx = Math.max(-5, Math.min(5, dx * 0.24));
    sprayPool.push({
      x: profile.left + spawnLocalX,
      y: spawnBaseY - Math.min(localMax, 4 + Math.random() * 6),
      vx: pushVx + (Math.random() - 0.5) * 1.8,
      vy: -1.1 - Math.random() * 2.1 - Math.min(1.8, speed * 0.06),
      radius: 0.6 + Math.random() * 0.8,
      opacity: 0.7 + Math.random() * 0.28,
      volume: Math.max(0.4, (totalRemoved * 0.28) / spawnCount),
    });
  }
}

function traceDriftCrest(
  ctx: CanvasRenderingContext2D,
  profile: SurfaceProfile,
  skipEmptySegments = false
) {
  const { bins, left, width, borderRadius } = profile;
  const len = bins.length;
  const pad = borderRadius > 0 ? 4 : 0;
  let started = false;
  let prevX = 0;
  let prevY = 0;

  for (let i = 0; i < len; i++) {
    const localX = Math.min(width, i * BIN_WIDTH);
    if (localX < pad || localX > width - pad) continue;

    if (skipEmptySegments) {
      const hasSnow =
        bins[i] > 0.2 || (i > 0 && bins[i - 1] > 0.2) || (i < len - 1 && bins[i + 1] > 0.2);
      if (!hasSnow) {
        started = false;
        continue;
      }
    }

    const x = left + localX;
    const y = getSurfaceBaseY(profile, localX) - bins[i];

    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else {
      const midX = (prevX + x) * 0.5;
      const midY = (prevY + y) * 0.5;
      ctx.quadraticCurveTo(prevX, prevY, midX, midY);
    }
    prevX = x;
    prevY = y;
  }

  if (started && pad > 0 && !skipEmptySegments) {
    const endLocalX = width - pad;
    ctx.lineTo(left + endLocalX, getSurfaceBaseY(profile, endLocalX));
  }
}

function traceDriftBottom(ctx: CanvasRenderingContext2D, profile: SurfaceProfile) {
  const { left, width, borderRadius } = profile;
  if (borderRadius <= 0) {
    ctx.lineTo(left + width, profile.top);
    ctx.lineTo(left, profile.top);
    return;
  }

  const pad = 4;
  const rightCornerStart = Math.max(pad, width - borderRadius);
  for (let localX = width - pad; localX >= rightCornerStart; localX -= 2) {
    ctx.lineTo(left + localX, getSurfaceBaseY(profile, localX));
  }

  const leftCornerEnd = Math.min(width - pad, borderRadius);
  ctx.lineTo(left + leftCornerEnd, getSurfaceBaseY(profile, leftCornerEnd));

  for (let localX = leftCornerEnd; localX >= pad; localX -= 2) {
    ctx.lineTo(left + localX, getSurfaceBaseY(profile, localX));
  }
  ctx.lineTo(left + pad, getSurfaceBaseY(profile, pad));
}

function drawSnowDrift(
  ctx: CanvasRenderingContext2D,
  profile: SurfaceProfile,
  isDark: boolean,
  isAuthContext: boolean
) {
  const { bins, top, kind } = profile;
  const len = bins.length;
  let maxVal = 0;
  for (let i = 0; i < len; i++) {
    if (bins[i] > maxVal) maxVal = bins[i];
  }
  if (maxVal < 0.35) return;

  ctx.save();
  const baseY = kind === 'viewport-bottom' ? top : top + 1.5;

  ctx.beginPath();
  traceDriftCrest(ctx, profile);
  traceDriftBottom(ctx, profile);
  ctx.closePath();

  const useDarkPalette = isDark && !isAuthContext;
  const grad = ctx.createLinearGradient(0, baseY - maxVal - 2, 0, baseY + 6);
  if (useDarkPalette) {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
    grad.addColorStop(0.6, 'rgba(226, 240, 255, 0.86)');
    grad.addColorStop(1, 'rgba(191, 219, 254, 0.65)');
    ctx.shadowColor = 'rgba(186, 230, 253, 0.28)';
    ctx.shadowBlur = 5;
  } else {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(0.55, 'rgba(235, 245, 255, 0.95)');
    grad.addColorStop(1, 'rgba(203, 224, 248, 0.9)');
    ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 1;
  }

  ctx.fillStyle = grad;
  ctx.fill();

  // Stroke only the top snow crest where snow exists (keeps cleared gaps spotless)
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.beginPath();
  traceDriftCrest(ctx, profile, true);
  ctx.lineWidth = 1;
  ctx.strokeStyle = useDarkPalette ? 'rgba(224, 242, 254, 0.45)' : 'rgba(148, 163, 184, 0.5)';
  ctx.stroke();

  ctx.restore();
}

export default function SnowfallOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dispatch = useAppDispatch();
  const themeMode = useAppSelector((s) => s.theme.mode);
  const snowfallEnabled = useAppSelector((s) => s.theme.snowfallEnabled);
  const [mounted, setMounted] = useState(false);
  const isDarkRef = useRef<boolean>(themeMode === 'dark');

  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem('snowfallEnabled');
    if (saved === 'false') {
      dispatch(setSnowfallEnabled(false));
    }
  }, [dispatch]);

  useEffect(() => {
    const syncDark = () => {
      const domDark =
        typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
      isDarkRef.current = themeMode === 'dark' || domDark;
    };
    syncDark();

    const observer = new MutationObserver(syncDark);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, [themeMode]);

  useEffect(() => {
    if (!mounted || !snowfallEnabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const darkSprite = createFlakeSprite('dark');
    const lightSprite = createFlakeSprite('light');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const targetCount = width < 768 ? MAX_FLAKES_MOBILE : MAX_FLAKES_DESKTOP;
    const flakes: Snowflake[] = Array.from({ length: targetCount }, () =>
      createFlake(width, height, true)
    );

    const surfaces = new Map<string, SurfaceProfile>();
    let frame = 0;
    let rafId = 0;
    let isAuthScreen = false;

    const syncSurfaces = () => {
      const elements = document.querySelectorAll<HTMLElement>('[data-snow-surface]');
      let hasCard = false;

      elements.forEach((el, index) => {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 4 || rect.height <= 4) return;
        if (rect.bottom < 0 || rect.top > height || rect.right < 0 || rect.left > width) return;

        const kindAttr = el.dataset.snowSurface || 'card';
        if (kindAttr !== 'card') return;
        hasCard = true;

        const id = el.dataset.snowId || `card-${index}`;
        const maxHeight = 26;
        const edgeInset = 18;
        const borderRadius = parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 16;
        const binCount = getBinCount(rect.width);

        const existing = surfaces.get(id);
        if (existing) {
          existing.left = rect.left;
          existing.top = rect.top;
          existing.width = rect.width;
          existing.maxHeight = maxHeight;
          existing.edgeInset = edgeInset;
          existing.borderRadius = borderRadius;
          existing.lastSeenFrame = frame;
          if (existing.bins.length !== binCount) {
            existing.bins = resampleBins(existing.bins, binCount);
          }
        } else {
          const bins = new Float32Array(binCount);
          for (let i = 0; i < binCount; i++) {
            const binX = Math.min(rect.width, i * BIN_WIDTH);
            const edgeFactor = getEdgeFactor(binX, rect.width, edgeInset);
            const wave = 1 + Math.sin(i * 0.22) * 0.34 + Math.cos(i * 0.09) * 0.2;
            bins[i] = wave * edgeFactor * 11;
          }
          surfaces.set(id, {
            id,
            kind: 'card',
            left: rect.left,
            top: rect.top,
            width: rect.width,
            maxHeight,
            edgeInset,
            borderRadius,
            bins,
            lastSeenFrame: frame,
          });
        }
      });

      isAuthScreen = hasCard;

      const bottomId = 'viewport-bottom';
      const bottomBins = getBinCount(width);
      const existingBottom = surfaces.get(bottomId);
      if (existingBottom) {
        existingBottom.left = 0;
        existingBottom.top = height;
        existingBottom.width = width;
        existingBottom.lastSeenFrame = frame;
        if (existingBottom.bins.length !== bottomBins) {
          existingBottom.bins = resampleBins(existingBottom.bins, bottomBins);
        }
      } else {
        const bins = new Float32Array(bottomBins);
        const moundCenter = Math.max(0, width - 115);
        const moundRadius = 185;
        for (let i = 0; i < bottomBins; i++) {
          const x = i * BIN_WIDTH;
          const dist = Math.abs(x - moundCenter);
          const moundBoost =
            dist < moundRadius
              ? Math.pow(Math.cos((dist / moundRadius) * Math.PI * 0.5), 1.35) * 12
              : 0;
          bins[i] = 7.5 + Math.sin(i * 0.14) * 2.2 + Math.cos(i * 0.06) * 1.4 + moundBoost;
        }
        surfaces.set(bottomId, {
          id: bottomId,
          kind: 'viewport-bottom',
          left: 0,
          top: height,
          width,
          maxHeight: 22,
          edgeInset: 0,
          borderRadius: 0,
          bins,
          lastSeenFrame: frame,
        });
      }

      for (const [key, surf] of surfaces.entries()) {
        if (frame - surf.lastSeenFrame > 3) {
          surfaces.delete(key);
        }
      }
    };

    syncSurfaces();

    const sprayPool: SprayParticle[] = [];
    let lastPointer: { x: number; y: number } | null = null;

    const handlePointerMove = (e: PointerEvent) => {
      const curX = e.clientX;
      const curY = e.clientY;
      if (!lastPointer) {
        lastPointer = { x: curX, y: curY };
        surfaces.forEach((profile) => brushSurfaceSnow(profile, curX, curY, 0, 0, sprayPool));
        return;
      }

      const totalDx = curX - lastPointer.x;
      const totalDy = curY - lastPointer.y;
      const dist = Math.hypot(totalDx, totalDy);
      if (dist < 1.5) return;

      const steps = Math.min(16, Math.max(1, Math.ceil(dist / 6)));
      const stepDx = totalDx / steps;
      const stepDy = totalDy / steps;

      for (let s = 1; s <= steps; s++) {
        const px = lastPointer.x + stepDx * s;
        const py = lastPointer.y + stepDy * s;
        surfaces.forEach((profile) =>
          brushSurfaceSnow(profile, px, py, totalDx, totalDy, sprayPool)
        );
      }

      lastPointer = { x: curX, y: curY };
    };

    const handlePointerReset = () => {
      lastPointer = null;
    };

    const animate = () => {
      frame++;
      if (frame % 2 === 0) {
        syncSurfaces();
      }

      ctx.clearRect(0, 0, width, height);
      const isDark = isDarkRef.current;

      surfaces.forEach((profile) => {
        if (frame % 2 === 0) {
          slumpBins(profile);
        }
        drawSnowDrift(ctx, profile, isDark, isAuthScreen);
      });

      const orderedCards: SurfaceProfile[] = [];
      let bottomSurface: SurfaceProfile | undefined;

      surfaces.forEach((s) => {
        if (s.kind === 'card') orderedCards.push(s);
        else bottomSurface = s;
      });

      const sprite = isDark && !isAuthScreen ? darkSprite : lightSprite;

      // Update & draw falling snowflakes
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const prevY = f.y;
        f.y += f.speedY;
        f.x += f.speedX + Math.sin(frame * f.swayFreq + f.phase) * f.swayAmp;

        if (f.x < -10) f.x = width + 10;
        if (f.x > width + 10) f.x = -10;

        let deposited = false;

        // 1. Deposit on AuthCard top edges
        for (let c = 0; c < orderedCards.length; c++) {
          const card = orderedCards[c];
          const localX = f.x - card.left;
          if (localX >= 4 && localX <= card.width - 4) {
            const surfaceY = getSurfaceBaseY(card, localX);
            if (prevY <= surfaceY + 3 && f.y >= surfaceY - 1) {
              addSnowDeposit(card, localX, 1.35 + f.radius * 0.55, 4);
              deposited = true;
              break;
            }
          }
        }

        // 2. Deposit along the bottom edge of the viewport
        if (!deposited && f.y >= height - 1) {
          if (bottomSurface) {
            addSnowDeposit(bottomSurface, f.x, 1.1 + f.radius * 0.42, 5);
          }
          deposited = true;
        }

        if (deposited) {
          flakes[i] = createFlake(width, height, false);
          continue;
        }

        const drawRadius = f.radius * 1.45;
        ctx.globalAlpha = f.opacity;
        ctx.drawImage(sprite, f.x - drawRadius, f.y - drawRadius, drawRadius * 2, drawRadius * 2);
      }

      // Kick up floor snow along the reindeer hooves & sleigh runners while Santa's cart runs
      if (santaCartMotion.active && bottomSurface && santaCartMotion.width > 0) {
        const contactZones = [0.16, 0.36, 0.66, 0.84];
        const bins = bottomSurface.bins;
        for (let z = 0; z < contactZones.length; z++) {
          if (sprayPool.length >= MAX_SPRAY_PARTICLES) break;
          const contactX =
            santaCartMotion.x +
            santaCartMotion.width * contactZones[z] +
            (Math.random() - 0.5) * 14;
          if (contactX < 4 || contactX > width - 4) continue;

          const binIdx = Math.min(bins.length - 1, Math.max(0, Math.floor(contactX / BIN_WIDTH)));
          const snowH = bins[binIdx];
          if (snowH < 1.2) continue;

          if (Math.random() < 0.72) {
            const scooped = Math.min(snowH * 0.14, 0.38);
            bins[binIdx] = Math.max(0, snowH - scooped);
            sprayPool.push({
              x: contactX,
              y: height - Math.min(snowH, 4 + Math.random() * 6),
              vx: 1.3 + Math.random() * 3.1, // flies backward from left-moving cart
              vy: -1.5 - Math.random() * 2.8,
              radius: 0.65 + Math.random() * 0.85,
              opacity: 0.72 + Math.random() * 0.25,
              volume: Math.max(0.28, scooped),
            });
          }
        }
      }

      // Update & draw cursor-kicked spray particles that re-deposit where they land
      for (let i = sprayPool.length - 1; i >= 0; i--) {
        const p = sprayPool[i];
        const prevY = p.y;
        p.vy += 0.14;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < -20 || p.x > width + 20 || p.y > height + 20) {
          sprayPool.splice(i, 1);
          continue;
        }

        let landed = false;
        if (p.vy > 0) {
          for (let c = 0; c < orderedCards.length; c++) {
            const card = orderedCards[c];
            const localX = p.x - card.left;
            if (localX >= 4 && localX <= card.width - 4) {
              const surfaceY = getSurfaceBaseY(card, localX);
              if (prevY <= surfaceY + 4 && p.y >= surfaceY - 1) {
                addSnowDeposit(card, localX, p.volume, 3, 1.45);
                landed = true;
                break;
              }
            }
          }

          if (!landed && p.y >= height - 1) {
            if (bottomSurface) {
              addSnowDeposit(bottomSurface, p.x, p.volume, 3, 1.45);
            }
            landed = true;
          }
        }

        if (landed) {
          sprayPool.splice(i, 1);
          continue;
        }

        const drawRadius = p.radius * 1.45;
        ctx.globalAlpha = p.opacity;
        ctx.drawImage(sprite, p.x - drawRadius, p.y - drawRadius, drawRadius * 2, drawRadius * 2);
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(animate);
    };

    const handleResize = () => {
      resize();
      const desired = width < 768 ? MAX_FLAKES_MOBILE : MAX_FLAKES_DESKTOP;
      while (flakes.length < desired) {
        flakes.push(createFlake(width, height, true));
      }
      if (flakes.length > desired) {
        flakes.length = desired;
      }
      syncSurfaces();
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointercancel', handlePointerReset, { passive: true });
    window.addEventListener('blur', handlePointerReset);
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointercancel', handlePointerReset);
      window.removeEventListener('blur', handlePointerReset);
    };
  }, [mounted, snowfallEnabled]);

  if (!mounted || !snowfallEnabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[10000]"
    />
  );
}
