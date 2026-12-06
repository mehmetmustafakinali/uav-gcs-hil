// 60 FPS UAV Flight Physics Engine & State Integrator

export const MAX_ALTITUDE = 150; // meters
export const MAX_SPEED = 28; // m/s
export const RTH_CRUISE_ALTITUDE = 30; // meters
export const RTH_ARRIVAL_RADIUS = 5; // meters
export const DEFAULT_GEOFENCE_RADIUS = 140; // meters (sits clearly inside 150m outer range ring)
export const MAX_TRAJECTORY_POINTS = 1500;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function wrapDeg(deg) {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function shortestAngleDelta(targetDeg, currentDeg) {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

function moveToward(current, target, maxStep) {
  if (Math.abs(target - current) <= maxStep) return target;
  return current + Math.sign(target - current) * maxStep;
}

export function createInitialFlightState() {
  return {
    // World coordinates in meters relative to HOME (0, 0)
    // x: +East / -West, y: +North / -South
    x: 0,
    y: 0,
    altitude: 0,
    speed: 0,
    verticalSpeed: 0,
    heading: 0, // 0 = North, 90 = East, 180 = South, 270 = West

    // Attitude for Artificial Horizon HUD (degrees)
    hudRoll: 0, // -35..+35
    hudPitch: 0, // -25..+25

    // Smoothed control signals (eliminates 20Hz serial stair-stepping)
    smoothRoll: 0,
    smoothPitch: 0,
    smoothThrottle: 0,
    smoothGimbal: 90,

    // Discrete control flags
    armed: 0,
    rth: 0,

    // Virtual energy & mission state
    battery: 100,
    flightTimeSec: 0,
    geofenceRadius: DEFAULT_GEOFENCE_RADIUS,
    distanceToHome: 0,
    geofenceBreached: false,
    lowBattery: false,

    // Flight path history
    trajectory: [{ x: 0, y: 0, alt: 0 }],
    lastTrailX: 0,
    lastTrailY: 0,

    // Edge guard so RTH completion fires once per landing
    rthLandingDispatched: false,
  };
}

/**
 * Advances flight simulation by dt seconds at 60 FPS.
 * @param {object} state Mutable physics state
 * @param {object} input Latest raw telemetry { roll, pitch, throttle, armed, rth, gimbal }
 * @param {number} dt Delta time in seconds (clamped for tab-switch safety)
 * @returns {{ rthCompleted: boolean, batteryDepleted: boolean }}
 */
export function stepFlightPhysics(state, input, rawDt) {
  const dt = clamp(rawDt, 0.001, 0.05);
  let rthCompleted = false;
  let batteryDepleted = false;

  // Exponential smoothing factor for 60 FPS fluidity over 20Hz serial telemetry
  const smoothAlpha = 1 - Math.exp(-16 * dt);
  state.smoothRoll += (input.roll - state.smoothRoll) * smoothAlpha;
  state.smoothPitch += (input.pitch - state.smoothPitch) * smoothAlpha;
  state.smoothThrottle += (input.throttle - state.smoothThrottle) * smoothAlpha;
  state.smoothGimbal += (input.gimbal - state.smoothGimbal) * smoothAlpha;

  state.armed = input.armed ? 1 : 0;
  state.rth = input.rth ? 1 : 0;

  if (state.rth === 0) {
    state.rthLandingDispatched = false;
  }

  // Case 1: DISARMED (armed === 0)
  if (state.armed === 0) {
    state.speed = 0;
    if (state.altitude > 0) {
      const prevAlt = state.altitude;
      state.altitude = Math.max(0, state.altitude - 22 * dt);
      state.verticalSpeed = (state.altitude - prevAlt) / dt;
    } else {
      state.verticalSpeed = 0;
    }
    state.hudRoll = moveToward(state.hudRoll, 0, 90 * dt);
    state.hudPitch = moveToward(state.hudPitch, 0, 70 * dt);
  }
  // Case 2: ARMED + RTH AUTOPILOT (armed === 1 && rth === 1)
  else if (state.rth === 1) {
    state.flightTimeSec += dt;
    const dist = Math.hypot(state.x, state.y);

    if (dist > RTH_ARRIVAL_RADIUS) {
      const targetHeading = wrapDeg((Math.atan2(-state.x, -state.y) * 180) / Math.PI);
      const angleDiff = shortestAngleDelta(targetHeading, state.heading);

      // Steer smoothly toward HOME
      const turnRate = clamp(angleDiff * 2.8, -125, 125);
      state.heading = wrapDeg(state.heading + turnRate * dt);

      // Realistic HUD roll during autopilot bank
      const targetHudRoll = clamp(angleDiff * 0.6, -32, 32);
      state.hudRoll = moveToward(state.hudRoll, targetHudRoll, 95 * dt);

      // Climb/descend to safe 30m RTH cruise altitude
      const altError = RTH_CRUISE_ALTITUDE - state.altitude;
      const targetVz = clamp(altError * 1.4, -9, 9);
      const prevAlt = state.altitude;
      state.altitude = clamp(state.altitude + targetVz * dt, 0, MAX_ALTITUDE);
      state.verticalSpeed = (state.altitude - prevAlt) / dt;

      const targetHudPitch = clamp(state.verticalSpeed * 2.2, -22, 22);
      state.hudPitch = moveToward(state.hudPitch, targetHudPitch, 60 * dt);

      // Cruise speed slows down if sharply turning or close to arrival radius
      const alignmentFactor = Math.abs(angleDiff) > 55 ? 0.45 : 1;
      const targetSpeed = clamp(dist * 0.85, 5, 18) * alignmentFactor;
      state.speed = moveToward(state.speed, targetSpeed, 14 * dt);

      const rad = (state.heading * Math.PI) / 180;
      state.x += state.speed * Math.sin(rad) * dt;
      state.y += state.speed * Math.cos(rad) * dt;
    } else {
      // Within 5m arrival zone: gently center and descend smoothly to 0m
      state.x = moveToward(state.x, 0, 3.2 * dt);
      state.y = moveToward(state.y, 0, 3.2 * dt);
      state.speed = moveToward(state.speed, Math.min(dist, 2.5), 10 * dt);

      const prevAlt = state.altitude;
      state.altitude = Math.max(0, state.altitude - 6.5 * dt);
      state.verticalSpeed = (state.altitude - prevAlt) / dt;

      state.hudRoll = moveToward(state.hudRoll, 0, 75 * dt);
      state.hudPitch = moveToward(state.hudPitch, state.altitude > 0.2 ? -4 : 0, 50 * dt);

      if (state.altitude <= 0.05 && Math.hypot(state.x, state.y) <= RTH_ARRIVAL_RADIUS) {
        state.altitude = 0;
        state.speed = 0;
        state.verticalSpeed = 0;
        state.hudRoll = 0;
        state.hudPitch = 0;

        if (!state.rthLandingDispatched) {
          state.rthLandingDispatched = true;
          rthCompleted = true;
        }
      }
    }

    // Virtual battery drain in RTH
    const rthLoad = 0.32 + (state.speed / MAX_SPEED) * 0.55;
    state.battery = Math.max(0, state.battery - rthLoad * dt);
  }
  // Case 3: ARMED + MANUAL FLIGHT (armed === 1 && rth === 0)
  else {
    state.flightTimeSec += dt;

    const rollNorm = clamp(state.smoothRoll / 100, -1, 1);
    const pitchNorm = clamp(state.smoothPitch / 100, -1, 1);
    const throttlePct = clamp(state.smoothThrottle, 0, 100);

    // HUD attitudes (-35..+35 roll, -25..+25 pitch)
    state.hudRoll = rollNorm * 35;
    state.hudPitch = pitchNorm * 25;

    // Heading rotation driven by roll input
    const turnRateDegPerSec = 95;
    state.heading = wrapDeg(state.heading + rollNorm * turnRateDegPerSec * dt);

    // Forward flight speed (0..28 m/s)
    const isAirborneOrLifting = state.altitude > 0.05 || throttlePct > 15;
    const targetSpeed = isAirborneOrLifting ? (throttlePct / 100) * MAX_SPEED : 0;
    state.speed = moveToward(state.speed, targetSpeed, 18 * dt);

    // Lift & vertical speed: throttle > 15 allows climbing; pitch controls climb/descent rate
    let targetVz = 0;
    if (throttlePct > 15) {
      const baseLift = ((throttlePct - 15) / 85) * 3.4;
      const pitchClimb = pitchNorm * 11.5;
      targetVz = baseLift + pitchClimb;
    } else if (state.altitude > 0) {
      // Insufficient throttle to sustain flight: sink smoothly (pitch down accelerates descent)
      targetVz = Math.min(-2.4, -2.4 + pitchNorm * 4.5);
    }

    const prevAlt = state.altitude;
    state.altitude = clamp(state.altitude + targetVz * dt, 0, MAX_ALTITUDE);
    state.verticalSpeed = (state.altitude - prevAlt) / dt;

    // Integrate horizontal world position
    const rad = (state.heading * Math.PI) / 180;
    state.x += state.speed * Math.sin(rad) * dt;
    state.y += state.speed * Math.cos(rad) * dt;

    // Virtual battery drain proportional to throttle
    const drainPerSec = 0.14 + (throttlePct / 100) * 0.96;
    state.battery = Math.max(0, state.battery - drainPerSec * dt);
  }

  if (state.armed === 1 && state.battery <= 0) {
    state.battery = 0;
    batteryDepleted = true;
  }

  // Derived geofence & safety flags
  state.distanceToHome = Math.hypot(state.x, state.y);
  state.geofenceBreached = state.distanceToHome > state.geofenceRadius;
  state.lowBattery = state.battery < 20;

  // Record trajectory point when moved >= 0.85m
  const movedSinceLast = Math.hypot(state.x - state.lastTrailX, state.y - state.lastTrailY);
  if (movedSinceLast >= 0.85) {
    state.trajectory.push({ x: state.x, y: state.y, alt: state.altitude });
    state.lastTrailX = state.x;
    state.lastTrailY = state.y;
    if (state.trajectory.length > MAX_TRAJECTORY_POINTS) {
      state.trajectory.shift();
    }
  }

  return { rthCompleted, batteryDepleted };
}
