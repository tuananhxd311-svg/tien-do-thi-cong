import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  Camera,
  Check,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AREA_LABELS,
  AreaType,
  FLOOR_ORDER,
  FloorId,
  ProjectData,
  WeeklySnapshot,
} from '../types';
import {
  SEED_META,
  buildSnapshotSummary,
  calcAreaOverallAvg,
  calcProjectAvgForItem,
  round1,
} from '../utils/calculations';
import { createWeeklySnapshot } from '../services/dataService';

interface Props {
  projectData: ProjectData;
  snapshots: WeeklySnapshot[];
}

type CompareMode = 'day' | 'week';
const LIVE_ID = '__LIVE__';

function formatVNDate(raw: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${d}/${m}/${y}`;
  }
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return raw;
}

function getISOWeekInfo(isoDate: string): { year: number; week: number; key: string } {
  const parts = isoDate.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const year = d.getUTCFullYear();
  return { year, week, key: `${year}-W${String(week).padStart(2, '0')}` };
}

function formatShortChartName(s: WeeklySnapshot): string {
  if (s.id === LIVE_ID) return 'Hiện tại';
  const vn = formatVNDate(s.date);
  return vn.replace('/2026', '');
}

function formatOptionText(s: WeeklySnapshot): string {
  const vn = formatVNDate(s.date);
  if (s.id === LIVE_ID) return `Hiện tại (Live) (${vn})`;
  if (s.label.includes('GMT') || !s.label.trim()) return `Ngày ${vn}`;
  return `${s.label} (${vn})`;
}

export const WeeklyCompareView: React.FC<Props> = ({
  projectData,
  snapshots,
}) => {
  const [mode, setMode] = useState<CompareMode>('day');
  const [area, setArea] = useState<AreaType>('phong');
  const [floorFilter, setFloorFilter] = useState<FloorId | 'ALL'>('ALL');
  const userTouchedSelection = useRef(false);

  const [snapAId, setSnapAId] = useState<string>(() => {
    const len = snapshots.length;
    return len >= 2 ? snapshots[len - 2].id : snapshots[0]?.id || '';
  });
  const [snapBId, setSnapBId] = useState<string>(() => {
    const len = snapshots.length;
    return len >= 1 ? snapshots[len - 1].id : LIVE_ID;
  });

  // New snapshot modal state
  const [showCreate, setShowCreate] = useState(false);
  const todayISO = new Date().toISOString().slice(0, 10);
  const [newLabel, setNewLabel] = useState(
    `Ngày ${new Date().toLocaleDateString('vi-VN')}`
  );
  const [newDate, setNewDate] = useState(todayISO);
  const [savingSnap, setSavingSnap] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const liveSnapshot = useMemo<WeeklySnapshot>(() => {
    const { summary, notes } = buildSnapshotSummary(projectData);
    return {
      id: LIVE_ID,
      label: 'Hiện tại (Live)',
      date: todayISO,
      createdAt: new Date().toISOString(),
      createdBy: 'Hệ thống',
      summary,
      notes,
    };
  }, [projectData, todayISO]);

  // Group daily snapshots into weekly milestones (taking the latest day in each ISO week)
  const weeklySummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        weekKey: string;
        weekNum: number;
        firstDate: string;
        lastDate: string;
        snapshot: WeeklySnapshot;
      }
    >();
    const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
    for (const s of sorted) {
      const info = getISOWeekInfo(s.date);
      const existing = map.get(info.key);
      if (!existing) {
        map.set(info.key, {
          weekKey: info.key,
          weekNum: info.week,
          firstDate: s.date,
          lastDate: s.date,
          snapshot: {
            ...s,
            id: `WEEK_${info.key}`,
            label: `Tuần ${info.week} (${formatVNDate(s.date).replace('/2026', '')})`,
          },
        });
      } else {
        existing.lastDate = s.date;
        existing.snapshot = {
          ...s,
          id: `WEEK_${info.key}`,
          label: `Tuần ${info.week} (${formatVNDate(existing.firstDate).replace('/2026', '')}–${formatVNDate(s.date).replace('/2026', '')})`,
        };
      }
    }
    return Array.from(map.values());
  }, [snapshots]);

  const allDayOptions = useMemo(
    () => [...snapshots, liveSnapshot],
    [snapshots, liveSnapshot]
  );

  const allWeekOptions = useMemo(
    () => weeklySummaries.map((w) => w.snapshot),
    [weeklySummaries]
  );

  const activeOptions = mode === 'day' ? allDayOptions : allWeekOptions;

  // Auto-select the 2 most recent days (or 2 most recent weeks) when data syncs or mode switches
  useEffect(() => {
    if (userTouchedSelection.current) return;
    if (mode === 'day') {
      if (snapshots.length >= 2) {
        setSnapAId(snapshots[snapshots.length - 2].id);
        setSnapBId(snapshots[snapshots.length - 1].id);
      } else if (snapshots.length === 1) {
        setSnapAId(snapshots[0].id);
        setSnapBId(LIVE_ID);
      }
    } else {
      if (allWeekOptions.length >= 2) {
        setSnapAId(allWeekOptions[allWeekOptions.length - 2].id);
        setSnapBId(allWeekOptions[allWeekOptions.length - 1].id);
      } else if (allWeekOptions.length === 1) {
        setSnapAId(allWeekOptions[0].id);
        setSnapBId(allWeekOptions[0].id);
      }
    }
  }, [mode, snapshots, allWeekOptions]);

  const handleModeChange = (nextMode: CompareMode) => {
    userTouchedSelection.current = false;
    setMode(nextMode);
  };

  const snapA =
    activeOptions.find((s) => s.id === snapAId) ||
    activeOptions[Math.max(0, activeOptions.length - 2)] ||
    liveSnapshot;
  const snapB =
    activeOptions.find((s) => s.id === snapBId) ||
    activeOptions[activeOptions.length - 1] ||
    liveSnapshot;

  const trendData = useMemo(() => {
    const source = mode === 'day' ? snapshots : allWeekOptions;
    return source.map((s) => ({
      name: mode === 'day' ? formatShortChartName(s) : s.label,
      Phòng: calcAreaOverallAvg(s.summary, 'phong', floorFilter),
      'Hành Lang': calcAreaOverallAvg(s.summary, 'hanh_lang', floorFilter),
      'Sảnh TM': calcAreaOverallAvg(s.summary, 'lobby', floorFilter),
    }));
  }, [mode, snapshots, allWeekOptions, floorFilter]);

  const weeklyOverviewRows = useMemo(() => {
    return weeklySummaries.map((w, idx) => {
      const p = calcAreaOverallAvg(w.snapshot.summary, 'phong', floorFilter);
      const h = calcAreaOverallAvg(w.snapshot.summary, 'hanh_lang', floorFilter);
      const l = calcAreaOverallAvg(w.snapshot.summary, 'lobby', floorFilter);
      const allVals = [
        ...Object.values(w.snapshot.summary).flatMap((f) => [
          ...Object.values(f.phong),
          ...Object.values(f.hanh_lang),
          ...Object.values(f.lobby),
        ]),
      ];
      const overall =
        floorFilter === 'ALL'
          ? round1(
              allVals.reduce((a, b) => a + b, 0) / Math.max(1, allVals.length)
            )
          : round1(
              [
                ...Object.values(w.snapshot.summary[floorFilter].phong),
                ...Object.values(w.snapshot.summary[floorFilter].hanh_lang),
                ...Object.values(w.snapshot.summary[floorFilter].lobby),
              ].reduce((a, b) => a + b, 0) / 45
            );

      const prev = idx > 0 ? weeklySummaries[idx - 1] : null;
      const prevOverall = prev
        ? floorFilter === 'ALL'
          ? round1(
              Object.values(prev.snapshot.summary)
                .flatMap((f) => [
                  ...Object.values(f.phong),
                  ...Object.values(f.hanh_lang),
                  ...Object.values(f.lobby),
                ])
                .reduce((a, b) => a + b, 0) /
                Math.max(
                  1,
                  Object.values(prev.snapshot.summary).flatMap((f) => [
                    ...Object.values(f.phong),
                    ...Object.values(f.hanh_lang),
                    ...Object.values(f.lobby),
                  ]).length
                )
            )
          : round1(
              [
                ...Object.values(prev.snapshot.summary[floorFilter].phong),
                ...Object.values(prev.snapshot.summary[floorFilter].hanh_lang),
                ...Object.values(prev.snapshot.summary[floorFilter].lobby),
              ].reduce((a, b) => a + b, 0) / 45
            )
        : null;

      return {
        ...w,
        p,
        h,
        l,
        overall,
        delta: prevOverall !== null ? round1(overall - prevOverall) : null,
      };
    });
  }, [weeklySummaries, floorFilter]);

  const compareRows = useMemo(() => {
    return SEED_META.items[area].map((item) => {
      const valA =
        floorFilter === 'ALL'
          ? calcProjectAvgForItem(snapA.summary, area, item.id)
          : snapA.summary[floorFilter]?.[area]?.[item.id] ?? 0;
      const valB =
        floorFilter === 'ALL'
          ? calcProjectAvgForItem(snapB.summary, area, item.id)
          : snapB.summary[floorFilter]?.[area]?.[item.id] ?? 0;
      const delta = round1(valB - valA);
      return { item, valA, valB, delta };
    });
  }, [area, floorFilter, snapA, snapB]);

  const avgA = calcAreaOverallAvg(snapA.summary, area, floorFilter);
  const avgB = calcAreaOverallAvg(snapB.summary, area, floorFilter);
  const avgDelta = round1(avgB - avgA);

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setSavingSnap(true);
    try {
      const created = await createWeeklySnapshot({
        label: newLabel,
        date: newDate,
        createdBy: localStorage.getItem('tdtc_supervisor_name') || 'Quản lý dự án',
        projectData,
      });
      userTouchedSelection.current = true;
      setSnapBId(created.id);
      setShowCreate(false);
      setToast(`Đã chốt mốc báo cáo: ${created.label}`);
      setTimeout(() => setToast(null), 3000);
    } catch (err) {
      console.error(err);
      setToast('Lỗi khi chốt mốc báo cáo!');
    } finally {
      setSavingSnap(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-sm font-medium px-4 py-2.5 rounded-2xl shadow-lg flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Header + Mode Switcher */}
      <div className="bg-gradient-to-r from-slate-900 to-blue-900 text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-emerald-400" />
            So sánh tiến độ theo Ngày & Theo Tuần
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Tự động đối chiếu <strong>2 ngày gần nhất</strong> hoặc chuyển sang chế độ <strong>Theo Tuần</strong> để xem tổng hợp từng tuần.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="bg-slate-800/80 p-1 rounded-xl flex gap-1 border border-slate-700">
            <button
              onClick={() => handleModeChange('day')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'day'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Theo Ngày
            </button>
            <button
              onClick={() => handleModeChange('week')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'week'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              Theo Tuần
            </button>
          </div>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            Chốt mốc mới
          </button>
        </div>
      </div>

      {/* Create Snapshot Inline Form */}
      {showCreate && (
        <form
          onSubmit={handleCreateSnapshot}
          className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-bold text-emerald-900 mb-1">
              Tên mốc ngày
            </label>
            <input
              type="text"
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="VD: Ngày 30/12/2026"
              className="w-full px-3 py-2 text-sm bg-white border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-emerald-900 mb-1">
              Ngày chốt
            </label>
            <input
              type="date"
              required
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={savingSnap}
              className="flex-1 py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
            >
              {savingSnap ? 'Đang lưu...' : 'Xác nhận chốt'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="py-2 px-3 rounded-xl bg-white border border-slate-200 text-slate-600 text-sm font-semibold cursor-pointer"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {/* Weekly Summary Table (Tổng hợp tình trạng thi công từng tuần) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-blue-600" />
              Tổng hợp tình trạng thi công từng Tuần
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tổng hợp theo mốc ngày cuối cùng có dữ liệu của mỗi tuần
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500">Phạm vi:</span>
            <select
              value={floorFilter}
              onChange={(e) =>
                setFloorFilter(e.target.value as FloorId | 'ALL')
              }
              className="text-xs sm:text-sm font-semibold border border-slate-200 rounded-xl px-2.5 py-1.5 bg-slate-50"
            >
              <option value="ALL">Toàn dự án (T4–T8)</option>
              {FLOOR_ORDER.map((fid) => (
                <option key={fid} value={fid}>
                  Chỉ Tầng {fid.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm text-left border-collapse">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-bold">Tuần</th>
                <th className="py-2.5 px-3 font-bold">Khoảng ngày</th>
                <th className="py-2.5 px-3 text-center font-bold">Phòng (%)</th>
                <th className="py-2.5 px-3 text-center font-bold">Hành Lang (%)</th>
                <th className="py-2.5 px-3 text-center font-bold">Sảnh TM (%)</th>
                <th className="py-2.5 px-3 text-center font-bold">TB Chung (%)</th>
                <th className="py-2.5 px-3 text-center font-bold">Tăng/Giảm Tuần</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {weeklyOverviewRows.map((w) => (
                <tr key={w.weekKey} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-bold text-slate-900">
                    Tuần {w.weekNum}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {formatVNDate(w.firstDate).replace('/2026', '')} →{' '}
                    {formatVNDate(w.lastDate)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-semibold text-blue-700">
                    {w.p}%
                  </td>
                  <td className="py-2.5 px-3 text-center font-semibold text-emerald-700">
                    {w.h}%
                  </td>
                  <td className="py-2.5 px-3 text-center font-semibold text-indigo-700">
                    {w.l}%
                  </td>
                  <td className="py-2.5 px-3 text-center font-extrabold text-slate-900">
                    {w.overall}%
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    {w.delta === null ? (
                      <span className="text-slate-400 text-xs">Mốc đầu</span>
                    ) : (
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold ${
                          w.delta > 0
                            ? 'bg-emerald-100 text-emerald-700'
                            : w.delta < 0
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {w.delta > 0 ? `+${w.delta}%` : `${w.delta}%`}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Trend Chart */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-600" />
            {mode === 'day'
              ? 'Biểu đồ tăng trưởng hoàn thiện theo Ngày (%)'
              : 'Biểu đồ tăng trưởng hoàn thiện theo Tuần (%)'}
          </h3>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#475569' }} />
              <Tooltip
                formatter={(v: number) => `${v}%`}
                contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="Phòng"
                stroke="#2563eb"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="Hành Lang"
                stroke="#10b981"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="Sảnh TM"
                stroke="#6366f1"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Side-by-Side Comparison Controls & Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-center">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                {mode === 'day' ? 'Ngày gốc (Mốc A)' : 'Tuần gốc (Tuần A)'}
              </label>
              <select
                value={snapA.id}
                onChange={(e) => {
                  userTouchedSelection.current = true;
                  setSnapAId(e.target.value);
                }}
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-semibold"
              >
                {activeOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {mode === 'day' ? formatOptionText(s) : s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden sm:flex items-center justify-center pt-5 text-slate-400">
              <ArrowRight className="w-5 h-5" />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                {mode === 'day' ? 'Ngày so sánh (Mốc B)' : 'Tuần so sánh (Tuần B)'}
              </label>
              <select
                value={snapB.id}
                onChange={(e) => {
                  userTouchedSelection.current = true;
                  setSnapBId(e.target.value);
                }}
                className="w-full p-2.5 rounded-xl border border-blue-300 bg-blue-50/50 text-sm font-semibold text-blue-900"
              >
                {activeOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {mode === 'day' ? formatOptionText(s) : s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
              {(['phong', 'hanh_lang', 'lobby'] as AreaType[]).map((a) => (
                <button
                  key={a}
                  onClick={() => setArea(a)}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    area === a
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {AREA_LABELS[a]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-sm bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200">
              <span className="text-slate-500">TB {AREA_LABELS[area]}:</span>
              <span className="font-semibold text-slate-700">{avgA}%</span>
              <ArrowRight className="w-4 h-4 text-slate-400" />
              <span className="font-bold text-slate-900">{avgB}%</span>
              <span
                className={`font-bold px-2 py-0.5 rounded-md text-xs ${
                  avgDelta > 0
                    ? 'bg-emerald-100 text-emerald-700'
                    : avgDelta < 0
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {avgDelta > 0 ? `+${avgDelta}%` : `${avgDelta}%`}
              </span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
              <tr>
                <th className="py-3 px-3 w-12 text-center">STT</th>
                <th className="py-3 px-3 min-w-[220px]">Hạng mục công việc</th>
                <th className="py-3 px-3 text-center w-32">
                  {mode === 'day' ? formatShortChartName(snapA) : snapA.label}
                </th>
                <th className="py-3 px-3 text-center w-32">
                  {mode === 'day' ? formatShortChartName(snapB) : snapB.label}
                </th>
                <th className="py-3 px-3 text-center w-32">Chênh lệch</th>
                <th className="py-3 px-3 text-center w-32">Đánh giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {compareRows.map(({ item, valA, valB, delta }) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 text-center text-slate-400 font-medium">
                    {item.stt}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-800">
                    {item.name}
                  </td>
                  <td className="py-2.5 px-3 text-center text-slate-600 font-medium">
                    {valA}%
                  </td>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                    {valB}%
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold ${
                        delta > 0
                          ? 'bg-emerald-100 text-emerald-700'
                          : delta < 0
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {delta > 0 ? `+${delta}%` : `${delta}%`}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center text-xs">
                    {valB >= 100 ? (
                      <span className="text-emerald-600 font-semibold">
                        Hoàn thành
                      </span>
                    ) : delta > 0 ? (
                      <span className="text-blue-600 font-semibold">
                        Đang tăng tốc
                      </span>
                    ) : valB === 0 ? (
                      <span className="text-slate-400">Chưa triển khai</span>
                    ) : (
                      <span className="text-amber-600 font-medium">
                        Đứng tiến độ
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
