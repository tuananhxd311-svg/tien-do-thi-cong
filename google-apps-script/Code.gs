/**
 * Google Apps Script Web App API cho ứng dụng Theo dõi Tiến độ Thi công (Tầng 4 - Tầng 8)
 *
 * Hướng dẫn triển khai (chỉ làm 1 lần):
 * 1. Mở Google Sheet "Tien Do Thi Cong Tang 4 - Tang 8 (Live)"
 * 2. Vào menu: Tiện ích mở rộng (Extensions) -> Apps Script
 * 3. Xóa code cũ, dán toàn bộ file Code.gs này vào và bấm Lưu (Ctrl+S / Cmd+S)
 * 4. Bấm nút "Triển khai" (Deploy) -> "Tùy chọn triển khai mới" (New deployment)
 *    - Loại (Type): Ứng dụng web (Web app)
 *    - Thực thi với tư cách (Execute as): Tôi (Me)
 *    - Người có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 * 5. Bấm Triển khai -> Cấp quyền -> Copy đường link "URL ứng dụng web" (https://script.google.com/macros/s/.../exec)
 * 6. Dán URL đó vào ứng dụng Web (nút Kết nối Google Sheet) là xong!
 */

const SHEET_STATE = 'Floor_State';
const SHEET_SNAPSHOTS = 'Snapshots';
const SHEET_LOGS = 'Activity_Logs';
const SHEET_SUMMARY = 'Tong_Hop';

function getOrCreateSheet(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (headers && headers.length) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    }
  }
  return sh;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const stateSh = getOrCreateSheet(ss, SHEET_STATE, ['FloorId', 'Name', 'UpdatedAt', 'UpdatedBy', 'DataJSON']);
    const snapSh = getOrCreateSheet(ss, SHEET_SNAPSHOTS, ['ID', 'Label', 'Date', 'CreatedAt', 'CreatedBy', 'SummaryJSON', 'NotesJSON']);
    const logSh = getOrCreateSheet(ss, SHEET_LOGS, ['ID', 'CreatedAt', 'UpdatedBy', 'FloorId', 'Area', 'ItemId', 'ItemName', 'UnitLabel', 'OldValue', 'NewValue', 'Note']);

    // Read floors
    const floors = {};
    const stateLast = stateSh.getLastRow();
    if (stateLast >= 2) {
      const rows = stateSh.getRange(2, 1, stateLast - 1, 5).getValues();
      rows.forEach(function (r) {
        if (r[0] && r[4]) {
          try {
            floors[r[0]] = JSON.parse(r[4]);
          } catch (err) {}
        }
      });
    }

    // Read snapshots
    const snapshots = [];
    const snapLast = snapSh.getLastRow();
    if (snapLast >= 2) {
      const rows = snapSh.getRange(2, 1, snapLast - 1, 7).getValues();
      rows.forEach(function (r) {
        if (r[0]) {
          try {
            snapshots.push({
              id: String(r[0]),
              label: String(r[1]),
              date: String(r[2]),
              createdAt: String(r[3]),
              createdBy: String(r[4]),
              summary: JSON.parse(r[5] || '{}'),
              notes: JSON.parse(r[6] || '{}'),
            });
          } catch (err) {}
        }
      });
    }

    // Read latest 40 logs
    const logs = [];
    const logLast = logSh.getLastRow();
    if (logLast >= 2) {
      const startRow = Math.max(2, logLast - 39);
      const count = logLast - startRow + 1;
      const rows = logSh.getRange(startRow, 1, count, 11).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        const r = rows[i];
        if (r[0]) {
          logs.push({
            id: String(r[0]),
            createdAt: String(r[1]),
            updatedBy: String(r[2]),
            floorId: String(r[3]),
            area: String(r[4]),
            itemId: String(r[5]),
            itemName: String(r[6]),
            unitLabel: String(r[7]),
            oldValue: Number(r[8]) || 0,
            newValue: Number(r[9]) || 0,
            note: r[10] ? String(r[10]) : undefined,
          });
        }
      }
    }

    return jsonOut({ ok: true, floors: floors, snapshots: snapshots, logs: logs });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'seed') {
      const stateSh = getOrCreateSheet(ss, SHEET_STATE, ['FloorId', 'Name', 'UpdatedAt', 'UpdatedBy', 'DataJSON']);
      if (stateSh.getLastRow() < 2 && body.floors) {
        const rows = Object.keys(body.floors).map(function (fid) {
          const f = body.floors[fid];
          return [fid, f.name, f.updatedAt, f.updatedBy, JSON.stringify(f)];
        });
        if (rows.length) stateSh.getRange(2, 1, rows.length, 5).setValues(rows);
      }

      const snapSh = getOrCreateSheet(ss, SHEET_SNAPSHOTS, ['ID', 'Label', 'Date', 'CreatedAt', 'CreatedBy', 'SummaryJSON', 'NotesJSON']);
      if (snapSh.getLastRow() < 2 && body.snapshots && body.snapshots.length) {
        const rows = body.snapshots.map(function (s) {
          return [s.id, s.label, s.date, s.createdAt, s.createdBy, JSON.stringify(s.summary), JSON.stringify(s.notes)];
        });
        snapSh.getRange(2, 1, rows.length, 7).setValues(rows);
      }
      return jsonOut({ ok: true });
    }

    if (action === 'update_progress') {
      const stateSh = getOrCreateSheet(ss, SHEET_STATE, ['FloorId', 'Name', 'UpdatedAt', 'UpdatedBy', 'DataJSON']);
      const logSh = getOrCreateSheet(ss, SHEET_LOGS, ['ID', 'CreatedAt', 'UpdatedBy', 'FloorId', 'Area', 'ItemId', 'ItemName', 'UnitLabel', 'OldValue', 'NewValue', 'Note']);
      const floorId = body.floorId;
      const floorDoc = body.floorDoc;

      const lastRow = stateSh.getLastRow();
      let foundRow = -1;
      if (lastRow >= 2) {
        const ids = stateSh.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0]) === String(floorId)) {
            foundRow = i + 2;
            break;
          }
        }
      }
      const rowData = [floorId, floorDoc.name, floorDoc.updatedAt, floorDoc.updatedBy, JSON.stringify(floorDoc)];
      if (foundRow > 0) {
        stateSh.getRange(foundRow, 1, 1, 5).setValues([rowData]);
      } else {
        stateSh.appendRow(rowData);
      }

      if (body.logEntry) {
        const l = body.logEntry;
        logSh.appendRow([
          l.id, l.createdAt, l.updatedBy, l.floorId, l.area,
          l.itemId, l.itemName, l.unitLabel, l.oldValue, l.newValue, l.note || ''
        ]);
      }

      if (body.summaryTable && body.summaryTable.length) {
        const sumSh = getOrCreateSheet(ss, SHEET_SUMMARY, []);
        sumSh.clearContents();
        sumSh.getRange(1, 1, body.summaryTable.length, body.summaryTable[0].length).setValues(body.summaryTable);
      }
      return jsonOut({ ok: true });
    }

    if (action === 'create_snapshot') {
      const snapSh = getOrCreateSheet(ss, SHEET_SNAPSHOTS, ['ID', 'Label', 'Date', 'CreatedAt', 'CreatedBy', 'SummaryJSON', 'NotesJSON']);
      const s = body.snapshot;
      snapSh.appendRow([
        s.id, s.label, s.date, s.createdAt, s.createdBy,
        JSON.stringify(s.summary), JSON.stringify(s.notes)
      ]);
      return jsonOut({ ok: true });
    }

    return jsonOut({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
