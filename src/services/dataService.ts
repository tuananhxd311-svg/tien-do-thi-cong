import {
  AREA_LABELS,
  ActivityLog,
  AreaType,
  FLOOR_ORDER,
  FloorId,
  ProjectData,
  WeeklySnapshot,
} from '../types';
import {
  SEED_META,
  buildSnapshotSummary,
  calcProjectAvgForItem,
  getInitialProjectData,
  getInitialSnapshots,
} from '../utils/calculations';

const LS_FLOORS_KEY = 'tdtc_floors_v5';
const LS_SNAPSHOTS_KEY = 'tdtc_snapshots_v5';
const LS_LOGS_KEY = 'tdtc_logs_v5';
const LS_API_URL_KEY = 'tdtc_gsheet_api_url_v2';

const DEFAULT_GSHEET_API_URL =
  'https://script.google.com/macros/s/AKfycbzPT1OOjhwrbTmQXDHaxeVSV8_5lB0hGokZ_mAPp0GsTOuodA3UMpj3g1aivm7skLWM/exec';

// Support ?api=https://script.google.com/... in URL so Boss can share one pre-configured link!
export function getGoogleSheetApiUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('api');
    if (fromQuery && fromQuery.startsWith('https://script.google.com/')) {
      localStorage.setItem(LS_API_URL_KEY, fromQuery.trim());
      return fromQuery.trim();
    }
  } catch {
    // ignore
  }
  const fromEnv = (import.meta.env.VITE_GSHEET_API_URL || '').trim();
  const fromLocal = (localStorage.getItem(LS_API_URL_KEY) || '').trim();
  return fromLocal || fromEnv || DEFAULT_GSHEET_API_URL;
}

export function setGoogleSheetApiUrl(url: string): void {
  const clean = url.trim();
  if (clean) {
    localStorage.setItem(LS_API_URL_KEY, clean);
  } else {
    localStorage.removeItem(LS_API_URL_KEY);
  }
}

export function isGoogleSheetConnected(): boolean {
  return Boolean(getGoogleSheetApiUrl());
}

type Listener<T> = (data: T) => void;
const floorListeners = new Set<Listener<ProjectData>>();
const snapListeners = new Set<Listener<WeeklySnapshot[]>>();
const logListeners = new Set<Listener<ActivityLog[]>>();

function isNonZeroProjectData(data: ProjectData): boolean {
  for (const fid of FLOOR_ORDER) {
    const f = data?.[fid];
    if (!f) continue;
    for (const area of ['phong', 'hanh_lang', 'lobby'] as AreaType[]) {
      for (const item of Object.values(f[area] || {})) {
        for (const v of Object.values(item?.units || {})) {
          if (Number(v) > 0) return true;
        }
      }
    }
  }
  return false;
}

function readLocal<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T;
      if (key === LS_FLOORS_KEY && !isNonZeroProjectData(parsed as unknown as ProjectData)) {
        const init = fallback();
        localStorage.setItem(key, JSON.stringify(init));
        return init;
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  const init = fallback();
  localStorage.setItem(key, JSON.stringify(init));
  return init;
}

function writeLocal<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value));
}

function normalizeDateStr(raw: unknown): string {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return s;
}

function normalizeLabelStr(rawLabel: unknown, normDate: string): string {
  const s = String(rawLabel || '').trim();
  if (!s || s.includes('GMT') || /^\w{3}\s\w{3}\s\d{2}\s\d{4}/.test(s)) {
    const [y, m, d] = normDate.split('-');
    return y && m && d ? `Ngày ${d}/${m}/${y}` : s;
  }
  return s;
}

