export type FloorId = 'T8' | 'T7' | 'T6' | 'T5' | 'T4';
export type AreaType = 'phong' | 'hanh_lang' | 'lobby';

export interface FloorMeta {
  id: FloorId;
  name: string;
  rooms: string[];
}

export interface WorkItemMeta {
  id: string;
  stt: number;
  name: string;
}

export interface ItemProgress {
  contractor: string;
  note: string;
  units: Record<string, number>; // unitName -> 0..100
}

export interface FloorAreaData {
  phong: Record<string, ItemProgress>;
  hanh_lang: Record<string, ItemProgress>;
  lobby: Record<string, ItemProgress>;
}

export interface FloorDocument extends FloorAreaData {
  floorId: FloorId;
  name: string;
  updatedAt: string;
  updatedBy: string;
}

export type ProjectData = Record<FloorId, FloorDocument>;

export type SnapshotSummary = Record<
  FloorId,
  Record<AreaType, Record<string, number>>
>;

export type SnapshotNotes = Record<
  FloorId,
  Record<AreaType, Record<string, string>>
>;

export interface WeeklySnapshot {
  id: string;
  label: string;
  date: string;
  createdAt: string;
  createdBy: string;
  summary: SnapshotSummary;
  notes: SnapshotNotes;
}

export interface ActivityLog {
  id: string;
  floorId: FloorId;
  area: AreaType;
  itemId: string;
  itemName: string;
  unitLabel: string;
  oldValue: number;
  newValue: number;
  note?: string;
  updatedBy: string;
  createdAt: string;
}

export const AREA_LABELS: Record<AreaType, string> = {
  phong: 'Khu vực Phòng',
  hanh_lang: 'Hành Lang',
  lobby: 'Sảnh Thang Máy',
};

export const FLOOR_ORDER: FloorId[] = ['T8', 'T7', 'T6', 'T5', 'T4'];
