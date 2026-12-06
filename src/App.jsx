import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import HeaderBar from './components/HeaderBar';
import TacticalRadarCanvas from './components/TacticalRadarCanvas';
import ArtificialHorizonCanvas from './components/ArtificialHorizonCanvas';
import TelemetryPanel from './components/TelemetryPanel';
import LogsAndSerialMonitor from './components/LogsAndSerialMonitor';
import {
  clamp,
  createInitialFlightState,
  stepFlightPhysics,
} from './engine/flightPhysics';
import {
  isWebSerialSupported,
  WebSerialController,
} from './serial/webSerialController';
import {
  playAlarmCue,
  playArmCue,
  playDisarmCue,
  playRthCue,
  playWaypointCue,
} from './utils/audio';

function formatClockTime() {
  const now = new Date();
  return now.toLocaleTimeString('tr-TR', { hour12: false });
}

let uidCounter = 1;
function nextUid() {
  uidCounter += 1;
  return uidCounter;
}

export default function App() {
  const webSerialSupported = useMemo(() => isWebSerialSupported(), []);

  // Connection & UI controls state
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [rxRateHz, setRxRateHz] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [manualAlarm, setManualAlarm] = useState(false);
  const [autoDisarmOnRth, setAutoDisarmOnRth] = useState(true);
  const [mapZoom, setMapZoom] = useState(1);
  const [waypoints, setWaypoints] = useState([]);
  const [isMonitorOpen, setIsMonitorOpen] = useState(false);

  // Logs
  const [events, setEvents] = useState(() => [
    {
      id: nextUid(),
      time: formatClockTime(),
      level: 'INFO',
      message: 'GCS başlatıldı (Demo Modu). Arduino bağlamak için USB Serial butonunu kullanın.',
    },
  ]);
  const [serialLogs, setSerialLogs] = useState([]);

  // Telemetry snapshot synced at ~30Hz for React UI cards & banners
  const [uiTelemetry, setUiTelemetry] = useState(() => ({
    altitude: 0,
    speed: 0,
    verticalSpeed: 0,
    throttle: 0,
    battery: 100,
    distanceToHome: 0,
    geofenceRadius: 140,
    gimbal: 90,
    armed: 0,
    rth: 0,
    geofenceBreached: false,
    lowBattery: false,
    flightTimeSec: 0,
  }));

  // High-frequency mutable refs for zero-overhead 60 FPS Canvas & Physics loop
  const flightStateRef = useRef(createInitialFlightState());
  const demoInputRef = useRef({
    roll: 0,
    pitch: 0,
    throttle: 0,
    armed: 0,
    rth: 0,
    gimbal: 90,
  });
  const serialInputRef = useRef({
    roll: 0,
    pitch: 0,
    throttle: 0,
    armed: 0,
    rth: 0,
    gimbal: 90,
  });

  const isConnectedRef = useRef(false);
  const soundEnabledRef = useRef(false);
  const manualAlarmRef = useRef(false);
  const autoDisarmOnRthRef = useRef(true);
  const lastEffectiveAlarmRef = useRef(false);
  const lastArmedRef = useRef(0);
  const lastRthRef = useRef(0);
  const lastAlarmSoundMsRef = useRef(0);
  const lastDisarmedThrottleWarnMsRef = useRef(0);
  const pressedKeysRef = useRef(new Set());
  const rxPacketCountRef = useRef(0);

  useEffect(() => {
    isConnectedRef.current = isConnected;
  }, [isConnected]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    manualAlarmRef.current = manualAlarm;
  }, [manualAlarm]);

  useEffect(() => {
    autoDisarmOnRthRef.current = autoDisarmOnRth;
  }, [autoDisarmOnRth]);

  const addEvent = useCallback((level, message) => {
    setEvents((prev) => {
      const next = [
        {
          id: nextUid(),
          time: formatClockTime(),
          level,
          message,
        },
        ...prev,
      ];
      return next.slice(0, 80);
    });
  }, []);

  const addSerialLog = useCallback((dir, text) => {
    setSerialLogs((prev) => {
      const next = [
        ...prev,
        {
          id: nextUid(),
          time: formatClockTime(),
          dir,
          text,
        },
      ];
      return next.length > 150 ? next.slice(next.length - 150) : next;
    });
  }, []);

  // Persistent WebSerialController instance
  const serialControllerRef = useRef(null);
  if (!serialControllerRef.current) {
    serialControllerRef.current = new WebSerialController({
      onTelemetry: (packet) => {
        serialInputRef.current = packet;
        rxPacketCountRef.current += 1;
      },
      onRawRx: (line) => {
        addSerialLog('RX', line);
      },
      onRawTx: (cmd) => {
        addSerialLog('TX', cmd);
      },
      onStatusChange: (connected) => {
        setIsConnected(connected);
        isConnectedRef.current = connected;
        if (connected) {
          serialInputRef.current = {
            roll: 0,
            pitch: 0,
            throttle: 0,
            armed: 0,
            rth: 0,
            gimbal: 90,
          };
          lastEffectiveAlarmRef.current = false;
          rxPacketCountRef.current = 0;
          addEvent('OK', 'Arduino UNO Web Serial bağlantısı kuruldu (115200 Baud).');
        } else {
          setRxRateHz(0);
          lastEffectiveAlarmRef.current = false;
          addEvent('WARN', 'Serial bağlantı kapatıldı. Demo Moduna geçildi.');
        }
      },
      onError: (msg) => {
        addEvent('ALARM', msg);
      },
    });
  }

  // Cleanup serial port on unmount
  useEffect(() => {
    const controller = serialControllerRef.current;
    return () => {
      controller.disconnect();
    };
  }, []);

  // Measure live RX packet rate (Hz) once per second
  useEffect(() => {
    const timer = setInterval(() => {
      if (isConnectedRef.current) {
        setRxRateHz(rxPacketCountRef.current);
        rxPacketCountRef.current = 0;
      } else {
        setRxRateHz(0);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Demo Mode keyboard listeners
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(code)) {
        e.preventDefault();
      }

      if (isConnectedRef.current) return;

      if (code === 'Space' && !e.repeat) {
        const d = demoInputRef.current;
        if (d.armed === 0) {
          d.armed = 1;
          addEvent('OK', 'Motorlar ARM edildi (Demo / Klavye).');
        } else {
          d.armed = 0;
          d.rth = 0;
          d.throttle = 0;
          addEvent('INFO', 'Motorlar DISARM edildi (Demo / Klavye).');
        }
        return;
      }

      if (code === 'KeyR' && !e.repeat) {
        const d = demoInputRef.current;
        if (d.armed === 0) {
          addEvent('WARN', 'RTH modu için önce motorları ARM edin (Space).');
          return;
        }
        d.rth = d.rth === 1 ? 0 : 1;
        addEvent('WARN', d.rth === 1 ? 'RTH (Eve Dönüş) aktif edildi.' : 'RTH devreden çıkarıldı — Manuel uçuş.');
        return;
      }

      pressedKeysRef.current.add(code);
    };

    const handleKeyUp = (e) => {
      pressedKeysRef.current.delete(e.code);
    };

    const handleBlur = () => {
      pressedKeysRef.current.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [addEvent]);

  // Master 60 FPS Simulation & Bidirectional Alarm Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // 1. Update Demo Keyboard Axis Inputs when disconnected
      if (!isConnectedRef.current) {
        const keys = pressedKeysRef.current;
        const d = demoInputRef.current;

        const rollTarget = (keys.has('KeyD') ? 100 : 0) - (keys.has('KeyA') ? 100 : 0);
        const pitchTarget = (keys.has('KeyW') ? 100 : 0) - (keys.has('KeyS') ? 100 : 0);

        const stickRate = 480 * dt;
        const moveStick = (cur, tgt) => {
          if (Math.abs(tgt - cur) <= stickRate) return tgt;
          return cur + Math.sign(tgt - cur) * stickRate;
        };

        d.roll = moveStick(d.roll, rollTarget);
        d.pitch = moveStick(d.pitch, pitchTarget);

        // Throttle (ArrowUp / ArrowDown)
        const thrDir = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
        if (thrDir !== 0) {
          if (d.armed === 1) {
            d.throttle = clamp(d.throttle + thrDir * 58 * dt, 0, 100);
          } else if (thrDir > 0 && now - lastDisarmedThrottleWarnMsRef.current > 2500) {
            lastDisarmedThrottleWarnMsRef.current = now;
            addEvent('WARN', 'Motorlar DISARM iken gaz verilemez. Önce ARM (Space / A) yapın.');
          }
        }
        if (d.armed === 0) {
          d.throttle = 0;
        }

        // Gimbal (Q / E)
        const gimbalDir = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
        if (gimbalDir !== 0) {
          d.gimbal = clamp(d.gimbal + gimbalDir * 70 * dt, 35, 145);
        }
      }

      // 2. Choose active telemetry source (HIL Arduino vs Demo)
      const activeInput = isConnectedRef.current ? serialInputRef.current : demoInputRef.current;
      const state = flightStateRef.current;

      // 3. Step 60 FPS flight physics
      const { rthCompleted, batteryDepleted } = stepFlightPhysics(state, activeInput, dt);

      // 4. Discrete mode change cues & logging
      if (state.armed !== lastArmedRef.current) {
        lastArmedRef.current = state.armed;
        if (soundEnabledRef.current) {
          if (state.armed === 1) playArmCue();
          else playDisarmCue();
        }
        if (isConnectedRef.current) {
          addEvent(
            state.armed === 1 ? 'OK' : 'INFO',
            state.armed === 1
              ? 'HIL telemetri: Motorlar ARM durumuna geçti.'
              : 'HIL telemetri: Motorlar DISARM durumuna geçti.'
          );
        }
      }

      if (state.rth !== lastRthRef.current) {
        lastRthRef.current = state.rth;
        if (state.rth === 1 && soundEnabledRef.current) {
          playRthCue();
        }
        if (isConnectedRef.current) {
          addEvent(
            state.rth === 1 ? 'WARN' : 'INFO',
            state.rth === 1
              ? 'HIL telemetri: RTH (Eve Dönüş) aktif.'
              : 'HIL telemetri: RTH kapatıldı.'
          );
        }
      }

      // 5. RTH Arrival Completion Handling
      if (rthCompleted) {
        addEvent('OK', 'RTH görevi tamamlandı — Üsse iniş yapıldı.');
        if (autoDisarmOnRthRef.current) {
          if (isConnectedRef.current) {
            serialControllerRef.current.sendCommand('D');
            addEvent('TX', "RTH tamamlandı → Arduino'ya 'D' (DISARM) gönderildi.");
          } else {
            demoInputRef.current.armed = 0;
            demoInputRef.current.rth = 0;
            demoInputRef.current.throttle = 0;
            addEvent('INFO', 'RTH inişi sonrası otomatik DISARM uygulandı.');
          }
        }
      }

      // 6. Battery Depleted Safety Landing
      if (batteryDepleted) {
        addEvent('ALARM', 'Batarya %0 seviyesine düştü! Acil motor kilitleme (DISARM).');
        if (isConnectedRef.current) {
          serialControllerRef.current.sendCommand('D');
        } else {
          demoInputRef.current.armed = 0;
          demoInputRef.current.rth = 0;
          demoInputRef.current.throttle = 0;
        }
      }

      // 7. Bidirectional Edge-Triggered Alarm Synchronization (L / C)
      const isArmed = state.armed === 1;
      const autoAlarmActive = isArmed && (state.geofenceBreached || state.lowBattery);
      const effectiveAlarmActive = autoAlarmActive || manualAlarmRef.current;

      if (effectiveAlarmActive !== lastEffectiveAlarmRef.current) {
        lastEffectiveAlarmRef.current = effectiveAlarmActive;

        if (effectiveAlarmActive) {
          const reasons = [];
          if (isArmed && state.lowBattery) reasons.push('Batarya <%20');
          if (isArmed && state.geofenceBreached) reasons.push('Geofence Sınır İhlali');
          if (manualAlarmRef.current && reasons.length === 0) reasons.push('Manuel Alarm Testi');

          if (isConnectedRef.current) {
            serialControllerRef.current.sendCommand('L');
            addEvent('ALARM', `KRİTİK ALARM (${reasons.join(' + ')}) → Arduino'ya 'L' komutu gönderildi.`);
          } else {
            addEvent('ALARM', `KRİTİK ALARM (${reasons.join(' + ')}) aktif.`);
          }
        } else {
          if (isConnectedRef.current) {
            serialControllerRef.current.sendCommand('C');
            addEvent('OK', "Tehlike durumu sona erdi → Arduino'ya 'C' (Alarm Durdur) komutu gönderildi.");
          } else {
            addEvent('OK', 'Alarm durumu temizlendi.');
          }
        }
      }

      // Optional cockpit alarm tone every 1.2s when sound is enabled
      if (effectiveAlarmActive && soundEnabledRef.current && now - lastAlarmSoundMsRef.current > 1200) {
        lastAlarmSoundMsRef.current = now;
        playAlarmCue();
      }

      // 8. Sync UI telemetry at ~30 FPS (keeps Canvas 60 FPS butter-smooth without React thrash)
      if (now - lastUiSync >= 33) {
        lastUiSync = now;
        setUiTelemetry({
          altitude: state.altitude,
          speed: state.speed,
          verticalSpeed: state.verticalSpeed,
          throttle: state.armed === 0 ? 0 : state.smoothThrottle,
          battery: state.battery,
          distanceToHome: state.distanceToHome,
          geofenceRadius: state.geofenceRadius,
          gimbal: state.smoothGimbal,
          armed: state.armed,
          rth: state.rth,
          geofenceBreached: state.geofenceBreached,
          lowBattery: state.lowBattery,
          flightTimeSec: state.flightTimeSec,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [addEvent]);

  // Connect / Disconnect Handlers
  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      await serialControllerRef.current.connect();
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await serialControllerRef.current.disconnect();
  };

  // Bidirectional Command Button Handler
  const handleCommand = useCallback(
    (cmd) => {
      if (cmd === 'L') {
        setManualAlarm(true);
        manualAlarmRef.current = true;
        return;
      }
      if (cmd === 'C') {
        const state = flightStateRef.current;
        const stillAutoHazard =
          state.armed === 1 && (state.geofenceBreached || state.lowBattery);
        setManualAlarm(false);
        manualAlarmRef.current = false;
        if (stillAutoHazard) {
          addEvent(
            'WARN',
            'Otomatik kritik alarm (Düşük Batarya veya Sınır İhlali) devam ettiği için donanım alarmı sürüyor.'
          );
        }
        return;
      }

      if (isConnectedRef.current) {
        serialControllerRef.current.sendCommand(cmd);
        addEvent('TX', `Arduino'ya '${cmd}' komutu gönderildi.`);
        return;
      }

      // Offline Demo Mode fallback for UI command buttons
      const d = demoInputRef.current;
      switch (cmd) {
        case 'A':
          d.armed = 1;
          addEvent('OK', 'Motorlar ARM edildi (Demo).');
          break;
        case 'D':
          d.armed = 0;
          d.rth = 0;
          d.throttle = 0;
          addEvent('INFO', 'Motorlar DISARM edildi (Demo).');
          break;
        case 'R':
          if (d.armed === 0) {
            addEvent('WARN', 'RTH modu için önce motorları ARM edin.');
          } else {
            d.rth = d.rth === 1 ? 0 : 1;
            addEvent('WARN', d.rth === 1 ? 'RTH (Eve Dönüş) aktif edildi.' : 'RTH devreden çıkarıldı.');
          }
          break;
        case '+':
          if (d.armed === 0) {
            addEvent('WARN', 'Gaz artırmak için önce motorları ARM edin.');
          } else {
            d.throttle = clamp(Math.round(d.throttle + 10), 0, 100);
          }
          break;
        case '-':
          d.throttle = clamp(Math.round(d.throttle - 10), 0, 100);
          break;
        default:
          break;
      }
    },
    [addEvent]
  );

  const handleRechargeBattery = useCallback(() => {
    flightStateRef.current.battery = 100;
    flightStateRef.current.lowBattery = false;
    addEvent('OK', 'Sanal batarya %100 seviyesine dolduruldu.');
  }, [addEvent]);

  const handleDemoGimbalStep = useCallback((delta, center = false) => {
    if (center) {
      demoInputRef.current.gimbal = 90;
    } else {
      demoInputRef.current.gimbal = clamp(demoInputRef.current.gimbal + delta, 35, 145);
    }
  }, []);

  const handleAddWaypoint = useCallback(
    (pt) => {
      setWaypoints((prev) => {
        const index = prev.length + 1;
        addEvent(
          'INFO',
          `Görev noktası WP-${index} eklendi (${Math.round(pt.x)}m, ${Math.round(pt.y)}m).`
        );
        return [...prev, pt];
      });
      if (soundEnabledRef.current) {
        playWaypointCue();
      }
    },
    [addEvent]
  );

  const handleClearWaypoints = useCallback(() => {
    setWaypoints([]);
    addEvent('INFO', 'Tüm görev noktaları (Waypoint) temizlendi.');
  }, [addEvent]);

  const handleClearTrajectory = useCallback(() => {
    const s = flightStateRef.current;
    s.trajectory = [{ x: s.x, y: s.y, alt: s.altitude }];
    s.lastTrailX = s.x;
    s.lastTrailY = s.y;
    addEvent('INFO', 'Uçuş izi temizlendi.');
  }, [addEvent]);

  return (
    <div className="flex min-h-screen flex-col bg-ink-0 text-fg lg:h-screen lg:overflow-hidden">
      {/* Top Header Bar */}
      <HeaderBar
        isConnected={isConnected}
        isConnecting={isConnecting}
        webSerialSupported={webSerialSupported}
        rxRateHz={rxRateHz}
        flightTimeSec={uiTelemetry.flightTimeSec}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((v) => !v)}
        onConnectClick={handleConnect}
        onDisconnectClick={handleDisconnect}
      />

      {/* Main Split Grid: Left ~60% (3fr) Tactical Radar, Right ~40% (2fr) HUD & Telemetry */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-px bg-rule lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* Left Main Area: 2D Tactical Radar & Flight Map */}
        <section className="min-h-[460px] bg-ink-0 lg:min-h-0">
          <TacticalRadarCanvas
            flightStateRef={flightStateRef}
            waypoints={waypoints}
            onAddWaypoint={handleAddWaypoint}
            onClearWaypoints={handleClearWaypoints}
            onClearTrajectory={handleClearTrajectory}
            zoom={mapZoom}
            onZoomChange={setMapZoom}
            geofenceBreached={uiTelemetry.geofenceBreached}
            isConnected={isConnected}
          />
        </section>

        {/* Right Panel: Artificial Horizon HUD, Telemetry, Commands, Logs & Serial Monitor */}
        <section className="scroll-thin flex min-h-0 flex-col overflow-y-auto bg-ink-0">
          <ArtificialHorizonCanvas flightStateRef={flightStateRef} />

          <TelemetryPanel
            telemetry={uiTelemetry}
            isConnected={isConnected}
            manualAlarm={manualAlarm}
            autoDisarmOnRth={autoDisarmOnRth}
            onToggleAutoDisarmOnRth={setAutoDisarmOnRth}
            onCommand={handleCommand}
            onRechargeBattery={handleRechargeBattery}
            onDemoGimbalStep={handleDemoGimbalStep}
          />

          <LogsAndSerialMonitor
            events={events}
            onClearEvents={() => setEvents([])}
            serialLogs={serialLogs}
            onClearSerialLogs={() => setSerialLogs([])}
            isMonitorOpen={isMonitorOpen}
            onToggleMonitor={() => setIsMonitorOpen((v) => !v)}
            isConnected={isConnected}
          />
        </section>
      </main>
    </div>
  );
}
