import React from 'react';

/* ---------- helpers ---------- */

function toneClass(tone) {
  switch (tone) {
    case 'warning':
      return 'text-av-red';
    case 'caution':
      return 'text-av-amber';
    default:
      return 'text-fg';
  }
}

function Readout({ label, value, unit, detail, tone = 'normal', children }) {
  return (
    <div className="flex min-w-0 flex-col justify-between bg-ink-1 px-3 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-semibold text-fg-dim">{label}</span>
        {detail && <span className="num truncate text-[11px] text-fg-faint">{detail}</span>}
      </div>
      <div className="mt-0.5 flex items-baseline gap-1">
        <output className={`num text-[25px] font-medium leading-none ${toneClass(tone)}`}>
          {value}
        </output>
        {unit && <span className="text-[12px] text-fg-dim">{unit}</span>}
      </div>
      {children}
    </div>
  );
}

/* 10-cell battery gauge — discrete cells read faster than a smooth bar */
function BatteryCells({ percent }) {
  const filled = Math.ceil(Math.max(0, Math.min(100, percent)) / 10);
  const color = percent < 20 ? 'bg-av-red' : percent < 40 ? 'bg-av-amber' : 'bg-fg';
  return (
    <div className="mt-2 grid grid-cols-10 gap-[2px]" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={`h-[5px] ${i < filled ? color : 'bg-ink-3'}`} />
      ))}
    </div>
  );
}

/* Linear scale with a pointer, used for gimbal (35..145) */
function ScalePointer({ value, min, max, center }) {
  const pct = ((value - min) / (max - min)) * 100;
  const centerPct = ((center - min) / (max - min)) * 100;
  return (
    <div className="relative mt-2 h-[5px] bg-ink-3" aria-hidden>
      <span className="absolute top-[-2px] h-[9px] w-px bg-fg-faint" style={{ left: `${centerPct}%` }} />
      <span
        className="absolute top-[-3px] h-[11px] w-[3px] -translate-x-1/2 bg-av-cyan"
        style={{ left: `${pct}%` }}
      />
    </div>
  );
}

function Key({ label, hint, onClick, lamp, className = '' }) {
  return (
    <button type="button" onClick={onClick} className={`key h-9 px-2.5 text-[13px] ${className}`}>
      <span className="key-lamp" style={lamp ? { background: lamp } : undefined} />
      <span className="truncate">{label}</span>
      {hint && <kbd>{hint}</kbd>}
    </button>
  );
}

/* ---------- main ---------- */

