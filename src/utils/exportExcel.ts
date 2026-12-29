import * as XLSX from 'xlsx';
import {
  AREA_LABELS,
  AreaType,
  FLOOR_ORDER,
  ProjectData,
  WeeklySnapshot,
} from '../types';
import {
  SEED_META,
  buildSnapshotSummary,
  calcProjectAvgForItem,
  round1,
} from './calculations';

export function exportSummaryToExcel(
  projectData: ProjectData,
  compareSnapshot?: WeeklySnapshot | null
) {
  const wb = XLSX.utils.book_new();
  const { summary, notes } = buildSnapshotSummary(projectData);
  const todayStr = new Date().toLocaleDateString('vi-VN').replace(/\//g, '.');

  // Sheet 1: Bảng Tổng Hợp (giống mẫu báo cáo sếp)
  const rows: (string | number)[][] = [
    ['BẢNG TỔNG HỢP TIẾN ĐỘ THI CÔNG (TẦNG 4 - TẦNG 8)'],
    [`Ngày xuất: ${new Date().toLocaleString('vi-VN')}`],
    [],
  ];

  for (const area of ['phong', 'hanh_lang', 'lobby'] as AreaType[]) {
    rows.push([`--- ${AREA_LABELS[area].toUpperCase()} ---`]);
    const header = [
      'STT',
      'Hạng mục công việc',
      'Tầng 8 (%)',
      'Tầng 7 (%)',
      'Tầng 6 (%)',
      'Tầng 5 (%)',
      'Tầng 4 (%)',
      'Tổng TB (%)',
    ];
    if (compareSnapshot) {
      header.push(`So với ${compareSnapshot.label} (+/-%)`);
    }
    header.push('Ghi chú / Vướng mắc');
    rows.push(header);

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

      const row: (string | number)[] = [
        item.stt,
        item.name,
        ...floorVals,
        totalAvg,
      ];
      if (compareSnapshot) {
        const prevAvg = calcProjectAvgForItem(
          compareSnapshot.summary,
          area,
          item.id
        );
        row.push(round1(totalAvg - prevAvg));
      }
      row.push(itemNotes);
      rows.push(row);
    }
    rows.push([]);
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(rows);
  wsSummary['!cols'] = [
    { wch: 6 },
    { wch: 36 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 13 },
    ...(compareSnapshot ? [{ wch: 18 }] : []),
    { wch: 45 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Tong Hop');

  // Sheet 2..6: Chi tiết từng tầng (Phòng)
  for (const f of SEED_META.floors) {
    const fDoc = projectData[f.id];
    if (!fDoc) continue;
    const fRows: (string | number)[][] = [
      [`CHI TIẾT TIẾN ĐỘ ${f.name.toUpperCase()} - KHU VỰC PHÒNG`],
      ['STT', 'Hạng mục', 'Nhà thầu', ...f.rooms, 'TB Tầng (%)', 'Ghi chú'],
    ];

    for (const item of SEED_META.items.phong) {
      const prog = fDoc.phong[item.id];
      const unitVals = f.rooms.map((r) => prog?.units?.[r] ?? 0);
      const avg = summary[f.id]?.phong?.[item.id] ?? 0;
      fRows.push([
        item.stt,
        item.name,
        prog?.contractor || '',
        ...unitVals,
        avg,
        prog?.note || '',
      ]);
    }
    const wsFloor = XLSX.utils.aoa_to_sheet(fRows);
    XLSX.utils.book_append_sheet(wb, wsFloor, f.id);
  }

  XLSX.writeFile(wb, `Tien_do_thi_cong_${todayStr}.xlsx`);
}
