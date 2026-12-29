import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  Check,
  ClipboardEdit,
  Cloud,
  CloudOff,
  Copy,
  HardHat,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import {
  ensureSeeded,
  getGoogleSheetApiUrl,
  isGoogleSheetConnected,
  setGoogleSheetApiUrl,
  subscribeActivityLogs,
  subscribeFloors,
  subscribeSnapshots,
  syncFromGoogleSheet,
} from './services/dataService';
import {
  ActivityLog,
  AreaType,
  FloorId,
  ProjectData,
  WeeklySnapshot,
} from './types';
import {
  getInitialProjectData,
  getInitialSnapshots,
} from './utils/calculations';
import { DashboardView } from './components/DashboardView';
import { SupervisorUpdateView } from './components/SupervisorUpdateView';
import { WeeklyCompareView } from './components/WeeklyCompareView';

type Tab = 'dashboard' | 'update' | 'compare';

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [projectData, setProjectData] = useState<ProjectData>(
    getInitialProjectData
  );
  const [snapshots, setSnapshots] = useState<WeeklySnapshot[]>(
    getInitialSnapshots
  );
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [connected, setConnected] = useState<boolean>(isGoogleSheetConnected);
  const [syncing, setSyncing] = useState(false);

  // Google Sheet connection modal
  const [showConfig, setShowConfig] = useState(false);
  const [apiInput, setApiInput] = useState<string>(getGoogleSheetApiUrl);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  // Target selection when jumping from Dashboard -> Supervisor Update
  const [jumpTarget, setJumpTarget] = useState<{
    floorId: FloorId;
    area: AreaType;
    itemId: string;
  }>({ floorId: 'T8', area: 'phong', itemId: '1' });

  useEffect(() => {
    let unsubFloors: (() => void) | undefined;
    let unsubSnaps: (() => void) | undefined;
    let unsubLogs: (() => void) | undefined;

    ensureSeeded().then(() => {
      unsubFloors = subscribeFloors((d) => setProjectData(d));
      unsubSnaps = subscribeSnapshots((s) => setSnapshots(s));
      unsubLogs = subscribeActivityLogs((l) => setLogs(l));
    });

    return () => {
      unsubFloors?.();
      unsubSnaps?.();
      unsubLogs?.();
    };
  }, []);

  const handleManualSync = async () => {
    setSyncing(true);
    await syncFromGoogleSheet();
    setSyncing(false);
  };

  const handleSaveApiUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setGoogleSheetApiUrl(apiInput);
    setConnected(isGoogleSheetConnected());
    setShowConfig(false);
    if (apiInput.trim()) {
      setSyncing(true);
      await syncFromGoogleSheet();
      setSyncing(false);
    }
  };

  const handleCopyShareLink = () => {
    const api = getGoogleSheetApiUrl();
    const base = `${window.location.origin}${window.location.pathname}`;
    const fullUrl = api ? `${base}?api=${encodeURIComponent(api)}` : base;
    navigator.clipboard.writeText(fullUrl);
    setCopiedShareLink(true);
    setTimeout(() => setCopiedShareLink(false), 2500);
  };

  const handleJumpToUpdate = (
    floorId: FloorId,
    area: AreaType,
    itemId: string
  ) => {
    setJumpTarget({ floorId, area, itemId });
    setTab('update');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
              <HardHat className="w-5 h-5 text-white" />
            </div>
            <div className="truncate">
              <h1 className="text-sm sm:text-base font-bold leading-tight truncate">
                Tiến độ Thi công (Tầng 4 – Tầng 8)
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Đồng bộ dữ liệu Google Sheets · Cập nhật trực tuyến trên điện thoại
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {connected ? (
              <button
                onClick={handleManualSync}
                title="Đồng bộ ngay với Google Sheet"
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-full hover:bg-emerald-500/30 transition cursor-pointer"
              >
                {syncing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Cloud className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Google Sheet Live</span>
                <span className="sm:hidden">Live</span>
              </button>
            ) : (
              <button
                onClick={() => setShowConfig(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2.5 py-1 rounded-full hover:bg-amber-500/30 transition cursor-pointer"
              >
                <CloudOff className="w-3.5 h-3.5" />
                <span>Kết nối Sheet</span>
              </button>
            )}
            <button
              onClick={() => setShowConfig(true)}
              title="Cài đặt kết nối Google Sheet"
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-slate-800/90 border-t border-slate-700/80">
          <div className="max-w-7xl mx-auto px-2 sm:px-6 grid grid-cols-3 sm:flex gap-1 py-1.5">
            <button
              onClick={() => setTab('dashboard')}
              className={`flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                tab === 'dashboard'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-700/70'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Tổng hợp (Sếp)</span>
            </button>
            <button
              onClick={() => setTab('update')}
              className={`flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                tab === 'update'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-700/70'
              }`}
            >
              <ClipboardEdit className="w-4 h-4" />
              <span>Cập nhật (Giám sát)</span>
            </button>
            <button
              onClick={() => setTab('compare')}
              className={`flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                tab === 'compare'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-700/70'
              }`}
            >
              <CalendarRange className="w-4 h-4" />
              <span>So sánh Tuần</span>
            </button>
          </div>
        </div>
      </header>

      {/* Google Sheet Connection Modal */}
      {showConfig && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Kết nối dữ liệu Google Sheets
              </h2>
              <button
                onClick={() => setShowConfig(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Dán đường link <strong>Google Apps Script Web App URL</strong> (kết thúc bằng <code>/exec</code>) để mọi cập nhật từ điện thoại giám sát tự động đồng bộ vào Google Sheet và hiển thị tức thì cho Sếp.
            </p>
            <form onSubmit={handleSaveApiUrl} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Google Apps Script Web App URL
                </label>
                <input
                  type="url"
                  value={apiInput}
                  onChange={(e) => setApiInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
                >
                  Lưu & Đồng bộ ngay
                </button>
                {connected && (
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="inline-flex items-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer"
                  >
                    {copiedShareLink ? (
                      <>
                        <Check className="w-4 h-4" /> Đã copy link!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" /> Copy link gửi GS
                      </>
                    )}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5">
        {tab === 'dashboard' && (
          <DashboardView
            projectData={projectData}
            snapshots={snapshots}
            logs={logs}
            onJumpToUpdate={handleJumpToUpdate}
          />
        )}
        {tab === 'update' && (
          <SupervisorUpdateView
            projectData={projectData}
            initialFloor={jumpTarget.floorId}
            initialArea={jumpTarget.area}
            initialItemId={jumpTarget.itemId}
          />
        )}
        {tab === 'compare' && (
          <WeeklyCompareView projectData={projectData} snapshots={snapshots} />
        )}
      </main>
    </div>
  );
}
