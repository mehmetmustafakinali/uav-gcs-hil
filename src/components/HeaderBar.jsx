import React from 'react';
import { Usb, Unplug, Volume2, VolumeX } from 'lucide-react';

function formatFlightTime(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export default function HeaderBar({
  isConnected,
  isConnecting,
  webSerialSupported,
  rxRateHz,
  flightTimeSec,
  soundEnabled,
  onToggleSound,
  onConnectClick,
  onDisconnectClick,
}) {
  return (
    <header className="flex h-12 shrink-0 items-stretch border-b border-rule bg-ink-1">
      <div className="flex items-center gap-3 border-r border-rule px-4">
        <h1 className="text-[15px] font-bold tracking-[0.02em] text-fg">
          İHA YER KONTROL İSTASYONU — GCS
        </h1>
      </div>

      {/* Link status */}
      <div className="flex items-center gap-2.5 border-r border-rule px-4">
        <span
          aria-hidden
          className={`h-2 w-2 ${isConnected ? 'bg-av-green' : 'bg-av-amber'}`}
        />
        <span
          className={`text-[13px] font-semibold ${isConnected ? 'text-av-green' : 'text-av-amber'}`}
        >
          {isConnected ? 'CANLI HIL — 115200 BAUD' : 'DEMO MODU'}
        </span>
        {isConnected && (
          <span className="num text-[12px] text-fg-dim">{rxRateHz} Hz</span>
        )}
      </div>

      <div className="flex-1" />

      {/* Flight timer */}
      <div className="flex items-center gap-2 border-l border-rule px-4">
        <span className="text-[12px] text-fg-dim">Uçuş süresi</span>
        <span className="num text-[15px] font-medium text-fg">
          {formatFlightTime(flightTimeSec)}
        </span>
      </div>

      {/* Sound toggle */}
      <button
        type="button"
        onClick={onToggleSound}
        aria-pressed={soundEnabled}
        className="flex items-center gap-2 border-l border-rule px-4 text-[13px] text-fg-dim hover:bg-ink-2 hover:text-fg"
      >
        {soundEnabled ? (
          <Volume2 className="h-4 w-4 text-fg" strokeWidth={1.75} />
        ) : (
          <VolumeX className="h-4 w-4" strokeWidth={1.75} />
        )}
        {soundEnabled ? 'Ses açık' : 'Ses kapalı'}
      </button>

      {/* Serial connect */}
      <div className="flex items-center border-l border-rule px-2">
        {!webSerialSupported ? (
          <span className="px-2 text-[13px] text-av-red">
            Web Serial yok — Chrome veya Edge kullanın
          </span>
        ) : isConnected ? (
          <button
            type="button"
            onClick={onDisconnectClick}
            className="key h-8 px-3 text-[13px]"
          >
            <Unplug className="h-4 w-4 text-av-red" strokeWidth={1.75} />
            Bağlantıyı Kes
          </button>
        ) : (
          <button
            type="button"
            disabled={isConnecting}
            onClick={onConnectClick}
            className="key key-primary h-8 px-3 text-[13px]"
          >
            <Usb className="h-4 w-4" strokeWidth={2} />
            {isConnecting ? 'Port bekleniyor…' : "Arduino'ya Bağlan (USB Serial)"}
          </button>
        )}
      </div>
    </header>
  );
}
