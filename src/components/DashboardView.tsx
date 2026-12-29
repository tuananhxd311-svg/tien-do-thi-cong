import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Search,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
  calcAreaOverallAvg,
  calcProjectAvgForItem,
  getProgressBarColor,
  getProgressColorClass,
  round1,
} from '../utils/calculations';
import { exportSummaryToExcel } from '../utils/exportExcel';

interface Props {
  projectData: ProjectData;
  snapshots: WeeklySnapshot[];
  logs: ActivityLog[];
  onJumpToUpdate?: (floorId: FloorId, area: AreaType, itemId: string) => void;
}

type StatusFilter = 'all' | 'zero' | 'in_progress' | 'done' | 'has_note';

export const DashboardView: React.FC<Props> = ({
  projectData,
  snapshots,
  logs,
  onJumpToUpdate,
}) => {
  const [activeArea, setActiveArea] = useState<AreaType>('phong');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const { summary, notes } = useMemo(
    () => buildSnapshotSummary(projectData),
    [projectData]
  );

  // Baseline snapshot for delta badge (previous snapshot before latest, or latest)
  const baselineSnap = useMemo(() => {
    if (snapshots.length >= 2) return snapshots[snapshots.length - 2];
    return snapshots[0] || null;
  }, [snapshots]);

  const phongAvg = useMemo(
    () => calcAreaOverallAvg(summary, 'phong'),
    [summary]
  );
  const hlAvg = useMemo(
    () => calcAreaOverallAvg(summary, 'hanh_lang'),
    [summary]
  );
  const lobbyAvg = useMemo(
    () => calcAreaOverallAvg(summary, 'lobby'),
    [summary]
  );

  const allBottlenecks = useMemo(() => {
    const list: Array<{
      floorId: FloorId;
      area: AreaType;
      itemId: string;
      itemName: string;
      note: string;
      pct: number;
    }> = [];
    for (const fid of FLOOR_ORDER) {
      for (const area of ['phong', 'hanh_lang', 'lobby'] as AreaType[]) {
        for (const item of SEED_META.items[area]) {
          const note = notes[fid]?.[area]?.[item.id];
          if (note) {
            list.push({
              floorId: fid,
              area,
              itemId: item.id,
              itemName: item.name,
              note,
              pct: summary[fid]?.[area]?.[item.id] ?? 0,
            });
          }
        }
      }
    }
    return list;
  }, [notes, summary]);

  const floorChartData = useMemo(() => {
    return FLOOR_ORDER.map((fid) => ({
      floor: `Tầng ${fid.slice(1)}`,
      Phòng: calcAreaOverallAvg(summary, 'phong', fid),
      'Hành Lang': calcAreaOverallAvg(summary, 'hanh_lang', fid),
      'Sảnh TM': calcAreaOverallAvg(summary, 'lobby', fid),
    }));
  }, [summary]);

  const filteredItems = useMemo(() => {
    return SEED_META.items[activeArea].filter((item) => {
      const avg = calcProjectAvgForItem(summary, activeArea, item.id);
      const itemNotes = FLOOR_ORDER.map(
        (fid) => notes[fid]?.[activeArea]?.[item.id]
      ).filter(Boolean);

      if (search.trim()) {
        const q = search.toLowerCase();
        const contractorMatch = FLOOR_ORDER.some((fid) =>
          (projectData[fid]?.[activeArea]?.[item.id]?.contractor || '')
            .toLowerCase()
            .includes(q)
        );
        const noteMatch = itemNotes.some((n) => n.toLowerCase().includes(q));
        if (
          !item.name.toLowerCase().includes(q) &&
          !contractorMatch &&
          !noteMatch
        ) {
          return false;
        }
      }

      if (statusFilter === 'zero') return avg === 0;
      if (statusFilter === 'done') return avg >= 100;
      if (statusFilter === 'in_progress') return avg > 0 && avg < 100;
      if (statusFilter === 'has_note') return itemNotes.length > 0;
      return true;
    });
  }, [activeArea, search, statusFilter, summary, notes, projectData]);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-1">
            <span>KHU VỰC PHÒNG</span>
            <Building2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900">
            {phongAvg}%
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
            <div
              className={`h-full rounded-full ${getProgressBarColor(phongAvg)}`}
              style={{ width: `${Math.min(100, phongAvg)}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">TB 25 hạng mục (T4–T8)</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-1">
            <span>HÀNH LANG</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900">
            {hlAvg}%
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
            <div
              className={`h-full rounded-full ${getProgressBarColor(hlAvg)}`}
              style={{ width: `${Math.min(100, hlAvg)}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">TB 10 hạng mục (Z1–Z3)</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-1">
            <span>SẢNH THANG MÁY</span>
            <CheckCircle2 className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900">
            {lobbyAvg}%
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
            <div
              className={`h-full rounded-full ${getProgressBarColor(lobbyAvg)}`}
              style={{ width: `${Math.min(100, lobbyAvg)}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">TB 10 hạng mục (L1–L3)</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-amber-200 bg-amber-50/40 shadow-xs">
          <div className="flex items-center justify-between text-amber-700 text-xs font-medium mb-1">
            <span>VƯỚNG MẮC / GHI CHÚ</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-amber-900">
            {allBottlenecks.length}
          </div>
          <p className="text-xs text-amber-700 mt-2">
            Hạng mục đang có lưu ý thi công
          </p>
        </div>
      </div>

      {/* Floor Comparison Chart */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Tiến độ trung bình theo Tầng (%)
            </h2>
            <p className="text-xs text-slate-500">
              So sánh tỷ lệ hoàn thiện giữa Khu vực Phòng, Hành Lang và Sảnh Thang Máy
            </p>
          </div>
          <button
            onClick={() => exportSummaryToExcel(projectData, baselineSnap)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất Excel (.xlsx)
          </button>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={floorChartData} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="floor" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#475569' }} />
              <Tooltip
                formatter={(v: number) => `${v}%`}
                contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
              />
              <Bar dataKey="Phòng" fill="#2563eb" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Hành Lang" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Sảnh TM" fill="#6366f1" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Main Executive Summary Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
              {(['phong', 'hanh_lang', 'lobby'] as AreaType[]).map((area) => (
                <button
                  key={area}
                  onClick={() => setActiveArea(area)}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    activeArea === area
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {AREA_LABELS[area]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm hạng mục, nhà thầu..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="inline-flex items-center gap-1.5 border border-slate-200 rounded-xl px-2.5 py-1.5 bg-slate-50">
                <Filter className="w-3.5 h-3.5 text-slate-500" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="text-xs sm:text-sm bg-transparent text-slate-700 focus:outline-none"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="in_progress">Đang thi công (1–99%)</option>
                  <option value="done">Hoàn thành (100%)</option>
                  <option value="zero">Chưa triển khai (0%)</option>
                  <option value="has_note">Có vướng mắc</option>
                </select>
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Nhấn vào ô % của bất kỳ tầng nào để mở nhanh màn hình cập nhật chi tiết phòng/zone của hạng mục đó.
          </p>
        </div>

        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
              <tr>
                <th className="py-3 px-3 w-10 text-center">STT</th>
                <th className="py-3 px-3 min-w-[200px]">Hạng mục công việc</th>
                {FLOOR_ORDER.map((fid) => (
                  <th key={fid} className="py-3 px-2 text-center w-20">
                    Tầng {fid.slice(1)}
                  </th>
                ))}
                <th className="py-3 px-3 text-center w-24 bg-slate-100/80">
                  Tổng TB
                </th>
                {baselineSnap && (
                  <th className="py-3 px-2 text-center w-24">
                    vs {baselineSnap.date.slice(5).split('-').reverse().join('/')}
                  </th>
                )}
                <th className="py-3 px-3 min-w-[180px]">Ghi chú / Vướng mắc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const totalAvg = calcProjectAvgForItem(
                  summary,
                  activeArea,
                  item.id
                );
                const prevAvg = baselineSnap
                  ? calcProjectAvgForItem(
                      baselineSnap.summary,
                      activeArea,
                      item.id
                    )
                  : null;
                const delta =
                  prevAvg !== null ? round1(totalAvg - prevAvg) : null;

                const itemNotes = FLOOR_ORDER.map((fid) => {
                  const n = notes[fid]?.[activeArea]?.[item.id];
                  return n ? { fid, text: n } : null;
                }).filter(Boolean) as Array<{ fid: FloorId; text: string }>;

                return (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-2.5 px-3 text-center font-medium text-slate-500">
                      {item.stt}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {item.name}
                    </td>
                    {FLOOR_ORDER.map((fid) => {
                      const val = summary[fid]?.[activeArea]?.[item.id] ?? 0;
                      return (
                        <td key={fid} className="py-2 px-1.5 text-center">
                          <button
                            onClick={() =>
                              onJumpToUpdate?.(fid, activeArea, item.id)
                            }
                            title={`Cập nhật ${item.name} - ${fid}`}
                            className={`w-full py-1 px-1.5 rounded-lg text-xs font-semibold border transition hover:scale-105 cursor-pointer ${getProgressColorClass(
                              val
                            )}`}
                          >
                            {val}%
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-center font-bold bg-slate-50/80 text-slate-900">
                      {totalAvg}%
                    </td>
                    {baselineSnap && (
                      <td className="py-2.5 px-2 text-center text-xs font-semibold">
                        {delta !== null && delta > 0 ? (
                          <span className="text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                            +{delta}%
                          </span>
                        ) : delta !== null && delta < 0 ? (
                          <span className="text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-md">
                            {delta}%
                          </span>
                        ) : (
                          <span className="text-slate-400">0%</span>
                        )}
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-xs text-slate-600">
                      {itemNotes.length > 0 ? (
                        <div className="space-y-1">
                          {itemNotes.map((n, idx) => (
                            <div
                              key={idx}
                              className="inline-flex items-start gap-1 text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5 mr-1"
                            >
                              <span className="font-bold">{n.fid}:</span>
                              <span>{n.text}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredItems.length === 0 && (
                <tr>
                  <td
                    colSpan={10}
                    className="py-8 text-center text-slate-400 text-sm"
                  >
                    Không tìm thấy hạng mục phù hợp bộ lọc.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom 2 columns: Bottlenecks & Live Activity Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            Tổng hợp vướng mắc hiện tại ({allBottlenecks.length})
          </h3>
          {allBottlenecks.length === 0 ? (
            <p className="text-xs text-slate-400">Chưa có vướng mắc nào được ghi nhận.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {allBottlenecks.map((b, idx) => (
                <button
                  key={idx}
                  onClick={() => onJumpToUpdate?.(b.floorId, b.area, b.itemId)}
                  className="w-full text-left p-2.5 rounded-xl border border-amber-100 bg-amber-50/50 hover:bg-amber-50 transition flex items-start justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      {b.floorId} · {AREA_LABELS[b.area]} · {b.itemName}
                    </div>
                    <div className="text-xs text-amber-800 mt-0.5">{b.note}</div>
                  </div>
                  <span className="text-xs font-bold text-slate-600 shrink-0">
                    {b.pct}%
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-blue-500" />
            Lịch sử giám sát cập nhật gần nhất
          </h3>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-400">
              Chưa có lượt cập nhật trực tuyến nào. Khi giám sát cập nhật từ điện thoại, nhật ký sẽ hiện ngay tại đây.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 text-xs flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-800">
                      {log.updatedBy}{' '}
                      <span className="font-normal text-slate-500">
                        cập nhật {log.floorId} · {log.unitLabel}
                      </span>
                    </div>
                    <div className="text-slate-600 mt-0.5">{log.itemName}</div>
                    {log.note && (
                      <div className="text-amber-700 mt-0.5">
                        Ghi chú: {log.note}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-block font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                      {log.newValue}%
                    </span>
                    <div className="text-[10px] text-slate-400 mt-1">
                      {new Date(log.createdAt).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      {new Date(log.createdAt).toLocaleDateString('vi-VN', {
                        day: '2-digit',
                        month: '2-digit',
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
