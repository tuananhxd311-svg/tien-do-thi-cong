import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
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
  const [area, setArea] = useState<AreaType>('phong');
  const [floorFilter, setFloorFilter] = useState<FloorId | 'ALL'>('ALL');
  const [snapAId, setSnapAId] = useState<string>(
    snapshots.find((s) => s.id === '2026-12-19')?.id ||
      snapshots[0]?.id ||
      '2026-12-15'
  );
  const [snapBId, setSnapBId] = useState<string>(LIVE_ID);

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

  const allOptions = useMemo(
    () => [...snapshots, liveSnapshot],
    [snapshots, liveSnapshot]
  );

  const snapA =
    allOptions.find((s) => s.id === snapAId) || snapshots[0] || liveSnapshot;
  const snapB =
    allOptions.find((s) => s.id === snapBId) || liveSnapshot;

  const trendData = useMemo(() => {
    return allOptions.map((s) => ({
      name: formatShortChartName(s),
      Phòng: calcAreaOverallAvg(s.summary, 'phong', floorFilter),
      'Hành Lang': calcAreaOverallAvg(s.summary, 'hanh_lang', floorFilter),
      'Sảnh TM': calcAreaOverallAvg(s.summary, 'lobby', floorFilter),
    }));
  }, [allOptions, floorFilter]);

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
      setSnapBId(created.id);
      setShowCreate(false);
      setToast(`Đã chốt kỳ báo cáo: ${created.label}`);
      setTimeout(() => setToast(null), 3000);
    } catch (err) {
      console.error(err);
      setToast('Lỗi khi chốt kỳ báo cáo!');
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

      {/* Header + Snapshot Freeze Action */}
      <div className="bg-gradient-to-r from-slate-900 to-blue-900 text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-emerald-400" />
            So sánh tiến độ theo Ngày
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Chọn bất kỳ 2 ngày nào để đối chiếu, hoặc bấm <strong>"Chốt báo cáo ngày"</strong> để lưu lại mốc tiến độ cuối ngày.
          </p>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-sm transition shrink-0 cursor-pointer"
        >
          <Camera className="w-4 h-4" />
          Chốt báo cáo ngày
        </button>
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
              placeholder="VD: Ngày 29/12/2026"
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

      {/* Trend Chart Across All Snapshots */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-600" />
            Biểu đồ tăng trưởng hoàn thiện theo ngày (%)
          </h3>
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
                Ngày gốc (Mốc A)
              </label>
              <select
                value={snapA.id}
                onChange={(e) => setSnapAId(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-semibold"
              >
                {allOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatOptionText(s)}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden sm:flex items-center justify-center pt-5 text-slate-400">
              <ArrowRight className="w-5 h-5" />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                Ngày so sánh (Mốc B)
              </label>
              <select
                value={snapB.id}
                onChange={(e) => setSnapBId(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-blue-300 bg-blue-50/50 text-sm font-semibold text-blue-900"
              >
                {allOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatOptionText(s)}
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
                <th className="py-3 px-3 text-center w-32">{formatShortChartName(snapA)}</th>
                <th className="py-3 px-3 text-center w-32">{formatShortChartName(snapB)}</th>
                <th className="py-3 px-3 text-center w-32">Chênh lệch</th>
                <th className="py-3 px-3 text-center w-32">Đánh giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {compareRows.map(({ item, valA, valB, delta }) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 text-center text-slate-500 font-medium">
                    {item.stt}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">
                    {item.name}
                  </td>
                  <td className="py-2.5 px-3 text-center text-slate-600 font-semibold">
                    {valA}%
                  </td>
                  <td className="py-2.5 px-3 text-center text-slate-900 font-bold">
                    {valB}%
                  </td>
                  <td className="py-2.5 px-3 text-center font-bold">
                    {delta > 0 ? (
                      <span className="inline-block px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-700">
                        +{delta}%
                      </span>
                    ) : delta < 0 ? (
                      <span className="inline-block px-2 py-0.5 rounded-lg bg-rose-100 text-rose-700">
                        {delta}%
                      </span>
                    ) : (
                      <span className="text-slate-400">0%</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center text-xs">
                    {valB >= 100 ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                        Hoàn thành
                      </span>
                    ) : delta > 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 font-semibold">
                        Đang tiến triển
                      </span>
                    ) : valB === 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 font-semibold">
                        Đứng im 0%
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold">
                        Không đổi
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
