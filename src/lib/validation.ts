import { displayLocationLabel, type MachineInput, type MachineRecord, type ProjectInput } from '../types';

// Verbatim constants & regexes synchronized with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  id: 128,
  projectName: 120,
  projectCode: 32,
  projectLocation: 160,
  projectNotes: 500,
  serialNumber: 64,
  machineName: 120,
  manufacturer: 80,
  diameterMin: 0.2,
  diameterMax: 25,
  machineNotes: 600,
  transferNotes: 500,
  lineName: 80,
  maxLines: 30,
} as const;

export const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
export const OPTIONAL_ID_REGEX = /^([a-zA-Z0-9_\-]+)?$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const OPTIONAL_DATE_REGEX = /^(\d{4}-\d{2}-\d{2})?$/;

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeLines(lines?: string[]): string[] {
  if (!lines || lines.length === 0) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of lines) {
    const val = sanitizeString(raw, FIELD_LIMITS.lineName);
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(val);
    if (cleaned.length >= FIELD_LIMITS.maxLines) break;
  }
  return cleaned;
}

export function validateProjectInput(input: ProjectInput): string | null {
  const name = sanitizeString(input.name, FIELD_LIMITS.projectName);
  const code = sanitizeString(input.code, FIELD_LIMITS.projectCode);
  const location = sanitizeString(input.location, FIELD_LIMITS.projectLocation);
  const notes = sanitizeString(input.notes, FIELD_LIMITS.projectNotes);

  if (name.length < 1) return 'Project name is required.';
  if (code.length < 1) return 'Project code is required.';
  if (location.length > FIELD_LIMITS.projectLocation) {
    return `Location must be ${FIELD_LIMITS.projectLocation} characters or fewer.`;
  }
  if (notes.length > FIELD_LIMITS.projectNotes) {
    return `Notes must be ${FIELD_LIMITS.projectNotes} characters or fewer.`;
  }
  if (!['active', 'planned', 'completed'].includes(input.status)) {
    return 'Select a valid project status.';
  }
  return null;
}

export function validateMachineInput(input: MachineInput): string | null {
  const serial = sanitizeString(input.serialNumber, FIELD_LIMITS.serialNumber);
  const name = sanitizeString(input.name, FIELD_LIMITS.machineName);

  if (serial.length < 1) return 'Serial number or Machine ID is required.';
  if (name.length < 1) return 'Machine name is required.';
  if (
    !Number.isFinite(input.diameterMeters) ||
    input.diameterMeters < FIELD_LIMITS.diameterMin ||
    input.diameterMeters > FIELD_LIMITS.diameterMax
  ) {
    return `Bore diameter must be between ${FIELD_LIMITS.diameterMin}m and ${FIELD_LIMITS.diameterMax}m.`;
  }
  if (!OPTIONAL_ID_REGEX.test(input.currentProjectId)) {
    return 'Selected project ID is invalid.';
  }
  if (!DATE_REGEX.test(input.receivedDate)) {
    return 'Received date must be a valid YYYY-MM-DD date.';
  }
  if (!OPTIONAL_DATE_REGEX.test(input.transferDate)) {
    return 'Transfer date must be a valid YYYY-MM-DD date or left empty.';
  }
  return null;
}

export function validateTransferDates(
  previousReceivedDate: string,
  transferDate: string,
  newReceivedDate?: string,
): string | null {
  if (!DATE_REGEX.test(previousReceivedDate)) {
    return 'Previous received date is invalid.';
  }
  if (!DATE_REGEX.test(transferDate)) {
    return 'Transfer date is required (YYYY-MM-DD).';
  }
  if (newReceivedDate !== undefined && !DATE_REGEX.test(newReceivedDate)) {
    return 'New received date is required (YYYY-MM-DD).';
  }
  return null;
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(dateStr: string): Date | null {
  if (!DATE_REGEX.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parsed = parseIsoDate(dateStr);
  if (!parsed) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

export function formatWeekday(dateStr: string): string {
  if (!dateStr) return '';
  const parsed = parseIsoDate(dateStr);
  if (!parsed) return '';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(parsed);
}

export function diffDays(startIso: string, endIso: string): number | null {
  const start = parseIsoDate(startIso);
  const end = parseIsoDate(endIso);
  if (!start || !end) return null;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
}

export function formatDurationLabel(receivedDate: string, transferDate: string): string {
  const effectiveEnd = transferDate || todayIso();
  const days = diffDays(receivedDate, effectiveEnd);
  if (days === null) return '—';
  if (days === 0) return '< 1 day';
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  const rem = days % 30;
  return rem > 0 ? `${months}m ${rem}d` : `${months}m`;
}

export function isTransferUpcoming(transferDate: string, withinDays = 30): boolean {
  if (!transferDate) return false;
  const today = parseIsoDate(todayIso());
  const target = parseIsoDate(transferDate);
  if (!today || !target) return false;
  const delta = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return delta >= 0 && delta <= withinDays;
}

export function isTransferPast(transferDate: string): boolean {
  if (!transferDate) return false;
  return transferDate < todayIso();
}

export function generateDocId(prefix: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'doc';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${safePrefix}-${rand}`;
}

export function exportMachinesCsv(machines: MachineRecord[]): void {
  const headers = [
    'Serial Number',
    'Machine Name',
    'Manufacturer',
    'Type',
    'Diameter (m)',
    'Current Project',
    'Line',
    'Received Date',
    'Transfer Date',
    'Status',
    'Notes',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = machines.map((m) =>
    [
      m.serialNumber,
      m.name,
      m.manufacturer,
      m.machineType,
      m.diameterMeters,
      displayLocationLabel(m.currentProjectId, m.currentProjectName),
      m.currentLine || '',
      m.receivedDate,
      m.transferDate,
      m.status,
      m.notes,
    ]
      .map(escapeCsv)
      .join(','),
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `tbm-fleet-ledger-${todayIso()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
