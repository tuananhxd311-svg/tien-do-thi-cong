import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Layers,
  Save,
  Square,
  User,
  Wrench,
} from 'lucide-react';
import {
  AREA_LABELS,
  AreaType,
  FLOOR_ORDER,
  FloorId,
  ProjectData,
} from '../types';
import {
  SEED_META,
  calcItemFloorAvg,
  getProgressColorClass,
} from '../utils/calculations';
import { updateItemNote, updateUnitProgress } from '../services/dataService';

interface Props {
  projectData: ProjectData;
  initialFloor?: FloorId;
  initialArea?: AreaType;
  initialItemId?: string;
}

const PRESETS = [0, 25, 50, 75, 100];

export const SupervisorUpdateView: React.FC<Props> = ({
  projectData,
  initialFloor = 'T8',
  initialArea = 'phong',
  initialItemId = '1',
}) => {
  const [floorId, setFloorId] = useState<FloorId>(initialFloor);
  const [area, setArea] = useState<AreaType>(initialArea);
  const [itemId, setItemId] = useState<string>(initialItemId);
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [pctValue, setPctValue] = useState<number>(100);
  const [noteInput, setNoteInput] = useState<string>('');
  const [supervisorName, setSupervisorName] = useState<string>(() => {
    return localStorage.getItem('tdtc_supervisor_name') || '';
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setFloorId(initialFloor);
    setArea(initialArea);
    setItemId(initialItemId);
  }, [initialFloor, initialArea, initialItemId]);

  const floorMeta = useMemo(
    () => SEED_META.floors.find((f) => f.id === floorId)!,
    [floorId]
  );

  const itemsList = SEED_META.items[area];

  // Ensure itemId is valid when switching area
  useEffect(() => {
    if (!itemsList.some((i) => i.id === itemId)) {
      setItemId(itemsList[0].id);
    }
    setSelectedUnits([]);
  }, [area, floorId, itemsList]);

  const currentItemProg = projectData[floorId]?.[area]?.[itemId];
  const currentAvg = calcItemFloorAvg(currentItemProg?.units);

  useEffect(() => {
    setNoteInput(currentItemProg?.note || '');
  }, [floorId, area, itemId, currentItemProg?.note]);

  const unitKeys = useMemo(() => {
    if (area === 'phong') return floorMeta.rooms;
    if (area === 'hanh_lang') return SEED_META.zones;
    return SEED_META.lobbies;
  }, [area, floorMeta]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const handleNameChange = (val: string) => {
    setSupervisorName(val);
    localStorage.setItem('tdtc_supervisor_name', val);
  };

  const toggleUnit = (u: string) => {
    setSelectedUnits((prev) => {
      if (prev.includes(u)) return prev.filter((x) => x !== u);
      const next = [...prev, u];
      // If first unit selected, pre-fill its current %
      if (next.length === 1 && currentItemProg) {
        setPctValue(currentItemProg.units[u] ?? 0);
      }
      return next;
    });
  };

  const selectAllUnits = () => {
    if (selectedUnits.length === unitKeys.length) {
      setSelectedUnits([]);
    } else {
      setSelectedUnits([...unitKeys]);
    }
  };

  const handleSaveProgress = async (overridePct?: number) => {
    if (selectedUnits.length === 0) {
      showToast('Vui lòng chạm chọn ít nhất 1 phòng / zone bên dưới!');
      return;
    }
    const finalPct = overridePct !== undefined ? overridePct : pctValue;
    setSaving(true);
    try {
      await updateUnitProgress({
        floorId,
        area,
        itemId,
        units: selectedUnits,
        newValue: finalPct,
        oldAvgValue: currentAvg,
        note: noteInput,
        updatedBy: supervisorName,
      });
      setPctValue(finalPct);
      showToast(
        `Đã lưu ${finalPct}% cho ${selectedUnits.length} khu vực (${floorId})`
      );
      setSelectedUnits([]);
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi lưu dữ liệu. Vui lòng thử lại!');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNoteOnly = async () => {
    setSaving(true);
    try {
      await updateItemNote({
        floorId,
        area,
        itemId,
        note: noteInput,
        updatedBy: supervisorName,
      });
      showToast('Đã cập nhật ghi chú vướng mắc!');
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi lưu ghi chú!');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-24">
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-sm font-medium px-4 py-2.5 rounded-2xl shadow-lg flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Supervisor Name Bar */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
          <User className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <label className="block text-[11px] font-semibold text-slate-500 uppercase">
            Tên Giám sát (lưu tự động trên máy)
          </label>
          <input
            type="text"
            value={supervisorName}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Nhập tên của bạn (VD: GS Minh, GS Hùng)..."
            className="w-full text-sm font-medium text-slate-900 focus:outline-none placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Step 1 & 2: Floor + Area Selector */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3.5">
        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">
            1. Chọn Tầng
          </label>
          <div className="grid grid-cols-5 gap-2">
            {FLOOR_ORDER.map((fid) => (
              <button
                key={fid}
                onClick={() => setFloorId(fid)}
                className={`py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                  floorId === fid
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {fid}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">
            2. Chọn Khu vực
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['phong', 'hanh_lang', 'lobby'] as AreaType[]).map((a) => (
              <button
                key={a}
                onClick={() => setArea(a)}
                className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  area === a
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {AREA_LABELS[a]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">
            3. Chọn Hạng mục công việc
          </label>
          <select
            value={itemId}
            onChange={(e) => {
              setItemId(e.target.value);
              setSelectedUnits([]);
            }}
            className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {itemsList.map((it) => {
              const avg = calcItemFloorAvg(
                projectData[floorId]?.[area]?.[it.id]?.units
              );
              return (
                <option key={it.id} value={it.id}>
                  #{it.stt}. {it.name} — ({avg}%)
                </option>
              );
            })}
          </select>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-slate-400" />
              <strong>Nhà thầu:</strong>{' '}
              {currentItemProg?.contractor || 'Chưa phân công'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-500" />
              <strong>TB {floorId}:</strong>{' '}
              <span className="font-bold text-blue-700">{currentAvg}%</span>
            </span>
          </div>
        </div>
      </div>

      {/* Step 4: Room / Zone Selection Grid */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wide">
              4. Chạm chọn {area === 'phong' ? 'Phòng' : 'Zone / Lobby'} cần cập nhật
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Có thể chạm chọn nhiều ô cùng lúc để cập nhật hàng loạt (Đã chọn:{' '}
              <strong className="text-blue-600">{selectedUnits.length}</strong>)
            </p>
          </div>
          <button
            onClick={selectAllUnits}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl transition cursor-pointer"
          >
            {selectedUnits.length === unitKeys.length ? (
              <>
                <CheckSquare className="w-4 h-4" /> Bỏ chọn hết
              </>
            ) : (
              <>
                <Square className="w-4 h-4" /> Chọn tất cả ({unitKeys.length})
              </>
            )}
          </button>
        </div>

        <div
          className={`grid gap-2 ${
            area === 'phong'
              ? 'grid-cols-4 sm:grid-cols-6'
              : 'grid-cols-3'
          }`}
        >
          {unitKeys.map((u) => {
            const val = currentItemProg?.units?.[u] ?? 0;
            const isSelected = selectedUnits.includes(u);
            return (
              <button
                key={u}
                onClick={() => toggleUnit(u)}
                className={`p-2.5 rounded-xl border-2 text-center transition cursor-pointer ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-200 scale-[1.02]'
                    : `border-transparent ${getProgressColorClass(val)}`
                }`}
              >
                <div className="text-xs font-bold text-slate-800">{u}</div>
                <div className="text-sm font-extrabold mt-0.5">{val}%</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 5: Quick Action Bar + Note */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-4">
        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">
            5. Cập nhật % hoàn thành cho {selectedUnits.length || '...'} ô đã chọn
          </label>
          <div className="grid grid-cols-5 gap-2 mb-3">
            {PRESETS.map((p) => (
              <button
                key={p}
                disabled={saving}
                onClick={() => {
                  setPctValue(p);
                  if (selectedUnits.length > 0) {
                    handleSaveProgress(p);
                  }
                }}
                className={`py-2.5 rounded-xl text-sm font-bold border transition cursor-pointer ${
                  pctValue === p
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {p}%
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={pctValue}
              onChange={(e) => setPctValue(Number(e.target.value))}
              className="flex-1 accent-blue-600"
            />
            <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden w-24">
              <input
                type="number"
                min={0}
                max={100}
                value={pctValue}
                onChange={(e) => setPctValue(Number(e.target.value))}
                className="w-full py-1.5 px-2 text-center font-bold text-sm focus:outline-none"
              />
              <span className="pr-2 text-xs font-semibold text-slate-500">%</span>
            </div>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-1.5">
            Ghi chú / Vướng mắc thi công ({floorId})
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="VD: Chưa bàn giao chống thấm, thiếu nhân công..."
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              disabled={saving}
              onClick={handleSaveNoteOnly}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer shrink-0"
            >
              Lưu ghi chú
            </button>
          </div>
        </div>

        <button
          disabled={saving || selectedUnits.length === 0}
          onClick={() => handleSaveProgress()}
          className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving
            ? 'Đang đồng bộ...'
            : selectedUnits.length > 0
            ? `Lưu ${pctValue}% cho ${selectedUnits.length} khu vực đã chọn`
            : 'Chạm chọn phòng / zone phía trên để lưu'}
        </button>
      </div>
    </div>
  );
};
