/*
 * UAV Ground Control Station (GCS) — Arduino UNO HIL Flight Console Firmware
 * Bidirectional Serial Protocol @ 115200 Baud
 *
 * Telemetry (Arduino -> PC @ 20 Hz / 50 ms):
 *   GCS,<roll>,<pitch>,<throttle>,<armed>,<rth>,<gimbal>\n
 *
 * Commands (PC -> Arduino, single-character UTF-8):
 *   'A' -> ARM motors
 *   'D' -> DISARM motors
 *   'R' -> Toggle Return-To-Home (RTH)
 *   'L' -> Start hardware alarm (Red LED blink + Buzzer)
 *   'C' -> Clear/Stop hardware alarm
 *   '+' -> Increase software default throttle by 10% (when pot disabled)
 *   '-' -> Decrease software default throttle by 10% (when pot disabled)
 */

#include <Servo.h>

// ---------------- Pin Configuration ----------------
#define PIN_JOY_X       A0    // 2-axis joystick X (Roll: -100..100)
#define PIN_JOY_Y       A1    // 2-axis joystick Y (Pitch: -100..100)
#define PIN_THROTTLE    A2    // Throttle potentiometer (0..100%)

#define PIN_BTN_ARM     2     // Momentary push button (INPUT_PULLUP): Toggle ARM/DISARM
#define PIN_BTN_RTH     3     // Momentary push button (INPUT_PULLUP): Toggle RTH

#define PIN_LED_RED     4     // Red LED: DISARM / Critical Alarm blink
#define PIN_LED_YELLOW  5     // Yellow LED: RTH active
#define PIN_LED_GREEN   6     // Green LED: ARM active
#define PIN_BUZZER      7     // Active/Passive piezo buzzer
#define PIN_GIMBAL      9     // SG90 camera gimbal servo (35..145 deg, center 90)

// Set to false if running without a physical throttle potentiometer (+/- serial trim takes over)
#define USE_POTENTIOMETER true

const unsigned long TELEMETRY_INTERVAL_MS = 50; // 20 Hz
const unsigned long DEBOUNCE_MS = 180;
const int JOY_DEADZONE = 8;

Servo gimbalServo;

bool armed = false;
bool rthActive = false;
bool alarmActive = false;
int defaultThrottle = 0; // Used via '+' / '-' when USE_POTENTIOMETER is false
int gimbalAngle = 90;

unsigned long lastTelemetryMs = 0;
unsigned long lastArmBtnMs = 0;
unsigned long lastRthBtnMs = 0;
unsigned long lastAlarmBlinkMs = 0;
bool alarmPulseState = false;

bool prevArmBtn = HIGH;
bool prevRthBtn = HIGH;

int readStickAxis(int pin, bool invert) {
  int raw = analogRead(pin);
  int val = map(raw, 0, 1023, -100, 100);
  if (invert) val = -val;
  if (abs(val) < JOY_DEADZONE) return 0;
  return constrain(val, -100, 100);
}

void handleSerialCommands() {
  while (Serial.available() > 0) {
    char cmd = (char)Serial.read();
    switch (cmd) {
      case 'A':
        armed = true;
        break;
      case 'D':
        armed = false;
        rthActive = false;
        break;
      case 'R':
        if (armed) {
          rthActive = !rthActive;
        }
        break;
      case 'L':
        alarmActive = true;
        break;
      case 'C':
        alarmActive = false;
        noTone(PIN_BUZZER);
        digitalWrite(PIN_BUZZER, LOW);
        break;
      case '+':
        defaultThrottle = constrain(defaultThrottle + 10, 0, 100);
        break;
      case '-':
        defaultThrottle = constrain(defaultThrottle - 10, 0, 100);
        break;
      default:
        break;
    }
  }
}

void handleButtons(unsigned long now) {
  bool curArmBtn = digitalRead(PIN_BTN_ARM);
  if (prevArmBtn == HIGH && curArmBtn == LOW && (now - lastArmBtnMs > DEBOUNCE_MS)) {
    lastArmBtnMs = now;
    armed = !armed;
    if (!armed) {
      rthActive = false;
    }
  }
  prevArmBtn = curArmBtn;

  bool curRthBtn = digitalRead(PIN_BTN_RTH);
  if (prevRthBtn == HIGH && curRthBtn == LOW && (now - lastRthBtnMs > DEBOUNCE_MS)) {
    lastRthBtnMs = now;
    if (armed) {
      rthActive = !rthActive;
    }
  }
  prevRthBtn = curRthBtn;
}

void updateOutputs(unsigned long now, int rollVal) {
  // Update SG90 camera gimbal proportional to roll/pan input (center 90, range 35..145)
  int targetGimbal = constrain(map(rollVal, -100, 100, 35, 145), 35, 145);
  if (abs(targetGimbal - gimbalAngle) >= 1) {
    gimbalAngle = targetGimbal;
    gimbalServo.write(gimbalAngle);
  }

  // Alarm LED + Buzzer pattern
  if (alarmActive) {
    if (now - lastAlarmBlinkMs >= 180) {
      lastAlarmBlinkMs = now;
      alarmPulseState = !alarmPulseState;
      digitalWrite(PIN_LED_RED, alarmPulseState ? HIGH : LOW);
      if (alarmPulseState) {
        tone(PIN_BUZZER, 1800);
      } else {
        noTone(PIN_BUZZER);
      }
    }
  } else {
    digitalWrite(PIN_LED_RED, armed ? LOW : HIGH);
    noTone(PIN_BUZZER);
  }

  digitalWrite(PIN_LED_GREEN, armed ? HIGH : LOW);
  digitalWrite(PIN_LED_YELLOW, (armed && rthActive) ? HIGH : LOW);
}

void setup() {
  Serial.begin(115200);

  pinMode(PIN_BTN_ARM, INPUT_PULLUP);
  pinMode(PIN_BTN_RTH, INPUT_PULLUP);

  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_LED_YELLOW, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);

  gimbalServo.attach(PIN_GIMBAL);
  gimbalServo.write(90);

  digitalWrite(PIN_LED_RED, HIGH);
  digitalWrite(PIN_LED_YELLOW, LOW);
  digitalWrite(PIN_LED_GREEN, LOW);
}

void loop() {
  unsigned long now = millis();

  handleSerialCommands();
  handleButtons(now);

  int rollVal = readStickAxis(PIN_JOY_X, false);
  int pitchVal = readStickAxis(PIN_JOY_Y, true);

  int throttleVal = 0;
  if (armed) {
    if (USE_POTENTIOMETER) {
      throttleVal = constrain(map(analogRead(PIN_THROTTLE), 0, 1023, 0, 100), 0, 100);
    } else {
      throttleVal = defaultThrottle;
    }
  }

  updateOutputs(now, rollVal);

  if (now - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = now;
    Serial.print("GCS,");
    Serial.print(rollVal);
    Serial.print(",");
    Serial.print(pitchVal);
    Serial.print(",");
    Serial.print(throttleVal);
    Serial.print(",");
    Serial.print(armed ? 1 : 0);
    Serial.print(",");
    Serial.print((armed && rthActive) ? 1 : 0);
    Serial.print(",");
    Serial.println(gimbalAngle);
  }
}