function emitAll(
  floors: ProjectData,
  snaps: WeeklySnapshot[],
  logs: ActivityLog[]
) {
  const normalizedSnaps = snaps
    .map((s) => {
      const date = normalizeDateStr(s.date);
      return {
        ...s,
        date,
        label: normalizeLabelStr(s.label, date),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  floorListeners.forEach((fn) => fn(structuredClone(floors)));
  snapListeners.forEach((fn) => fn(normalizedSnaps));
  logListeners.forEach((fn) => fn([...logs]));
}

function buildReadableSummaryTable(projectData: ProjectData): (string | number)[][] {
  const { summary, notes } = buildSnapshotSummary(projectData);
  const rows: (string | number)[][] = [
    ['Khu vực', 'STT', 'Hạng mục công việc', 'Tầng 8 (%)', 'Tầng 7 (%)', 'Tầng 6 (%)', 'Tầng 5 (%)', 'Tầng 4 (%)', 'Tổng TB (%)', 'Ghi chú / Vướng mắc'],
  ];

  for (const area of ['phong', 'hanh_lang', 'lobby'] as AreaType[]) {
    for (const item of SEED_META.items[area]) {
      const floorVals = FLOOR_ORDER.map(
        (fid) => summary[fid]?.[area]?.[item.id] ?? 0
      );
      const totalAvg = calcProjectAvgForItem(summary, area, item.id);
      const itemNotes = FLOOR_ORDER.map((fid) => {
        const n = notes[fid]?.[area]?.[item.id];
        return n ? `${fid}: ${n}` : '';
      })
        .filter(Boolean)
        .join(' | ');

      rows.push([
        AREA_LABELS[area],
        item.stt,
        item.name,
        ...floorVals,
        totalAvg,
        itemNotes,
      ]);
    }
  }
  return rows;
}

async function postToSheet(payload: Record<string, unknown>): Promise<boolean> {
  const apiUrl = getGoogleSheetApiUrl();
  if (!apiUrl) return false;

  // Use text/plain to avoid CORS preflight with Google Apps Script Web App
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  return Boolean(json?.ok);
}

let syncInFlight: Promise<boolean> | null = null;

export async function syncFromGoogleSheet(): Promise<boolean> {
  if (syncInFlight) return syncInFlight;
  syncInFlight = runSyncFromGoogleSheet().finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

async function runSyncFromGoogleSheet(): Promise<boolean> {
  const apiUrl = getGoogleSheetApiUrl();
  if (!apiUrl) {
    const floors = readLocal(LS_FLOORS_KEY, getInitialProjectData);
    const snaps = readLocal(LS_SNAPSHOTS_KEY, getInitialSnapshots);
    const logs = readLocal<ActivityLog[]>(LS_LOGS_KEY, () => []);
    emitAll(floors, snaps, logs);
    return false;
  }

  try {
    const res = await fetch(`${apiUrl}?t=${Date.now()}`, { method: 'GET' });
    const json = await res.json();
    if (!json?.ok) throw new Error(json?.error || 'Sync failed');

    const hasRemoteFloors =
      json.floors && Object.keys(json.floors).length > 0;
    const hasRemoteSnaps =
      Array.isArray(json.snapshots) && json.snapshots.length > 0;

    if (!hasRemoteFloors || !hasRemoteSnaps) {
      // Auto-seed real Excel data into Google Sheets on first connection!
      const initFloors = getInitialProjectData();
      const initSnaps = getInitialSnapshots();
      await postToSheet({
        action: 'seed',
        floors: initFloors,
        snapshots: initSnaps,
      });
      writeLocal(LS_FLOORS_KEY, initFloors);
      writeLocal(LS_SNAPSHOTS_KEY, initSnaps);
      emitAll(initFloors, initSnaps, json.logs || []);
      return true;
    }

    const base = getInitialProjectData();
    let hasValidRemoteFloorData = false;
    for (const fid of FLOOR_ORDER) {
      const rf = json.floors?.[fid];
      if (!rf) continue;
      for (const area of ['phong', 'hanh_lang', 'lobby'] as AreaType[]) {
        const areaMap = rf[area];
        if (areaMap && Object.keys(areaMap).length > 0) {
          hasValidRemoteFloorData = true;
          for (const [iid, itemProg] of Object.entries(areaMap)) {
            if (base[fid][area][iid] && itemProg) {
              base[fid][area][iid] = itemProg as typeof base[typeof fid][typeof area][string];
            }
          }
        }
      }
      if (hasValidRemoteFloorData) {
        if (rf.updatedAt) base[fid].updatedAt = rf.updatedAt;
        if (rf.updatedBy) base[fid].updatedBy = rf.updatedBy;
      }
    }

    // Filter out empty snapshots (e.g. a newly created blank daily tab like 30.12.2026)
    const isNonEmptySnap = (s: WeeklySnapshot): boolean => {
      if (!s?.summary) return false;
      for (const fid of FLOOR_ORDER) {
        const p = s.summary[fid]?.phong;
        if (p && Object.keys(p).length > 0) return true;
      }
      return false;
    };

    // Merge local seed snapshots (15/12 -> 28/12) with remote snapshots by normalized date
    const mergedByDate = new Map<string, WeeklySnapshot>();
    for (const s of getInitialSnapshots()) {
      const d = normalizeDateStr(s.date);
      mergedByDate.set(d, { ...s, date: d });
    }
    for (const s of json.snapshots as WeeklySnapshot[]) {
      if (!isNonEmptySnap(s)) continue;
      const d = normalizeDateStr(s.date);
      mergedByDate.set(d, {
        ...s,
        date: d,
        label: normalizeLabelStr(s.label, d),
      });
    }
    const snaps: WeeklySnapshot[] = Array.from(mergedByDate.values()).sort(
      (a, b) => a.date.localeCompare(b.date)
    );

    // If latest remote tab was blank (0 items), populate current from latest non-empty snapshot summary
    if (!hasValidRemoteFloorData && snaps.length > 0) {
      const latestSnap = snaps[snaps.length - 1];
      for (const fid of FLOOR_ORDER) {
        for (const area of ['phong', 'hanh_lang', 'lobby'] as AreaType[]) {
          const sumArea = latestSnap.summary?.[fid]?.[area];
          const noteArea = latestSnap.notes?.[fid]?.[area];
          if (!sumArea) continue;
          for (const [iid, avgVal] of Object.entries(sumArea)) {
            const item = base[fid][area][iid];
            if (item) {
              for (const u of Object.keys(item.units)) {
                item.units[u] = avgVal;
              }
              if (noteArea?.[iid] !== undefined) {
                item.note = noteArea[iid];
              }
            }
          }
        }
      }
    }
    const logs: ActivityLog[] = Array.isArray(json.logs) ? json.logs : [];

    writeLocal(LS_FLOORS_KEY, base);
    writeLocal(LS_SNAPSHOTS_KEY, snaps);
    writeLocal(LS_LOGS_KEY, logs);
    emitAll(base, snaps, logs);
    return true;
  } catch (err) {
    console.error('Google Sheet sync error:', err);
    return false;
  }
}

export async function ensureSeeded(): Promise<void> {
  readLocal(LS_FLOORS_KEY, getInitialProjectData);
  readLocal(LS_SNAPSHOTS_KEY, getInitialSnapshots);
  readLocal(LS_LOGS_KEY, () => []);
  if (isGoogleSheetConnected()) {
    await syncFromGoogleSheet();
  }
}

export function subscribeFloors(cb: (data: ProjectData) => void): () => void {
  const data = readLocal(LS_FLOORS_KEY, getInitialProjectData);
  cb(data);
  floorListeners.add(cb);

  // Poll Google Sheets every 15 seconds for live updates across devices
  const timer = window.setInterval(() => {
    if (isGoogleSheetConnected() && document.visibilityState === 'visible') {
      syncFromGoogleSheet();
    }
  }, 15000);

  return () => {
    floorListeners.delete(cb);
    window.clearInterval(timer);
  };
}

export function subscribeSnapshots(
  cb: (snaps: WeeklySnapshot[]) => void
): () => void {
  const snaps = readLocal(LS_SNAPSHOTS_KEY, getInitialSnapshots);
  cb([...snaps].sort((a, b) => a.date.localeCompare(b.date)));
  snapListeners.add(cb);
  return () => snapListeners.delete(cb);
}

export function subscribeActivityLogs(
  cb: (logs: ActivityLog[]) => void
): () => void {
  const logs = readLocal<ActivityLog[]>(LS_LOGS_KEY, () => []);
  cb(logs);
  logListeners.add(cb);
  return () => logListeners.delete(cb);
}

export async function updateUnitProgress(params: {
  floorId: FloorId;
  area: AreaType;
  itemId: string;
  units: string[];
  newValue: number;
  oldAvgValue: number;
  note?: string;
  updatedBy: string;
}): Promise<void> {
  const {
    floorId,
    area,
    itemId,
    units,
    newValue,
    oldAvgValue,
    note,
    updatedBy,
  } = params;
  const clamped = Math.max(0, Math.min(100, Math.round(newValue * 10) / 10));
  const now = new Date().toISOString();
  const actor = updatedBy.trim() || 'Giám sát công trường';
  const itemMeta = SEED_META.items[area].find((i) => i.id === itemId);
  const itemName = itemMeta?.name || `Hạng mục #${itemId}`;
  const unitLabel =
    units.length === 1
      ? units[0]
      : `${units.length} khu vực (${units.slice(0, 3).join(', ')}${units.length > 3 ? '...' : ''})`;

  const data = readLocal(LS_FLOORS_KEY, getInitialProjectData);
  const floor = data[floorId];
  for (const u of units) {
    floor[area][itemId].units[u] = clamped;
  }
  if (note !== undefined) {
    floor[area][itemId].note = note;
  }
  floor.updatedAt = now;
  floor.updatedBy = actor;
  writeLocal(LS_FLOORS_KEY, data);

  const logEntry: ActivityLog = {
    id: `log_${Date.now().toString(36)}`,
    floorId,
    area,
    itemId,
    itemName,
    unitLabel,
    oldValue: oldAvgValue,
    newValue: clamped,
    ...(note?.trim() ? { note: note.trim() } : {}),
    updatedBy: actor,
    createdAt: now,
  };
  const logs = readLocal<ActivityLog[]>(LS_LOGS_KEY, () => []);
  logs.unshift(logEntry);
  const trimmed = logs.slice(0, 40);
  writeLocal(LS_LOGS_KEY, trimmed);

  const snaps = readLocal(LS_SNAPSHOTS_KEY, getInitialSnapshots);
  emitAll(data, snaps, trimmed);

  if (isGoogleSheetConnected()) {
    await postToSheet({
      action: 'update_progress',
      floorId,
      floorDoc: floor,
      logEntry,
      summaryTable: buildReadableSummaryTable(data),
    });
  }
}

export async function updateItemNote(params: {
  floorId: FloorId;
  area: AreaType;
  itemId: string;
  note: string;
  updatedBy: string;
}): Promise<void> {
  const { floorId, area, itemId, note, updatedBy } = params;
  const now = new Date().toISOString();
  const actor = updatedBy.trim() || 'Giám sát công trường';

  const data = readLocal(LS_FLOORS_KEY, getInitialProjectData);
  data[floorId][area][itemId].note = note;
  data[floorId].updatedAt = now;
  data[floorId].updatedBy = actor;
  writeLocal(LS_FLOORS_KEY, data);

  const snaps = readLocal(LS_SNAPSHOTS_KEY, getInitialSnapshots);
  const logs = readLocal<ActivityLog[]>(LS_LOGS_KEY, () => []);
  emitAll(data, snaps, logs);

  if (isGoogleSheetConnected()) {
    await postToSheet({
      action: 'update_progress',
      floorId,
      floorDoc: data[floorId],
      summaryTable: buildReadableSummaryTable(data),
    });
  }
}

export async function createWeeklySnapshot(params: {
  label: string;
  date: string;
  createdBy: string;
  projectData: ProjectData;
}): Promise<WeeklySnapshot> {
  const { label, date, createdBy, projectData } = params;
  const id = `${date}_${Date.now().toString(36)}`;
  const { summary, notes } = buildSnapshotSummary(projectData);
  const snapshot: WeeklySnapshot = {
    id,
    label: label.trim(),
    date,
    createdAt: new Date().toISOString(),
    createdBy: createdBy.trim() || 'Quản lý dự án',
    summary,
    notes,
  };

  const snaps = readLocal(LS_SNAPSHOTS_KEY, getInitialSnapshots);
  snaps.push(snapshot);
  snaps.sort((a, b) => a.date.localeCompare(b.date));
  writeLocal(LS_SNAPSHOTS_KEY, snaps);

  const logs = readLocal<ActivityLog[]>(LS_LOGS_KEY, () => []);
  emitAll(projectData, snaps, logs);

  if (isGoogleSheetConnected()) {
    await postToSheet({
      action: 'create_snapshot',
      snapshot,
    });
  }
  return snapshot;
}
