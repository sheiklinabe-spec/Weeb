import React from 'react';
import {
  LayoutDashboard,
  ShieldAlert,
  Globe2,
  Activity,
  Download,
  Sparkles,
  Settings,
  Compass,
  Cpu,
  Zap,
  Search,
  X
} from 'lucide-react';
import { ActiveView } from '../types/browser';

interface SidebarProps {
  currentView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  activeDownloadsCount: number;
  totalSavedMemoryMB: number;
  cpuUsage: number;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onSelectView,
  activeDownloadsCount,
  totalSavedMemoryMB,
  cpuUsage,
  onCloseMobile,
}) => {
  const menuItems = [
    {
      id: 'dashboard' as ActiveView,
      label: 'لوحة التحكم الرئيسية',
      icon: LayoutDashboard,
      badge: null,
    },
    {
      id: 'search' as ActiveView,
      label: 'بحث الويب المباشر',
      icon: Search,
      badge: 'Google',
      badgeColor: 'text-sky-300 bg-sky-950/60 border-sky-800/40',
    },
    {
      id: 'security' as ActiveView,
      label: 'الأمن وعزل العمليات',
      icon: ShieldAlert,
      badge: 'Site Isolation',
      badgeColor: 'text-emerald-400 bg-emerald-950/60 border-emerald-800/40',
    },
    {
      id: 'privacy' as ActiveView,
      label: 'الخصوصية وإدارة الشبكة',
      icon: Globe2,
      badge: 'DoH نشط',
      badgeColor: 'text-cyan-400 bg-cyan-950/60 border-cyan-800/40',
    },
    {
      id: 'performance' as ActiveView,
      label: 'الأداء وموارد النظام',
      icon: Activity,
      badge: `وفر ${totalSavedMemoryMB} MB`,
      badgeColor: 'text-amber-400 bg-amber-950/60 border-amber-800/40',
    },
    {
      id: 'downloads' as ActiveView,
      label: 'إدارة التحميلات المتطورة',
      icon: Download,
      badge: activeDownloadsCount > 0 ? `${activeDownloadsCount} نشط` : 'مكتمل',
      badgeColor: 'text-emerald-300 bg-emerald-900/60 border-emerald-700/50',
    },
    {
      id: 'ai' as ActiveView,
      label: 'مساعد الذكاء الاصطناعي',
      icon: Sparkles,
      badge: 'Gemini 3.5',
      badgeColor: 'text-indigo-300 bg-indigo-950/60 border-indigo-800/40',
    },
    {
      id: 'browser' as ActiveView,
      label: 'تصفح الويب والمواقع',
      icon: Compass,
      badge: null,
    },
    {
      id: 'settings' as ActiveView,
      label: 'الإعدادات والمزامنة',
      icon: Settings,
      badge: null,
    },
  ];

  return (
    <aside className="w-64 h-full bg-[#0f172a] border-r lg:border-r-0 lg:border-l border-slate-800/80 flex flex-col justify-between select-none shrink-0">
      <div className="overflow-y-auto flex-1">
        {/* User Profile Card */}
        <div className="p-4 border-b border-slate-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow-md">
                AL
              </div>
              <span className="absolute bottom-0 left-0 w-3 h-3 bg-emerald-500 border-2 border-[#0f172a] rounded-full" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-semibold text-slate-100 truncate">
                الملف الشخصي: العمل
              </h2>
              <span className="inline-block mt-0.5 text-[10px] font-mono px-2 py-0.5 bg-sky-950/70 text-sky-400 rounded-full border border-sky-800/40 truncate max-w-full">
                Alaghalab_mazanweep (PWA)
              </span>
            </div>
          </div>
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="lg:hidden p-1 text-slate-400 hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation List */}
        <nav className="p-2 space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectView(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-sky-600/20 text-sky-300 border border-sky-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 transition ${
                      isActive ? 'text-sky-400' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>

                {item.badge && (
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full border ${item.badgeColor}`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* System Hardware & Resource Indicators */}
      <div className="p-3 m-2 rounded-xl bg-slate-900/80 border border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-400">
            <Cpu className="w-3.5 h-3.5 text-sky-400" />
            حمولة المعالج:
          </span>
          <span className="font-mono text-emerald-400 font-semibold">{cpuUsage}%</span>
        </div>

        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
          <div
            className="bg-emerald-500 h-full rounded-full transition-all duration-500"
            style={{ width: `${Math.min(cpuUsage * 10, 100)}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60">
          <span className="flex items-center gap-1 text-amber-400">
            <Zap className="w-3 h-3" />
            توفير Tab Sleeping:
          </span>
          <span className="font-mono text-amber-300 font-bold">{totalSavedMemoryMB} MB</span>
        </div>
      </div>
    </aside>
  );
};
