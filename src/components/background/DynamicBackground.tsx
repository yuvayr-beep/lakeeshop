'use client';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Snowflake } from 'lucide-react';
import { useTimeOfDay } from '@/hooks/useTimeOfDay';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { toggleSnowfall } from '@/redux/slices/themeSlice';
import WeatherWidget from './WeatherWidget';

interface DynamicBackgroundProps {
  children: React.ReactNode;
}

const themes = {
  morning: {
    video: 'https://lakeeshop.com/videos/Earlymorning.mp4',
    overlay: 'rgba(255,237,213,0.15)',
  },
  afternoon: {
    video: 'https://lakeeshop.com/videos/afternoon.mp4',
    overlay: 'rgba(224,242,254,0.2)',
  },
  evening: {
    video: 'https://lakeeshop.com/videos/evening.mp4',
    overlay: 'rgba(15,12,41,0.3)',
  },
  night: {
    video: 'https://lakeeshop.com/videos/night.mp4',
    overlay: 'rgba(0,0,0,0.5)',
  },
};

export default function DynamicBackground({ children }: DynamicBackgroundProps) {
  const timeOfDay = useTimeOfDay();
  const theme = themes[timeOfDay];
  const dispatch = useAppDispatch();
  const snowfallEnabled = useAppSelector((s) => s.theme.snowfallEnabled);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isSnowOn = mounted ? snowfallEnabled : true;

  return (
    <div className="min-h-screen w-full relative overflow-hidden">
      {/* Animated base background video */}
      <AnimatePresence mode="wait">
        <motion.video
          key={timeOfDay}
          className="absolute inset-0 w-full h-full object-cover"
          src={theme.video}
          autoPlay
          loop
          muted
          playsInline
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.5, ease: 'easeInOut' }}
        />
      </AnimatePresence>

      {/* Blur overlay behind auth card area */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: theme.overlay }} />

      {/* Floating weather widget in top left */}
      <div className="absolute top-6 left-6 z-20">
        <WeatherWidget />
      </div>

      {/* Snowfall toggle in top right for login & lock screens */}
      {mounted && (
        <div className="absolute top-6 right-6 z-20">
          <button
            type="button"
            role="switch"
            aria-checked={isSnowOn}
            aria-label={isSnowOn ? 'Disable snowfall effect' : 'Enable snowfall effect'}
            onClick={() => dispatch(toggleSnowfall())}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/35 hover:bg-slate-900/55 backdrop-blur-md border border-white/25 text-white text-xs font-medium shadow-lg transition-all cursor-pointer select-none"
          >
            <Snowflake size={14} className={isSnowOn ? 'text-sky-200' : 'text-white/50'} />
            <span className="tracking-wide">Snow</span>
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                isSnowOn ? 'bg-sky-400/90' : 'bg-white/25'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                  isSnowOn ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>
      )}

      {/* Main content */}
      <div className="relative z-10 min-h-screen">{children}</div>
    </div>
  );
}
