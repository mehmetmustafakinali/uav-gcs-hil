import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

const LEVEL_COLOR = {
  INFO: 'text-fg-dim',
  OK: 'text-av-green',
  WARN: 'text-av-amber',
  ALARM: 'text-av-red',
  TX: 'text-av-cyan',
};

const LEVEL_LABEL = {
  INFO: 'BİLGİ',
  OK: 'TAMAM',
  WARN: 'DİKKAT',
  ALARM: 'UYARI',
  TX: 'TX',
};

export default function LogsAndSerialMonitor({
  events,
  onClearEvents,
  serialLogs,
  onClearSerialLogs,
  isMonitorOpen,
  onToggleMonitor,
  isConnected,
}) {
  const serialScrollRef = useRef(null);

  useEffect(() => {
    if (isMonitorOpen && serialScrollRef.current) {
      serialScrollRef.current.scrollTop = serialScrollRef.current.scrollHeight;
    }
  }, [serialLogs, isMonitorOpen]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Event log */}
      <div className="flex items-center justify-between border-b border-rule bg-ink-1 px-3 py-1.5">
        <h2 className="text-[13px] font-semibold text-fg">Uçuş Olay Günlüğü</h2>
        <button
          type="button"
          onClick={onClearEvents}
          className="text-[12px] text-fg-dim hover:text-fg"
        >
          Temizle
        </button>
      </div>

      <ol className="scroll-thin min-h-[72px] flex-1 overflow-y-auto bg-ink-0 py-1">
        {events.length === 0 ? (
          <li className="px-3 py-3 text-[13px] text-fg-faint">Kayıt yok. ARM ettiğinizde olaylar burada listelenir.</li>
        ) : (
          events.map((ev) => (
            <li
              key={ev.id}
              className="grid grid-cols-[64px_52px_1fr] gap-2 px-3 py-[3px] text-[13px] leading-snug"
            >
              <time className="num text-[12px] text-fg-faint">{ev.time}</time>
              <span className={`text-[12px] font-semibold ${LEVEL_COLOR[ev.level] || LEVEL_COLOR.INFO}`}>
                {LEVEL_LABEL[ev.level] || ev.level}
              </span>
              <span className="text-fg">{ev.message}</span>
            </li>
          ))
        )}
      </ol>

      {/* Raw serial monitor */}
      <div className="flex items-center border-t border-rule bg-ink-1">
        <button
          type="button"
          onClick={onToggleMonitor}
          aria-expanded={isMonitorOpen}
          className="flex flex-1 items-center gap-2 px-3 py-1.5 text-left"
        >
          {isMonitorOpen ? (
            <ChevronDown className="h-4 w-4 text-fg-dim" strokeWidth={1.75} />
          ) : (
            <ChevronRight className="h-4 w-4 text-fg-dim" strokeWidth={1.75} />
          )}
          <span className="text-[13px] font-semibold text-fg">Ham Serial Monitör (TX/RX)</span>
          <span className="num ml-auto text-[12px] text-fg-faint">
            {isConnected ? `${serialLogs.length} satır` : 'bağlı değil'}
          </span>
        </button>
        {isMonitorOpen && serialLogs.length > 0 && (
          <button
            type="button"
            onClick={onClearSerialLogs}
            className="border-l border-rule px-3 py-1.5 text-[12px] text-fg-dim hover:text-fg"
          >
            Sil
          </button>
        )}
      </div>

      {isMonitorOpen && (
        <pre
          ref={serialScrollRef}
          className="scroll-thin m-0 h-[132px] overflow-y-auto border-t border-rule bg-[#070806] px-3 py-2 font-mono text-[12px] leading-[1.55]"
        >
          {serialLogs.length === 0 ? (
            <span className="text-fg-faint">
              Arduino bağlandığında GCS,… paketleri ve gönderilen komutlar burada görünür.
            </span>
          ) : (
            serialLogs.map((entry) => (
              <div key={entry.id}>
                <span className="text-fg-faint">{entry.time} </span>
                <span className={entry.dir === 'TX' ? 'text-av-amber' : 'text-av-cyan'}>
                  {entry.dir === 'TX' ? 'TX ' : 'RX '}
                </span>
                <span className={entry.dir === 'TX' ? 'text-av-amber' : 'text-fg'}>{entry.text}</span>
              </div>
            ))
          )}
        </pre>
      )}
    </div>
  );
}
