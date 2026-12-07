// Reads the values the ORION Tough firmware stores for pumps and alternators.
// The firmware sends nested objects, so current_value holds JSON such as
// {"active":false} or {"voltage":13.78}. Older firmware stored plain text
// ("active", "inactive", "13.78"), which is still accepted.

import { isBatteryStale } from './batteryDisplay';

function parseObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** true = on, false = off, null = no usable reading. */
export function parseActiveReading(currentValue: string | null | undefined): boolean | null {
  const raw = currentValue?.trim();
  if (!raw) return null;

  const obj = parseObject(raw);
  if (obj && 'active' in obj) {
    const active = obj.active;
    if (typeof active === 'boolean') return active;
    if (active === 1 || active === '1' || active === 'true') return true;
    if (active === 0 || active === '0' || active === 'false') return false;
    return null;
  }

  const text = raw.toLowerCase();
  if (['active', 'on', 'true', '1'].includes(text)) return true;
  if (['inactive', 'off', 'false', '0'].includes(text)) return false;
  return null;
}

/** Volts from {"voltage":13.78} or "13.78", or null. */
export function parseVoltageReading(currentValue: string | null | undefined): number | null {
  const raw = currentValue?.trim();
  if (!raw) return null;

  const obj = parseObject(raw);
  const value = obj ? obj.voltage : raw.replace(/\s*V$/i, '');
  const n = typeof value === 'number' ? value : Number(value);
  return value === null || value === undefined || value === '' || !Number.isFinite(n) ? null : n;
}

export const ALTERNATOR_NAMES = [
  'Port Engine Alternator',
  'Starboard Engine Alternator',
  'Port Generator Alternator',
  'Starboard Generator Alternator',
] as const;

export interface AlternatorDisplay {
  primary: string;
  status: 'normal' | 'offline';
  stale: boolean;
}

export function getAlternatorDisplay(sensor: {
  current_value: string | null;
  last_reading_at: string | null;
} | undefined): AlternatorDisplay {
  if (!sensor) return { primary: '--', status: 'offline', stale: true };
  const volts = parseVoltageReading(sensor.current_value);
  const stale = isBatteryStale(sensor.last_reading_at);
  return {
    primary: volts === null ? '--' : `${volts.toFixed(2)} V`,
    status: stale || volts === null ? 'offline' : 'normal',
    stale,
  };
}

// The Tough re-sends every pump state every 5 minutes (firmware v3.4+), so a
// pump reading older than this means the Tough stopped reading the pumps and
// the last state can't be trusted.
export const PUMP_STALE_MINUTES = 15;

export type PumpState = 'on' | 'off' | 'unknown';

export function getPumpState(sensor: {
  current_value: string | null;
  last_reading_at: string | null;
} | undefined, now = Date.now()): PumpState {
  if (!sensor) return 'unknown';
  const t = sensor.last_reading_at ? Date.parse(sensor.last_reading_at) : NaN;
  if (!Number.isFinite(t) || now - t > PUMP_STALE_MINUTES * 60 * 1000) return 'unknown';
  const active = parseActiveReading(sensor.current_value);
  return active === null ? 'unknown' : active ? 'on' : 'off';
}

// ENV sensor (M5Stack ENV II / III / IV) on the Tough's PaHub, firmware v3.8+.
// Each reading is its own sensor row: Temperature {"temp_f":..},
// Humidity {"percent":..}, Barometric Pressure {"hpa":..}.
export const ENV_SENSOR_NAMES = ['Temperature', 'Humidity', 'Barometric Pressure'] as const;

// The sensor sits in Orion's basement; the database keeps the firmware's plain names.
export const ENV_DISPLAY_NAMES: Record<string, string> = {
  Temperature: 'Basement Temperature',
  Humidity: 'Basement Humidity',
  'Barometric Pressure': 'Barometric Pressure',
};

export interface EnvDisplay {
  primary: string;
  hasValue: boolean;
  status: 'normal' | 'offline';
  stale: boolean;
}

/** Number from {"<key>":n} (or plain text), or null when missing or out of a sane range. */
export function parseEnvReading(
  sensorName: string,
  currentValue: string | null | undefined,
): number | null {
  const raw = currentValue?.trim();
  if (!raw) return null;
  const obj = parseObject(raw);
  const key = sensorName === 'Temperature' ? 'temp_f' : sensorName === 'Humidity' ? 'percent' : 'hpa';
  const value = obj ? obj[key] : raw;
  const n = typeof value === 'number' ? value : Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return null;
  // Older firmware sent garbage (5 billion °F, 0 hPa) when the bus was jammed.
  if (sensorName === 'Temperature' && (n < -40 || n > 185)) return null;
  if (sensorName === 'Humidity' && (n < 0 || n > 100)) return null;
  if (sensorName === 'Barometric Pressure' && (n < 500 || n > 1100)) return null;
  return n;
}

export function getEnvDisplay(sensor: {
  sensor_name: string;
  current_value: string | null;
  last_reading_at: string | null;
} | undefined): EnvDisplay {
  if (!sensor) return { primary: '--', hasValue: false, status: 'offline', stale: true };
  const n = parseEnvReading(sensor.sensor_name, sensor.current_value);
  const stale = isBatteryStale(sensor.last_reading_at);
  let primary = '--';
  if (n !== null) {
    if (sensor.sensor_name === 'Temperature') primary = `${n.toFixed(1)} °F`;
    else if (sensor.sensor_name === 'Humidity') primary = `${n.toFixed(0)}%`;
    else primary = `${n.toFixed(1)} hPa`;
  }
  return { primary, hasValue: n !== null, status: stale || n === null ? 'offline' : 'normal', stale };
}
