<div align="center">

# 🛩️ UAV GROUND CONTROL STATION (GCS) // Bidirectional HIL Digital Twin
### Real-Time Web Serial API Flight Telemetry, Avionics Glass-Cockpit PFD & Arduino UNO Hardware-in-the-Loop Console

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![React 19 + Vite 6](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%206-3178C6.svg?logo=react&logoColor=white)](package.json)
[![Tailwind CSS v4](https://img.shields.io/badge/Styling-Tailwind%20CSS%20v4-38BDF8.svg?logo=tailwindcss&logoColor=white)](src/index.css)
[![HTML5 Canvas 60 FPS](https://img.shields.io/badge/Simulation-HTML5%20Canvas%2060%20FPS-3CCF5A.svg)](src/components/TacticalRadarCanvas.jsx)
[![Web Serial API](https://img.shields.io/badge/Protocol-Web%20Serial%20%40%20115200%20Baud-F2A900.svg)](src/serial/webSerialController.js)
[![Arduino UNO HIL](https://img.shields.io/badge/Hardware-Arduino%20UNO%20%2B%20SG90%20%2B%20Joystick-00979D.svg?logo=arduino&logoColor=white)](#-hardware--serial-protocol)
[![Offline Demo](https://img.shields.io/badge/Offline%20Demo-Keyboard%20Flight%20Ready-E8E6DC.svg)](#-quick-start)

**Bridge a physical Arduino UNO flight console directly into a 60 FPS avionics-grade UAV Ground Control Station in the browser.** Built with **React**, **Tailwind CSS v4**, and two dedicated **HiDPI HTML5 Canvases**, this station connects over the native **Web Serial API** at `115200 Baud` (zero backend proxy required) to stream `20 Hz` joystick, throttle, switch, and SG90 gimbal telemetry while dispatching real-time bidirectional commands (`ARM`, `DISARM`, `RTH`, hardware alarm `L`/`C`, and throttle trim `+`/`-`).

[Live HIL Showcase](#-hardware--live-hil-showcase) • [Features](#-key-features) • [Architecture](#-system-architecture) • [Serial Protocol](#-hardware--serial-protocol) • [Quick Start](#-quick-start) • [Keyboard Controls](#-keyboard-controls-demo-mode) • [Türkçe Dokümantasyon](#-türkçe-dokümantasyon)

<br/>

<img src="assets/live-hil-desk-setup.jpg" alt="UAV GCS Bidirectional HIL Digital Twin connected to physical Arduino UNO flight console via USB Serial" width="100%" />

</div>

---

## 🛠️ Hardware & Live HIL Showcase

<div align="center">

| 🚨 Live Geofence Breach — Radar View (`20 Hz` HIL) | 🔴 Bidirectional Geofence Alarm (`TX → 'L'`) |
| :---: | :---: |
| <img src="assets/gcs-geofence-breach-radar.jpg" alt="Live HIL Radar showing SINIR İHLALİ Geofence breach at 20 Hz" width="100%" /> | <img src="assets/gcs-geofence-alarm-hud.jpg" alt="Critical Geofence Alarm HUD automatically sending L command to Arduino" width="100%" /> |
| *`CANLI HIL — 115200 BAUD · 20 Hz`: UAV outside the `140 m` Geofence (`20 m` alt, `14.6 m/s`); boundary switches to solid `1 Hz` flashing red with `SINIR İHLALİ` banner* | *Automatic edge-triggered alarm sync: `EVE MESAFE 218 m` triggers `KRİTİK ALARM — SINIR` and dispatches `'L'` to activate the physical Arduino LED + buzzer* |

<br/>

| 🔋 Low-Battery Bidirectional Sync (`< 20%` → `'L'` / `'C'`) | 🧭 Waypoints & Live Gimbal Camera FOV Cone |
| :---: | :---: |
| <img src="assets/gcs-low-battery-alarm-sync.jpg" alt="Virtual battery dropping to 14% triggers L alarm and clears with C on DISARM" width="100%" /> | <img src="assets/gcs-waypoints-fov-cone.jpg" alt="Waypoint mission WP1-WP4 with live gimbal camera FOV cone on tactical radar" width="100%" /> |
| *Battery at `14%` (red cell gauge) dispatches `'L'` at `16:53:39`; on hardware `DISARM` (`16:53:44`), `'C'` automatically silences the Arduino alarm* | *Click-to-place numbered waypoints (`WP1`–`WP4`), cyan flight trail, `HOME (H)` pad, live SG90 gimbal FOV footprint (`90°`), Turkish Flag & M. Kemal Atatürk plaques* |

<br/>

| ✈️ Avionics Glass-Cockpit PFD & Climb Telemetry | 🎛️ Physical Arduino UNO Flight Console |
| :---: | :---: |
| <img src="assets/gcs-climb-pfd-telemetry.jpg" alt="Primary Flight Display with scrolling speed/altitude tapes and ARM active status" width="100%" /> | <img src="assets/hardware-rig-overview.jpg" alt="Arduino UNO breadboard console with 2-axis joystick, potentiometer, 3 LEDs, buzzer and SG90 servo" width="100%" /> |
| *Live climb (`60 m` altitude tape, `17.5 m/s` speed tape, `VS +1.9 m/s`, `GAZ 63%`) with hardware `ARM` green lamp and `ALARM TEST` indicator* | *Physical HIL hardware rig: Arduino UNO, 2-axis analog joystick, rotary throttle pot, ARM/RTH buttons, 3 status LEDs (Red active), piezo buzzer & SG90 servo* |

<br/>

| 🎚️ Tactile Hardware Throttle Potentiometer Control | 🖥️ Full HIL Workstation (`localhost:5173`) |
| :---: | :---: |
| <img src="assets/hardware-throttle-potentiometer.jpg" alt="Adjusting physical throttle potentiometer on breadboard while status LEDs respond" width="100%" /> | <img src="assets/live-hil-desk-setup.jpg" alt="Complete desk setup running Vite Web Serial GCS synced with Arduino UNO" width="100%" /> |
| *Live analog throttle control (`0–100%`) feeding the 60 FPS aerodynamic lift and speed model (`0–28 m/s`)* | *End-to-end closed-loop HIL verification over native Chrome/Edge Web Serial API (`115200 Baud`)* |

</div>

---

## ✨ Key Features

* **🔌 Direct Web Serial API Bridge (`src/serial/webSerialController.js`):**
  * Connects directly from Chrome/Edge on `localhost` at **`115200 Baud`** — zero Node/Python bridge servers needed.
  * Stream-buffered UTF-8 line parser strictly validates `GCS,<roll>,<pitch>,<throttle>,<armed>,<rth>,<gimbal>\n` frames arriving at `20 Hz` (`50 ms`), clamping inputs and guarding against startup noise or split TCP/USB chunks.
  * Queued single-character UTF-8 transmitter (`A`, `D`, `R`, `L`, `C`, `+`, `-`) plus graceful hardware-disconnect recovery back to Demo Mode.
* **⚡ Edge-Triggered Bidirectional Alarm Synchronization (`src/App.jsx`):**
  * Automatically sends **`L`** to Arduino when armed and virtual battery drops below `20%` **or** the UAV exits the `140 m` circular Geofence.
  * Automatically sends **`C`** once danger clears (returned inside Geofence with battery `>= 20%`, or upon **`DISARM`**).
  * Strictly edge-triggered (`prevAlarm !== effectiveAlarm`) so commands are sent only on state transitions without flooding the serial port.
* **🛩️ 60 FPS Flight Physics Engine (`src/engine/flightPhysics.js`):**
  * Smoothly interpolates `20 Hz` Arduino inputs to `60 FPS` for jitter-free PFD and radar motion.
  * **`armed === 0`:** UAV remains parked on the ground (rapidly descends to `0 m` if disarmed mid-air; speed `0 m/s`).
  * **`armed === 1, rth === 0` (Manual):** `throttle` (`0–100%`) drives airspeed (`0–28 m/s`) and base lift above `15%`; `roll` turns compass heading and banks `-35°..+35°`; `pitch` controls nose attitude (`-25°..+25°`) and altitude (`0–150 m`).
  * **`armed === 1, rth === 1` (Autonomous RTH):** Autopilot steers toward `HOME (0, 0)`, climbs/descends to `30 m` safe cruise altitude, slows and descends smoothly inside `5 m`, and optionally transmits **`D`** (`DISARM`) upon touchdown.
  * Throttle-weighted virtual battery drain (`100% → 0%`) with emergency auto-DISARM at `0%`.
* **🧭 Avionics Glass-Cockpit PFD & 2D Tactical Radar (`ArtificialHorizonCanvas.jsx`, `TacticalRadarCanvas.jsx`):**
  * **Primary Flight Display (PFD):** Flat sky/ground horizon (`#2b67a3` / `#6a4322`), pitch ladder, bank scale arc with sky pointer, yellow own-aircraft symbol, scrolling `HIZ m/s` (left) & `İRT m` (right) tapes, vertical speed readout (`VS`), and sliding `N/E/S/W` compass tape.
  * **2D Tactical Radar:** `50 / 100 / 150 m` range rings, `HOME (H)` pad with `5 m` RTH landing ring, dashed amber `140 m` Geofence (flashing solid red at `1 Hz` on breach), cyan flight trail, magenta active RTH leg, live SG90 gimbal FOV footprint (`35°–145°`), click-to-add numbered waypoints (`WP1`, `WP2`…), zoom controls, and top-corner **Turkish Flag** & **M. Kemal Atatürk** emblems.
* **🎛️ Telemetry Grid, Annunciator, Logs & Serial Monitor (`TelemetryPanel.jsx`, `LogsAndSerialMonitor.jsx`):**
  * Functional avionics color grammar on `#0b0c0a` / `#141512` substrate with `Barlow Semi Condensed` + `IBM Plex Mono` (`tabular-nums`): normal values in white, caution in amber, warnings in `1 Hz` flashing red.
  * `2×3` readout grid (`İRTİFA`, `HIZ`, `GAZ`, `BATARYA` 10-cell gauge, `EVE MESAFE`, `GİMBAL` linear scale), bezel keys with top status lamps, timestamped **Uçuş Olay Günlüğü**, collapsible **Ham Serial Monitör (TX/RX)**, and optional **Web Audio API** cockpit chimes (`audio.js`, default OFF).

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph HW["Arduino UNO Physical Flight Console"]
        JOY["2-Axis Joystick (Roll / Pitch)"]
        POT["Throttle Potentiometer (0-100%)"]
        BTNS["ARM & RTH Push Buttons"]
        LEDS["3 Status LEDs (Red / Yellow / Green)"]
        BUZZ["Piezo Buzzer (Alarm)"]
        SERVO["SG90 Gimbal Servo (35°-145°)"]
        UNO["Arduino UNO MCU (20 Hz / 50 ms)"]
    end

    subgraph WEB["Browser UAV GCS (React 19 + Vite 6 + HTML5 Canvas)"]
        SER["WebSerialController (115200 Baud UTF-8)"]
        DEMO["Offline Keyboard Simulator (A/D/W/S/↑/↓/Space/R/Q/E)"]
        PHYS["60 FPS Flight Physics & Edge-Triggered Alarm Sync"]
        RADAR["TacticalRadarCanvas (Map, Geofence, FOV, Waypoints)"]
        PFD["ArtificialHorizonCanvas (Glass-Cockpit PFD)"]
        UI["TelemetryPanel + Event Log + Raw TX/RX Monitor"]
        AUD["Optional Web Audio Cues (Default OFF)"]
    end

    JOY & POT & BTNS --> UNO
    UNO --> LEDS & BUZZ & SERVO
    UNO <-->|"USB Serial 115200 Baud (GCS,... / A,D,R,L,C,+,-)"| SER
    SER -->|"CANLI HIL Mode"| PHYS
    DEMO -.->|"Fallback Demo Mode"| PHYS
    PHYS --> RADAR & PFD & UI
    UI -->|"TX Commands (A/D/R/L/C/+/-)"| SER & DEMO
    PHYS -->|"Auto L / C on State Change"| SER
    PHYS --> AUD
```

---

## 📡 Hardware & Serial Protocol

### Hardware Components
* **Microcontroller:** Arduino UNO
* **Flight Inputs:** 2-Axis Analog Joystick (`Roll`, `Pitch`), Rotary Potentiometer (`Throttle`), Momentary Push Buttons (`ARM`, `RTH`)
* **Actuators & Indicators:** SG90 Micro Servo (Camera Gimbal, `35°–145°`), 3× Status LEDs (Red / Yellow / Green), Piezo Buzzer

> A complete reference Arduino UNO sketch implementing this exact protocol is included at [`firmware/uav_gcs_console/uav_gcs_console.ino`](firmware/uav_gcs_console/uav_gcs_console.ino).

### 1. Incoming Telemetry (`Arduino → PC`, `115200 Baud`, `20 Hz` / every `50 ms`)

Each line ends with `\n` (`\r\n` also supported):

```text
GCS,<roll>,<pitch>,<throttle>,<armed>,<rth>,<gimbal>
```

| Field | Range / Values | Description |
| :--- | :---: | :--- |
| `<roll>` | `-100` … `100` | Left/Right roll bank (`-35°..+35°`) & compass heading turn |
| `<pitch>` | `-100` … `100` | Nose pitch (`-25°..+25°`) & climb/descent rate (`0–150 m`) |
| `<throttle>` | `0` … `100` | Throttle percentage (`0` when `armed === 0`) |
| `<armed>` | `0` \| `1` | `0` = DISARM (motors locked), `1` = ARM (flight active) |
| `<rth>` | `0` \| `1` | `0` = Manual flight, `1` = Autonomous Return-To-Home |
| `<gimbal>` | `35` … `145` | Physical SG90 camera gimbal servo angle (center `90°`) |

**Example Frames:**
```text
GCS,0,0,0,0,0,90
GCS,28,15,63,1,0,108
GCS,0,0,0,1,1,90
```

### 2. Outgoing Commands (`PC → Arduino`, single UTF-8 byte)

| Character | Direction / Trigger | Action |
| :---: | :--- | :--- |
| **`A`** | Manual button | Arm motors (`ARM`) |
| **`D`** | Manual button or auto-DISARM after RTH landing | Disarm motors (`DISARM`) |
| **`R`** | Manual button | Toggle Return-To-Home (`RTH`) mode |
| **`L`** | Auto (`battery < 20%` or `Geofence > 140 m` while armed) or `ALARM TEST` | Trigger physical red LED blink + buzzer alarm |
| **`C`** | Auto (hazard cleared or `DISARM`ed) or `ALARM DURDUR` | Clear/stop physical hardware alarm |
| **`+`** | Manual button (`GAZ +`) | Increase Arduino default throttle by `10%` (when pot unused) |
| **`-`** | Manual button (`GAZ −`) | Decrease Arduino default throttle by `10%` (when pot unused) |

---

## 🚀 Quick Start

### Prerequisites
* **Node.js** `18+` (tested on `v24.18.0`)
* **Google Chrome** or **Microsoft Edge** on `localhost` *(required for native Web Serial API support)*

### Installation & Launch

```bash
# 1. Clone the repository
git clone https://github.com/mehmetmustafakinali/uav-gcs-hil.git
cd uav-gcs-hil

# 2. Install dependencies
npm install

# 3. Start the Vite dev server (localhost:5173)
npm run dev
```

1. Open **`http://localhost:5173/`** in Chrome or Edge.
2. **Offline Demo Mode:** Works immediately without hardware using the keyboard or control panel buttons.
3. **Live HIL Mode:** Connect your Arduino UNO via USB *(close Arduino IDE Serial Monitor so the COM port isn't busy)*, click **"Arduino'ya Bağlan (USB Serial)"**, select your COM port at `115200 Baud`, and fly directly from your physical hardware console.

### Production Build Check

```bash
npm run build
```

---

## ⌨️ Keyboard Controls (Demo Mode)

| Key | Control | Description |
| :---: | :--- | :--- |
| <kbd>Space</kbd> | `ARM / DISARM` | Toggle motor arming state |
| <kbd>↑</kbd> / <kbd>↓</kbd> | `GAZ` | Increase / decrease throttle (`0–100%`) |
| <kbd>W</kbd> / <kbd>S</kbd> | `PITCH` | Nose up (climb) / nose down (descend) |
| <kbd>A</kbd> / <kbd>D</kbd> | `ROLL` | Bank & turn heading left / right |
| <kbd>R</kbd> | `RTH` | Toggle autonomous Return-To-Home (`30 m` cruise → `HOME`) |
| <kbd>Q</kbd> / <kbd>E</kbd> | `GİMBAL` | Sweep camera FOV cone left / right (`35°–145°`) |

---

## 📂 Project Structure

```text
uav-gcs-hil/
├── assets/
│   ├── live-hil-desk-setup.jpg             # Full HIL workstation running localhost:5173 + Arduino UNO
│   ├── gcs-geofence-breach-radar.jpg       # Live 20 Hz HIL radar showing SINIR İHLALİ breach
│   ├── gcs-geofence-alarm-hud.jpg          # Critical Geofence alarm auto-sending 'L' to Arduino
│   ├── gcs-low-battery-alarm-sync.jpg      # Low battery (<20%) 'L' & DISARM auto-clear 'C' log
│   ├── gcs-waypoints-fov-cone.jpg          # Waypoints WP1-WP4 & live gimbal FOV cone
│   ├── gcs-climb-pfd-telemetry.jpg         # Glass-cockpit PFD tapes & climb telemetry
│   ├── hardware-rig-overview.jpg           # Arduino UNO, 3 LEDs, buzzer, SG90 servo & joystick rig
│   └── hardware-throttle-potentiometer.jpg # Breadboard rotary throttle potentiometer closeup
├── firmware/
│   └── uav_gcs_console/
│       └── uav_gcs_console.ino             # Reference Arduino UNO firmware (115200 Baud HIL)
├── src/
│   ├── assets/
│   │   └── ataturk.jpg                     # Mustafa Kemal Atatürk portrait (bundled locally)
│   ├── components/
│   │   ├── HeaderBar.jsx                   # Link status, flight timer, sound toggle & USB Serial connect
│   │   ├── TacticalRadarCanvas.jsx         # 60 FPS HiDPI 2D radar, Geofence, FOV cone, waypoints & emblems
│   │   ├── ArtificialHorizonCanvas.jsx     # 60 FPS Glass-Cockpit PFD (horizon, speed/alt/heading tapes)
│   │   ├── TelemetryPanel.jsx              # Annunciator, 2x3 readout grid, 10-cell battery & bezel keys
│   │   └── LogsAndSerialMonitor.jsx        # Timestamped flight log & collapsible TX/RX serial monitor
│   ├── engine/
│   │   └── flightPhysics.js                # 60 FPS flight dynamics, RTH autopilot & battery discharge
│   ├── serial/
│   │   └── webSerialController.js          # Web Serial API client (115200 Baud) & strict GCS parser
│   ├── utils/
│   │   └── audio.js                        # Optional synthesized cockpit tones (default OFF)
│   ├── App.jsx                             # Master 60 FPS loop, keyboard controls & edge-triggered L/C sync
│   ├── index.css                           # Avionics color tokens, bevel keys & Barlow/Plex fonts
│   └── main.jsx                            # React entry point
├── index.html                              # HTML shell (Turkish locale, dark color-scheme)
├── package.json                            # Dependencies (React 19, Vite 6, Tailwind v4, Lucide, Fontsource)
├── vite.config.js                          # Vite + Tailwind v4 configuration
├── .gitignore                              # Excludes node_modules, dist, logs, IDE & firmware build artifacts
├── LICENSE                                 # MIT License
└── README.md                               # Bilingual Project Documentation (EN / TR)
```

---

## 🇹🇷 Türkçe Dokümantasyon

**İHA Yer Kontrol İstasyonu (GCS) — Çift Yönlü HIL Dijital İkiz**, fiziksel bir **Arduino UNO uçuş konsolunu** (2 eksenli joystick, gaz potansiyometresi, ARM/RTH butonları, 3 durum LED'i, buzzer ve SG90 kamera gimbal servosu) doğrudan tarayıcı üzerinden **Web Serial API (`115200 Baud`)** ile yöneten, 60 FPS HTML5 Canvas tabanlı gerçek zamanlı bir yer kontrol istasyonudur.

### Öne Çıkan Özellikler
* **Doğrudan Web Serial API Bağlantısı (`115200 Baud`):** Harici bir sunucuya ihtiyaç duymadan Chrome/Edge üzerinden bağlanır; Arduino'dan 20 Hz'de gelen `GCS,<roll>,<pitch>,<throttle>,<armed>,<rth>,<gimbal>\n` paketlerini ayrıştırır ve tek karakterlik UTF-8 komutlarını (`A`, `D`, `R`, `L`, `C`, `+`, `-`) gönderir.
* **Kenar Tetiklemeli Çift Yönlü Alarm Senkronizasyonu:** İHA `ARM` durumundayken sanal batarya `%20` altına düştüğünde veya `140 m` Geofence sınırı aşıldığında Arduino'ya yalnızca durum değişiminde otomatik **`L`** gönderilir; tehlike geçtiğinde veya `DISARM` yapıldığında **`C`** gönderilerek fiziksel LED ve buzzer susturulur.
* **Aviyonik PFD & 2D Taktik Harita:** Sol alanda `50 / 100 / 150 m` halkaları, kesikli Geofence çemberi, cyan uçuş izi, magenta RTH bacağı, SG90 gimbal açısına bağlı kamera görüş konisi, tıklamayla görev noktası (`WP1`, `WP2`…) ekleme, Türk Bayrağı ve Mustafa Kemal Atatürk portresi yer alır. Sağ alanda hız/irtifa/pusula şeritli **Suni Ufuk (PFD)**, `2×3` telemetri ızgarası, çift yönlü komut tuşları, zaman damgalı **Uçuş Olay Günlüğü** ve açılıp kapanabilir **Ham Serial Monitör (TX/RX)** bulunur.
* **Kesintisiz Demo / Klavye Modu:** Donanım bağlı değilken `Space`, `↑/↓`, `W/S`, `A/D`, `R`, `Q/E` tuşlarıyla tam simülasyon yapılabilir; USB Serial bağlandığı anda kontrol tamamen Arduino'dan gelen paketlere geçer.

---

<div align="center">

Developed by **[Mehmet Mustafa Kınalı](https://github.com/mehmetmustafakinali)** • Released under the [MIT License](LICENSE)

</div>
