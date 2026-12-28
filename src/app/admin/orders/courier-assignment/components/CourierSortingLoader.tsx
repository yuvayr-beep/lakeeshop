'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, 
  CheckCircle2, 
  Sparkles, 
  Scan, 
  Zap, 
  Layers, 
  PackageCheck,
  TrendingUp,
  Boxes
} from 'lucide-react';

interface CourierRackItem {
  id: string;
  name: string;
  code: string;
  color: string;
  borderColor: string;
  bgColor: string;
  badgeBg: string;
  textColor: string;
  count: number;
}

interface CourierSortingLoaderProps {
  progressPercent: number;
  totalOrders?: number;
  batchCount?: number;
  statusMessage?: string;
}

const INITIAL_COURIERS: CourierRackItem[] = [
  {
    id: 'dlry',
    name: 'Delhivery',
    code: 'DLRY',
    color: '#0284c7', // sky-600
    borderColor: 'border-sky-400 dark:border-sky-600',
    bgColor: 'bg-sky-50 dark:bg-sky-950/40',
    badgeBg: 'bg-sky-500 text-white',
    textColor: 'text-sky-700 dark:text-sky-300',
    count: 0,
  },
  {
    id: 'bluedart',
    name: 'Blue Dart',
    code: 'BLUEDART',
    color: '#2563eb', // blue-600
    borderColor: 'border-blue-400 dark:border-blue-600',
    bgColor: 'bg-blue-50 dark:bg-blue-950/40',
    badgeBg: 'bg-blue-600 text-white',
    textColor: 'text-blue-700 dark:text-blue-300',
    count: 0,
  },
  {
    id: 'dtdc',
    name: 'DTDC Surface',
    code: 'DTDC',
    color: '#dc2626', // red-600
    borderColor: 'border-red-400 dark:border-red-600',
    bgColor: 'bg-red-50 dark:bg-red-950/40',
    badgeBg: 'bg-red-600 text-white',
    textColor: 'text-red-700 dark:text-red-300',
    count: 0,
  },
  {
    id: 'ekart',
    name: 'Ekart Logistics',
    code: 'EKART',
    color: '#d97706', // amber-600
    borderColor: 'border-amber-400 dark:border-amber-600',
    bgColor: 'bg-amber-50 dark:bg-amber-950/40',
    badgeBg: 'bg-amber-500 text-white',
    textColor: 'text-amber-700 dark:text-amber-300',
    count: 0,
  },
  {
    id: 'xpressbees',
    name: 'Xpressbees',
    code: 'XBEE',
    color: '#7c3aed', // violet-600
    borderColor: 'border-purple-400 dark:border-purple-600',
    bgColor: 'bg-purple-50 dark:bg-purple-950/40',
    badgeBg: 'bg-purple-600 text-white',
    textColor: 'text-purple-700 dark:text-purple-300',
    count: 0,
  },
  {
    id: 'amazon',
    name: 'Amazon ATS',
    code: 'AMZN',
    color: '#059669', // emerald-600
    borderColor: 'border-emerald-400 dark:border-emerald-600',
    bgColor: 'bg-emerald-50 dark:bg-emerald-950/40',
    badgeBg: 'bg-emerald-600 text-white',
    textColor: 'text-emerald-700 dark:text-emerald-300',
    count: 0,
  },
];

type SortPhase = 'pick' | 'inspect' | 'place';

