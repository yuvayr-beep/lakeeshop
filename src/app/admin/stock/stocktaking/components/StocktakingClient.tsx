'use client';
import React, { useState } from 'react';
import {
  Layers, ChevronRight, Home, Calendar, Barcode, ShieldCheck,
  PackagePlus, CheckCircle2
} from 'lucide-react';
import { StocktakingEvent, StocktakingSession } from '../types';
import EventList from './EventList';
import SessionList from './SessionList';
import CountWorkspace from './CountWorkspace';

export default function StocktakingClient() {
  const [activeView, setActiveView] = useState<'events' | 'sessions' | 'workspace'>('events');
  const [selectedEvent, setSelectedEvent] = useState<StocktakingEvent | null>(null);
  const [selectedSession, setSelectedSession] = useState<StocktakingSession | null>(null);

  // Handle Event selection
  const handleSelectEvent = (event: StocktakingEvent) => {
    setSelectedEvent(event);
    setSelectedSession(null);
    setActiveView('sessions');
  };

  // Handle Session selection
  const handleSelectSession = (session: StocktakingSession) => {
    setSelectedSession(session);
    setActiveView('workspace');
  };

  return (
    <div className="space-y-6 w-full">
      {/* Breadcrumb Navigation Bar */}
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 overflow-x-auto py-1 scrollbar-none">
        <button
          onClick={() => {
            setActiveView('events');
            setSelectedSession(null);
          }}
          className={`flex items-center gap-1.5 hover:text-[var(--primary)] transition-colors ${
            activeView === 'events' ? 'text-[var(--primary)] font-bold' : ''
          }`}
        >
          <Calendar size={13} />
          <span>Stocktaking Campaigns</span>
        </button>

        {selectedEvent && (
          <>
            <ChevronRight size={13} className="text-slate-400 shrink-0" />
            <button
              onClick={() => {
                setActiveView('sessions');
                setSelectedSession(null);
              }}
              className={`hover:text-[var(--primary)] transition-colors truncate max-w-[180px] ${
                activeView === 'sessions' ? 'text-[var(--primary)] font-bold' : ''
              }`}
              title={selectedEvent.eventName}
            >
              {selectedEvent.eventName}
            </button>
          </>
        )}

        {selectedSession && activeView === 'workspace' && (
          <>
            <ChevronRight size={13} className="text-slate-400 shrink-0" />
            <span className="text-[var(--primary)] font-bold truncate max-w-[200px]">
              Session #{selectedSession.id} ({selectedSession.remarks || 'Counting'})
            </span>
          </>
        )}
      </div>

      {/* Main View Router */}
      {activeView === 'events' && (
        <EventList onSelectEvent={handleSelectEvent} />
      )}

      {activeView === 'sessions' && selectedEvent && (
        <SessionList
          event={selectedEvent}
          onBack={() => setActiveView('events')}
          onSelectSession={handleSelectSession}
          onEventUpdated={() => {
            // refresh event if needed
          }}
        />
      )}

      {activeView === 'workspace' && selectedSession && (
        <CountWorkspace
          session={selectedSession}
          event={selectedEvent}
          onBack={() => setActiveView('sessions')}
          onSessionUpdated={(updated) => setSelectedSession(updated)}
        />
      )}
    </div>
  );
}
