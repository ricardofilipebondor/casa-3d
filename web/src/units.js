// Unit handling. All internal lengths are metres; only the presentation changes.
export const UNITS = [
  { key: 'm', label: 'm', factor: 1, dec: 2 },
  { key: 'cm', label: 'cm', factor: 100, dec: 0 },
  { key: 'mm', label: 'mm', factor: 1000, dec: 0 },
];

let current = 'm';

export const getUnit = () => current;

export function setUnit(key) {
  if (UNITS.some(u => u.key === key)) current = key;
}

export function fmtLen(metres) {
  if (metres == null || !Number.isFinite(metres)) return '—';
  const u = UNITS.find(u => u.key === current);
  return `${(metres * u.factor).toFixed(u.dec)} ${u.label}`;
}

export const fmtArea = m2 => (m2 == null || !Number.isFinite(m2) ? '—' : `${m2.toFixed(2)} m²`);
export const fmtVol = m3 => (m3 == null || !Number.isFinite(m3) ? '—' : `${m3.toFixed(1)} m³`);