export default function CourierSortingLoader({
  progressPercent = 15,
  totalOrders = 45,
  batchCount = 1,
  statusMessage,
}: CourierSortingLoaderProps) {
  const [couriers, setCouriers] = useState<CourierRackItem[]>(INITIAL_COURIERS);
  const [phase, setPhase] = useState<SortPhase>('pick');
  const [activeShelfIdx, setActiveShelfIdx] = useState<number>(0);
  const [sortedCount, setSortedCount] = useState<number>(0);
  const [latestSortedCourier, setLatestSortedCourier] = useState<string>('');
  const [scanPulse, setScanPulse] = useState<boolean>(false);
  const [shelfFlash, setShelfFlash] = useState<boolean>(false);
  const [randomPincode, setRandomPincode] = useState<string>('412308');

  // Animation cycle interval
  useEffect(() => {
    let timer1: NodeJS.Timeout;
    let timer2: NodeJS.Timeout;
    let timer3: NodeJS.Timeout;

    const runSortCycle = () => {
      // 1. PHASE: PICK (Reach right to bundle)
      setPhase('pick');
      setShelfFlash(false);
      setScanPulse(false);

      // Random target shelf for this cycle
      const targetIdx = Math.floor(Math.random() * INITIAL_COURIERS.length);
      setActiveShelfIdx(targetIdx);

      // 2. PHASE: INSPECT (Center, laser scanning)
      timer1 = setTimeout(() => {
        setPhase('inspect');
        setScanPulse(true);
        // Random pincode simulation
        const pins = ['412308', '560001', '110001', '400001', '600001', '700001', '500001'];
        setRandomPincode(pins[Math.floor(Math.random() * pins.length)]);

        // 3. PHASE: PLACE (Turn left to shelf)
        timer2 = setTimeout(() => {
          setPhase('place');
          setScanPulse(false);
          setShelfFlash(true);

          setCouriers((prev) =>
            prev.map((c, i) => (i === targetIdx ? { ...c, count: c.count + 1 } : c))
          );
          setSortedCount((prev) => prev + 1);
          setLatestSortedCourier(INITIAL_COURIERS[targetIdx].name);

          // Loop back after placement completes
          timer3 = setTimeout(() => {
            setShelfFlash(false);
          }, 350);
        }, 700);
      }, 500);
    };

    runSortCycle();
    const interval = setInterval(runSortCycle, 1750);

    return () => {
      clearInterval(interval);
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, []);

  const activeCourier = couriers[activeShelfIdx] || couriers[0];

  return (
    <div className="w-full space-y-4 select-none">
      
      {/* 1. Header Information & Progress Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
            </span>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>Automated Courier Sorting & Assignment</span>
              <span className="text-[10px] uppercase tracking-wider font-extrabold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                Live Engine
              </span>
            </h4>
          </div>
          <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
            {Math.max(progressPercent, 10)}%
          </span>
        </div>

        {/* Dynamic Progress Bar */}
        <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 p-0.5 border border-slate-200 dark:border-slate-700/80 overflow-hidden shadow-inner">
          <div
            className="bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500 h-full rounded-full transition-all duration-300 ease-out shadow-xs"
            style={{ width: `${Math.max(progressPercent, 10)}%` }}
          />
        </div>

        {/* Live Status text pill */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate font-medium flex items-center gap-1.5">
            <Scan className="w-3.5 h-3.5 text-amber-500 animate-spin" />
            <span>
              {statusMessage ||
                (phase === 'pick'
                  ? 'Picking next order invoice from batch bundle...'
                  : phase === 'inspect'
                  ? `Scanning pincode ${randomPincode} & evaluating ${activeCourier.name} rules...`
                  : `Sorting order paper into [${activeCourier.name}] shelf...`)}
            </span>
          </span>
          <span className="shrink-0 font-mono font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
            Sorted: <strong className="text-amber-600 dark:text-amber-400">{sortedCount}</strong> / {totalOrders}
          </span>
        </div>
      </div>

      {/* 2. Main Animated Stage: [Left Rack] - [Middle Person] - [Right Paper Bundles] */}
      <div className="relative w-full h-64 bg-gradient-to-b from-slate-100/80 via-slate-50 to-slate-100/90 dark:from-slate-900 dark:via-slate-900/90 dark:to-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 overflow-hidden flex flex-col justify-between shadow-inner">
        
        {/* Subtle Warehouse Background Grid & Shelving Silhouette */}
        <div 
          className="absolute inset-0 opacity-[0.03] dark:opacity-[0.07] pointer-events-none" 
          style={{
            backgroundImage: `radial-gradient(circle, currentColor 1px, transparent 1px)`,
            backgroundSize: '16px 16px'
          }} 
        />

        {/* Flying Paper Sheet between Right Stack -> Middle Person -> Left Shelf */}
        <div
          className={`absolute z-30 transition-all duration-500 ease-in-out pointer-events-none ${
            phase === 'pick'
              ? 'top-[130px] right-[48px] scale-90 rotate-[-8deg] opacity-90'
              : phase === 'inspect'
              ? 'top-[95px] left-1/2 -translate-x-1/2 scale-110 rotate-0 opacity-100 shadow-xl'
              : activeShelfIdx < 3
              ? `top-[${40 + activeShelfIdx * 34}px] left-[105px] scale-75 rotate-[12deg] opacity-90`
              : `top-[${40 + (activeShelfIdx - 3) * 34}px] left-[180px] scale-75 rotate-[12deg] opacity-90`
          }`}
          style={{
            // Smooth custom coordinates for the place transition
            transform:
              phase === 'place'
                ? `translate(${activeShelfIdx % 2 === 0 ? '-110px' : '-50px'}, ${
                    (activeShelfIdx % 3 - 1) * 38
                  }px) scale(0.85)`
                : undefined,
          }}
        >
          <div className="w-10 h-13 bg-white dark:bg-amber-50 rounded-xs shadow-md border border-slate-300 dark:border-amber-200 p-1 flex flex-col justify-between">
            <div className="space-y-0.5">
              <div className="w-full h-1 bg-amber-500 rounded-xs"></div>
              <div className="w-6 h-0.5 bg-slate-300"></div>
              <div className="w-7 h-0.5 bg-slate-300"></div>
            </div>
            {/* Mini Barcode */}
            <div className="w-full h-2 flex items-center justify-between border-t border-b border-slate-200 py-0.5">
              <div className="w-0.5 h-full bg-slate-800"></div>
              <div className="w-1 h-full bg-slate-800"></div>
              <div className="w-0.5 h-full bg-slate-800"></div>
              <div className="w-1.5 h-full bg-slate-800"></div>
              <div className="w-0.5 h-full bg-slate-800"></div>
            </div>
            <div className="w-5 h-0.5 bg-slate-400"></div>
          </div>
        </div>

        {/* Laser Scanning Beam Effect during Inspect Phase */}
        {scanPulse && (
          <div className="absolute top-[82px] left-1/2 -translate-x-1/2 z-40 flex flex-col items-center pointer-events-none animate-pulse">
            <div className="w-20 h-0.5 bg-gradient-to-r from-transparent via-red-500 to-transparent shadow-[0_0_8px_#ef4444]" />
            <div className="flex items-center gap-1 text-[9px] font-mono font-extrabold text-red-500 bg-white/90 dark:bg-slate-900/90 px-1.5 py-0.2 rounded-full border border-red-300 shadow-xs mt-0.5">
              <Zap className="w-2.5 h-2.5 text-amber-500 fill-amber-500" />
              <span>SCAN OK</span>
            </div>
          </div>
        )}

        {/* Live Shelf Deposited Toast Badge */}
        {shelfFlash && (
          <div className="absolute top-2 left-6 z-40 animate-bounce pointer-events-none">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-600 text-white shadow-lg text-[10px] font-bold">
              <Sparkles className="w-3 h-3 text-yellow-300 fill-yellow-300" />
              <span>Filing into {latestSortedCourier} (+1)</span>
            </div>
          </div>
        )}

        {/* Stage Content Row */}
        <div className="relative w-full flex-1 flex items-end justify-between px-2 pt-2 pb-1">
          
          {/* ========================================================= */}
          {/* LEFT SIDE: COURIER SORTING RACK (Multi-Tier Pigeonholes)  */}
          {/* ========================================================= */}
          <div className="relative flex flex-col items-center z-10">
            {/* Rack Header */}
            <div className="mb-1 flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-200/60 dark:bg-slate-800/80 px-2 py-0.5 rounded-t-md border-t border-x border-slate-300 dark:border-slate-700">
              <Boxes className="w-3 h-3 text-amber-500" />
              <span>Courier Sorting Rack</span>
            </div>

            {/* Wooden/Industrial Shelving Frame (2 cols x 3 rows = 6 Pigeonholes) */}
            <div className="w-48 bg-amber-900/20 dark:bg-slate-800/90 rounded-xl p-1.5 border-2 border-amber-900/40 dark:border-slate-700 shadow-md">
              <div className="grid grid-cols-2 gap-1.5">
                {couriers.map((c, idx) => {
                  const isTarget = idx === activeShelfIdx;
                  const isFlashed = isTarget && shelfFlash;

                  return (
                    <div
                      key={c.id}
                      className={`relative rounded-lg p-1.5 transition-all duration-200 border flex flex-col justify-between h-[42px] ${
                        isFlashed
                          ? 'border-emerald-500 bg-emerald-100/90 dark:bg-emerald-950/70 ring-2 ring-emerald-400 ring-offset-1 scale-105 z-20 shadow-md'
                          : isTarget && phase === 'inspect'
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 ring-1 ring-amber-400/50'
                          : `${c.borderColor} ${c.bgColor}`
                      }`}
                    >
                      {/* Shelf Label & Mini Logo/Tag */}
                      <div className="flex items-center justify-between gap-1 leading-none">
                        <span className="text-[9px] font-black tracking-tight truncate text-slate-800 dark:text-slate-200">
                          {c.code}
                        </span>
                        <span
                          className={`text-[8px] font-mono font-bold px-1 py-0.2 rounded-full ${
                            c.count > 0
                              ? 'bg-emerald-600 text-white font-extrabold'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {c.count}
                        </span>
                      </div>

                      {/* Inside Pigeonhole: Stack of paper lines */}
                      <div className="flex items-end gap-0.5 mt-1">
                        <div className="h-1.5 w-6 rounded-xs bg-white dark:bg-slate-300 border border-slate-300 shadow-2xs"></div>
                        {c.count > 1 && (
                          <div className="h-2 w-5 rounded-xs bg-white dark:bg-slate-200 border border-slate-300 shadow-2xs -ml-4"></div>
                        )}
                        {c.count > 3 && (
                          <div className="h-2.5 w-5 rounded-xs bg-white dark:bg-slate-100 border border-slate-300 shadow-2xs -ml-4"></div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rack Metal Legs */}
            <div className="w-44 flex justify-between px-2">
              <div className="w-2.5 h-3 bg-slate-400 dark:bg-slate-600 rounded-b-xs"></div>
              <div className="w-2.5 h-3 bg-slate-400 dark:bg-slate-600 rounded-b-xs"></div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* MIDDLE: THE WAREHOUSE DISPATCHER / SORTING PERSON         */}
          {/* ========================================================= */}
          <div className="relative flex flex-col items-center z-20 pb-1">
            
            {/* Sorting Person Container with Dynamic Leaning / Turn Motion */}
            <div
              className={`flex flex-col items-center transition-all duration-300 ease-out ${
                phase === 'pick'
                  ? 'rotate-[10deg] translate-x-3'
                  : phase === 'inspect'
                  ? 'rotate-0 translate-x-0 scale-105'
                  : '-rotate-[12deg] -translate-x-3'
              }`}
            >
              
              {/* Head with Dispatcher Cap */}
              <div className="relative flex flex-col items-center">
                {/* Cap Visor */}
                <div
                  className={`w-9 h-3.5 bg-amber-600 dark:bg-amber-500 rounded-t-full relative z-10 transition-transform ${
                    phase === 'pick' ? 'translate-x-1' : phase === 'place' ? '-translate-x-1' : ''
                  }`}
                >
                  <div className="absolute -bottom-1 -left-1 w-11 h-1.5 bg-amber-700 dark:bg-amber-600 rounded-full"></div>
                </div>

                {/* Face & Eyes */}
                <div className="w-7 h-7 bg-amber-200 dark:bg-amber-300 rounded-full border border-amber-400 shadow-xs flex flex-col items-center justify-center relative -mt-1">
                  {/* Dynamic Eye Position based on Action Phase */}
                  <div className="flex gap-1.5 mt-0.5">
                    {/* Left Eye */}
                    <div className="w-1.5 h-2 bg-white rounded-full relative overflow-hidden">
                      <div
                        className={`w-1 h-1 bg-slate-900 rounded-full absolute transition-all ${
                          phase === 'pick'
                            ? 'top-0.5 right-0'
                            : phase === 'place'
                            ? 'top-0.5 left-0'
                            : 'top-1 left-0.2'
                        }`}
                      />
                    </div>
                    {/* Right Eye */}
                    <div className="w-1.5 h-2 bg-white rounded-full relative overflow-hidden">
                      <div
                        className={`w-1 h-1 bg-slate-900 rounded-full absolute transition-all ${
                          phase === 'pick'
                            ? 'top-0.5 right-0'
                            : phase === 'place'
                            ? 'top-0.5 left-0'
                            : 'top-1 left-0.2'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Focused Smile / Cheeks */}
                  <div className="w-2.5 h-0.5 bg-amber-700/60 rounded-full mt-1"></div>
                </div>
              </div>

              {/* Torso / Uniform Vest */}
              <div className="w-10 h-10 bg-blue-600 dark:bg-blue-700 rounded-t-lg rounded-b-md shadow-sm relative -mt-0.5 flex flex-col items-center border border-blue-800">
                {/* Yellow Hi-Vis Dispatch Strips */}
                <div className="w-full flex justify-between px-1.5 mt-1">
                  <div className="w-1 h-5 bg-amber-400 rounded-xs"></div>
                  <div className="w-1 h-5 bg-amber-400 rounded-xs"></div>
                </div>
                {/* ID Badge */}
                <div className="absolute top-2 w-2.5 h-2 bg-white rounded-2xs border border-slate-300 shadow-2xs"></div>

                {/* Dynamic Arms */}
                {/* Left Arm (towards rack) */}
                <div
                  className={`absolute top-2 -left-2.5 w-3 h-7 bg-blue-700 rounded-full origin-top transition-all duration-300 ${
                    phase === 'place'
                      ? 'rotate-[-70deg] scale-x-125'
                      : phase === 'inspect'
                      ? 'rotate-[25deg]'
                      : 'rotate-[10deg]'
                  }`}
                />
                {/* Right Arm (towards paper stack) */}
                <div
                  className={`absolute top-2 -right-2.5 w-3 h-7 bg-blue-700 rounded-full origin-top transition-all duration-300 ${
                    phase === 'pick'
                      ? 'rotate-[75deg] scale-x-125'
                      : phase === 'inspect'
                      ? 'rotate-[-25deg]'
                      : 'rotate-[-10deg]'
                  }`}
                />
              </div>

              {/* Legs / Dispatch Trousers */}
              <div className="flex gap-1 -mt-0.5">
                <div className="w-3 h-6 bg-slate-800 dark:bg-slate-700 rounded-b-xs"></div>
                <div className="w-3 h-6 bg-slate-800 dark:bg-slate-700 rounded-b-xs"></div>
              </div>
              {/* Shoes */}
              <div className="flex gap-2 -mt-1">
                <div className="w-3.5 h-2 bg-slate-900 rounded-full"></div>
                <div className="w-3.5 h-2 bg-slate-900 rounded-full"></div>
              </div>
            </div>

            {/* Warehouse Floor Shadow */}
            <div className="w-14 h-2 bg-slate-400/30 dark:bg-slate-950/60 rounded-full blur-[1px] mt-0.5"></div>
          </div>

          {/* ========================================================= */}
          {/* RIGHT SIDE: PAPER BUNDLES & INVOICES DESK                 */}
          {/* ========================================================= */}
          <div className="relative flex flex-col items-center z-10">
            {/* Bundle Header */}
            <div className="mb-1 flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-200/60 dark:bg-slate-800/80 px-2 py-0.5 rounded-t-md border-t border-x border-slate-300 dark:border-slate-700">
              <FileText className="w-3 h-3 text-amber-600" />
              <span>Pending Orders</span>
            </div>

            {/* Dispatch Desk Table */}
            <div className="w-32 bg-amber-900/30 dark:bg-slate-800 rounded-xl p-2 border-2 border-amber-900/40 dark:border-slate-700 shadow-md flex flex-col items-center relative">
              
              {/* Tall Stack of Paper Bundles */}
              <div className="relative w-20 h-16 flex flex-col justify-end items-center">
                
                {/* Bottom Paper Layers */}
                <div className="w-18 h-3 bg-white dark:bg-slate-200 rounded-xs border border-slate-300 shadow-xs mb-0.5"></div>
                <div className="w-19 h-3 bg-white dark:bg-slate-200 rounded-xs border border-slate-300 shadow-xs mb-0.5"></div>
                <div className="w-18 h-3 bg-white dark:bg-slate-200 rounded-xs border border-slate-300 shadow-xs mb-0.5"></div>
                
                {/* Main Paper Bundle Block */}
                <div className="relative w-20 h-8 bg-amber-50 dark:bg-amber-100/90 rounded-xs border-2 border-amber-200 shadow-sm p-1 flex flex-col justify-between">
                  {/* Top Paper Header Line */}
                  <div className="flex items-center justify-between">
                    <span className="text-[7px] font-black text-amber-800 font-mono">MANIFEST</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  </div>
                  {/* Text Line Placeholders */}
                  <div className="space-y-0.5">
                    <div className="w-14 h-0.5 bg-slate-400 rounded-full"></div>
                    <div className="w-10 h-0.5 bg-slate-400 rounded-full"></div>
                  </div>
                  {/* Stack Binder Clip */}
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-5 h-2 bg-slate-700 rounded-xs border border-slate-500 shadow-2xs"></div>
                </div>

                {/* Lifting Paper Sheet when in 'pick' phase */}
                {phase === 'pick' && (
                  <div className="absolute -top-3 w-19 h-5 bg-white rounded-xs border border-amber-400 shadow-md animate-pulse"></div>
                )}
              </div>

              {/* Batch Tag on Desk */}
              <div className="mt-1.5 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700/80 text-[8px] font-mono font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-600">
                {batchCount} Batch ({totalOrders} Orders)
              </div>
            </div>

            {/* Desk Legs */}
            <div className="w-28 flex justify-between px-2">
              <div className="w-2.5 h-3 bg-slate-400 dark:bg-slate-600 rounded-b-xs"></div>
              <div className="w-2.5 h-3 bg-slate-400 dark:bg-slate-600 rounded-b-xs"></div>
            </div>
          </div>
        </div>

        {/* Industrial Ground Floor Strip */}
        <div className="w-full h-3 bg-slate-300 dark:bg-slate-800 border-t border-slate-400/40 dark:border-slate-700 rounded-b-xl flex items-center justify-around px-4">
          <div className="w-8 h-1 bg-amber-400/40 rounded-full"></div>
          <div className="w-8 h-1 bg-amber-400/40 rounded-full"></div>
          <div className="w-8 h-1 bg-amber-400/40 rounded-full"></div>
        </div>
      </div>

      {/* 3. Live Sorting Breakdown Tags */}
      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-blue-500" />
            <span>Courier Shelf Allocation Counter</span>
          </span>
          <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
            Active Target: <strong className="underline">{activeCourier.name}</strong>
          </span>
        </div>

        {/* Courier Chips with Active Count */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {couriers.map((c, i) => {
            const isCurrentlySelected = i === activeShelfIdx;
            return (
              <div
                key={c.id}
                className={`px-2 py-1.5 rounded-lg border text-center transition-all flex flex-col justify-between ${
                  isCurrentlySelected
                    ? 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/50 shadow-xs ring-1 ring-amber-400'
                    : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900'
                }`}
              >
                <span className="text-[10px] font-bold truncate text-slate-700 dark:text-slate-300">
                  {c.name}
                </span>
                <span
                  className={`text-xs font-mono font-black mt-0.5 ${
                    c.count > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {c.count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}
