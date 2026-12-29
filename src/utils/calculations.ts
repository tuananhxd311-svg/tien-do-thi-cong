import seedDataRaw from '../data/seedData.json';
import {
  AreaType,
  FLOOR_ORDER,
  FloorAreaData,
  FloorId,
  FloorMeta,
  ProjectData,
  SnapshotNotes,
  SnapshotSummary,
  WeeklySnapshot,
  WorkItemMeta,
} from '../types';

export const SEED_META = {
  projectName: seedDataRaw.projectName as string,
  floors: seedDataRaw.floors as FloorMeta[],
  zones: seedDataRaw.zones as string[],
  lobbies: seedDataRaw.lobbies as string[],
  items: seedDataRaw.items as Record<AreaType, WorkItemMeta[]>,
};

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function calcItemFloorAvg(units: Record<string, number> | undefined): number {
  if (!units) return 0;
  const vals = Object.values(units);
  if (vals.length === 0) return 0;
  const sum = vals.reduce((acc, v) => acc + (Number(v) || 0), 0);
  return round1(sum / vals.length);
}

export function buildSnapshotSummary(
  data: Record<FloorId, FloorAreaData>
): { summary: SnapshotSummary; notes: SnapshotNotes } {
  const summary = {} as SnapshotSummary;
  const notes = {} as SnapshotNotes;

  for (const fid of FLOOR_ORDER) {
    summary[fid] = { phong: {}, hanh_lang: {}, lobby: {} };
    notes[fid] = { phong: {}, hanh_lang: {}, lobby: {} };
    const floor = data[fid];
    if (!floor) continue;

    for (const area of ['phong', 'hanh_lang', 'lobby'] as AreaType[]) {
      const areaItems = floor[area] || {};
      for (const [itemId, prog] of Object.entries(areaItems)) {
        summary[fid][area][itemId] = calcItemFloorAvg(prog.units);
        if (prog.note && prog.note.trim()) {
          notes[fid][area][itemId] = prog.note.trim();
        }
      }
    }
  }
  return { summary, notes };
}

export function calcProjectAvgForItem(
  summary: SnapshotSummary,
  area: AreaType,
  itemId: string
): number {
  const vals = FLOOR_ORDER.map((fid) => summary[fid]?.[area]?.[itemId] ?? 0);
  return round1(vals.reduce((a, b) => a + b, 0) / FLOOR_ORDER.length);
}

export function calcAreaOverallAvg(
  summary: SnapshotSummary,
  area: AreaType,
  floorFilter?: FloorId | 'ALL'
): number {
  const items = SEED_META.items[area];
  if (!items.length) return 0;
  if (floorFilter && floorFilter !== 'ALL') {
    const sum = items.reduce(
      (acc, it) => acc + (summary[floorFilter]?.[area]?.[it.id] ?? 0),
      0
    );
    return round1(sum / items.length);
  }
  const sum = items.reduce(
    (acc, it) => acc + calcProjectAvgForItem(summary, area, it.id),
    0
  );
  return round1(sum / items.length);
}

export function calcFloorOverallAvg(
  summary: SnapshotSummary,
  floorId: FloorId
): number {
  // Weighted equally across all 45 work items (25 phong + 10 hanh_lang + 10 lobby)
  let total = 0;
  let count = 0;
  for (const area of ['phong', 'hanh_lang', 'lobby'] as AreaType[]) {
    for (const it of SEED_META.items[area]) {
      total += summary[floorId]?.[area]?.[it.id] ?? 0;
      count += 1;
    }
  }
  return count > 0 ? round1(total / count) : 0;
}

export function getInitialProjectData(): ProjectData {
  const current = seedDataRaw.current as Record<FloorId, FloorAreaData>;
  const result = {} as ProjectData;
  for (const f of SEED_META.floors) {
    result[f.id] = {
      floorId: f.id,
      name: f.name,
      updatedAt: '2026-12-19T17:00:00.000Z',
      updatedBy: 'Dữ liệu Excel 19/12/2026',
      ...structuredClone(current[f.id]),
    };
  }
  return result;
}

export function getInitialSnapshots(): WeeklySnapshot[] {
  const rawSnaps = seedDataRaw.snapshots as unknown as Array<{
    id: string;
    label: string;
    date: string;
    createdAt?: string;
    createdBy: string;
    summary?: SnapshotSummary;
    notes?: SnapshotNotes;
    data?: Record<FloorId, FloorAreaData>;
  }>;

  return rawSnaps.map((s) => {
    if (s.summary && s.notes) {
      return {
        id: s.id,
        label: s.label,
        date: s.date,
        createdAt: s.createdAt || `${s.date}T17:00:00.000Z`,
        createdBy: s.createdBy,
        summary: s.summary,
        notes: s.notes,
      };
    }
    const { summary, notes } = buildSnapshotSummary(s.data!);
    return {
      id: s.id,
      label: s.label,
      date: s.date,
      createdAt: s.createdAt || `${s.date}T17:00:00.000Z`,
      createdBy: s.createdBy,
      summary,
      notes,
    };
  });
}

export function getProgressColorClass(pct: number): string {
  if (pct >= 100) return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (pct >= 70) return 'bg-sky-100 text-sky-800 border-sky-200';
  if (pct >= 30) return 'bg-amber-100 text-amber-800 border-amber-200';
  if (pct > 0) return 'bg-orange-100 text-orange-800 border-orange-200';
  return 'bg-slate-100 text-slate-400 border-slate-200';
}

export function getProgressBarColor(pct: number): string {
  if (pct >= 100) return 'bg-emerald-500';
  if (pct >= 70) return 'bg-sky-500';
  if (pct >= 30) return 'bg-amber-500';
  if (pct > 0) return 'bg-orange-500';
  return 'bg-slate-300';
}