export default function TelemetryPanel({
  telemetry,
  isConnected,
  manualAlarm,
  autoDisarmOnRth,
  onToggleAutoDisarmOnRth,
  onCommand,
  onRechargeBattery,
  onDemoGimbalStep,
}) {
  const {
    altitude,
    speed,
    verticalSpeed,
    throttle,
    battery,
    distanceToHome,
    geofenceRadius,
    gimbal,
    armed,
    rth,
    geofenceBreached,
    lowBattery,
  } = telemetry;

  const isCriticalAlarm = armed === 1 && (geofenceBreached || lowBattery);

  // Annunciator
  let statusText = 'DISARM — MOTORLAR KİLİTLİ';
  let statusDetail = isConnected
    ? 'Arduino üzerindeki ARM butonu veya bu paneldeki ARM tuşu ile açılır.'
    : 'Space veya ARM tuşu ile motorları açın.';
  let statusClass = 'bg-ink-1 text-fg border-rule';

  if (isCriticalAlarm) {
    const reasons = [];
    if (lowBattery) reasons.push('DÜŞÜK BATARYA');
    if (geofenceBreached) reasons.push('SINIR');
    statusText = `KRİTİK ALARM — ${reasons.join(' / ')}`;
    statusDetail = geofenceBreached
      ? 'Geofence dışındasınız. Sınırın içine dönün veya RTH başlatın.'
      : 'Batarya %20 altında. RTH başlatın ve iniş yapın.';
    statusClass = 'warning-flash border-av-red';
  } else if (manualAlarm) {
    statusText = 'ALARM TESTİ — DONANIM UYARISI';
    statusDetail = isConnected
      ? "Arduino'da kırmızı LED ve buzzer çalışıyor. Durdurmak için C."
      : 'Test alarmı açık. Durdurmak için ALARM tuşuna tekrar basın.';
    statusClass = 'warning-flash border-av-red';
  } else if (armed === 1 && rth === 1) {
    statusText = 'RTH — EVE DÖNÜŞ AKTİF';
    statusDetail = `Otopilot 30 m irtifada kalkış noktasına dönüyor. Kalan ${distanceToHome.toFixed(0)} m.`;
    statusClass = 'bg-ink-1 text-av-amber border-av-amber';
  } else if (armed === 1) {
    statusText = 'ARM AKTİF — UÇUŞTA';
    statusDetail = isConnected
      ? 'Joystick ve gaz Arduino’dan okunuyor.'
      : 'A/D yatış, W/S burun, ↑/↓ gaz.';
    statusClass = 'bg-ink-1 text-av-green border-av-green';
  }

  const batteryTone = battery < 20 ? 'warning' : battery < 40 ? 'caution' : 'normal';
  const fenceRatio = distanceToHome / geofenceRadius;
  const distanceTone = geofenceBreached ? 'warning' : fenceRatio > 0.85 ? 'caution' : 'normal';
  const vs = `${verticalSpeed >= 0 ? '+' : '−'}${Math.abs(verticalSpeed).toFixed(1)} m/s`;

  return (
    <div className="flex flex-col">
      {/* 1. Annunciator */}
      <div role="status" className={`border-y-2 px-3 py-2 ${statusClass}`}>
        <div className="text-[16px] font-bold leading-tight tracking-[0.01em]">{statusText}</div>
        <div className="mt-0.5 text-[12px] opacity-80">{statusDetail}</div>
      </div>

      {/* 2. Data block 2x3, hairlines via gap-px */}
      <div className="grid grid-cols-3 gap-px border-b border-rule bg-rule">
        <Readout label="İRTİFA (m)" value={altitude.toFixed(1)} unit="m" detail={vs} />
        <Readout label="HIZ (m/s)" value={speed.toFixed(1)} unit="m/s" detail="max 28" />
        <Readout
          label="GAZ (%)"
          value={Math.round(throttle)}
          unit="%"
          detail={armed === 0 ? 'kilitli' : throttle > 15 ? 'kaldırma var' : 'kaldırma yok'}
        />
        <Readout label="BATARYA (%)" value={battery.toFixed(0)} unit="%" tone={batteryTone}>
          <BatteryCells percent={battery} />
        </Readout>
        <Readout
          label="EVE MESAFE (m)"
          value={distanceToHome.toFixed(0)}
          unit="m"
          detail={`sınır ${geofenceRadius}`}
          tone={distanceTone}
        />
        <Readout
          label="GİMBAL (°)"
          value={Math.round(gimbal)}
          unit="°"
          detail={`${gimbal - 90 >= 0 ? '+' : '−'}${Math.abs(Math.round(gimbal - 90))}° eksen`}
        >
          <ScalePointer value={gimbal} min={35} max={145} center={90} />
        </Readout>
      </div>

      {/* 3. Command keys */}
      <div className="flex flex-col gap-1.5 border-b border-rule bg-ink-0 p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-fg-dim">
            {isConnected ? 'Komutlar Arduino’ya gönderilir' : 'Komutlar simülasyona uygulanır'}
          </span>
          <label className="flex cursor-pointer items-center gap-2 text-[12px] text-fg-dim select-none">
            <input
              type="checkbox"
              checked={autoDisarmOnRth}
              onChange={(e) => onToggleAutoDisarmOnRth(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#f2a900]"
            />
            RTH inişinde otomatik DISARM
          </label>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <Key label="ARM" hint="A" onClick={() => onCommand('A')} lamp={armed === 1 ? '#3ccf5a' : null} />
          <Key label="DISARM" hint="D" onClick={() => onCommand('D')} lamp={armed === 0 ? '#e8e6dc' : null} />
          <Key label="EVE DÖN / RTH" hint="R" onClick={() => onCommand('R')} lamp={rth === 1 ? '#f2a900' : null} />
          <Key
            label={manualAlarm ? 'ALARM DURDUR' : 'ALARM TEST'}
            hint={manualAlarm ? 'C' : 'L'}
            onClick={() => onCommand(manualAlarm ? 'C' : 'L')}
            lamp={manualAlarm || isCriticalAlarm ? '#ff3b30' : null}
          />
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <Key label="GAZ −" hint="−" onClick={() => onCommand('-')} />
          <Key label="GAZ +" hint="+" onClick={() => onCommand('+')} />
          <Key label="BATARYA DOLDUR (100%)" onClick={onRechargeBattery} className="col-span-2 justify-center" />
        </div>

        {!isConnected && (
          <div className="flex items-center justify-between gap-2 pt-0.5 text-[12px] text-fg-dim">
            <span>Kamera gimbalı</span>
            <div className="flex items-center gap-1.5">
              <button type="button" className="key h-7 px-2 text-[12px]" onClick={() => onDemoGimbalStep(-15)}>
                Sola <kbd>Q</kbd>
              </button>
              <button type="button" className="key h-7 px-2 text-[12px]" onClick={() => onDemoGimbalStep(0, true)}>
                Ortala
              </button>
              <button type="button" className="key h-7 px-2 text-[12px]" onClick={() => onDemoGimbalStep(15)}>
                Sağa <kbd>E</kbd>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
