import React, { useState } from 'react';
import { 
  ArrowLeft, 
  ArrowRight, 
  RotateCw, 
  Home, 
  Lock, 
  ShieldCheck, 
  Star, 
  BookOpen, 
  Columns, 
  Cpu, 
  Puzzle, 
  Download, 
  Sparkles, 
  Settings, 
  Bell, 
  Plus, 
  X, 
  Moon,
  Search,
  Menu
} from 'lucide-react';
import { BrowserTab } from '../types/browser';

interface BrowserChromeProps {
  tabs: BrowserTab[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewTab: () => void;
  onNavigate: (urlOrQuery: string) => void;
  isSplitView: boolean;
  onToggleSplitView: () => void;
  isReaderMode: boolean;
  onToggleReaderMode: () => void;
  onOpenTaskManager: () => void;
  onOpenSecurityModal: () => void;
  onToggleDownloads: () => void;
  onToggleAI: () => void;
  onToggleSettings: () => void;
  onToggleMobileMenu?: () => void;
  onOpenSearchOverlay?: () => void;
  showDownloads: boolean;
  showAI: boolean;
  activeDownloadsCount: number;
}

export const BrowserChrome: React.FC<BrowserChromeProps> = ({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onNavigate,
  isSplitView,
  onToggleSplitView,
  isReaderMode,
  onToggleReaderMode,
  onOpenTaskManager,
  onOpenSecurityModal,
  onToggleDownloads,
  onToggleAI,
  onToggleSettings,
  onToggleMobileMenu,
  onOpenSearchOverlay,
  showDownloads,
  showAI,
  activeDownloadsCount,
}) => {
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const [urlInput, setUrlInput] = useState(activeTab?.searchQuery || activeTab?.url || 'https://alaghalab.internal/dashboard');
  const [isBookmarked, setIsBookmarked] = useState(false);

  // Keep input in sync with active tab changes
  React.useEffect(() => {
    if (activeTab) {
      setUrlInput(activeTab.tabType === 'search' && activeTab.searchQuery ? activeTab.searchQuery : activeTab.url);
    }
  }, [activeTabId, activeTab?.url, activeTab?.searchQuery, activeTab?.tabType]);

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (urlInput.trim()) {
      onNavigate(urlInput.trim());
    }
  };

  return (
    <header className="bg-[#0f172a] border-b border-slate-800/80 select-none">
      {/* Top Window Controls & Tab Bar */}
      <div className="hidden sm:flex items-center px-3 pt-2 gap-2 bg-[#090d16]/90 border-b border-slate-800/60">
        {/* Mac-style Window Controls */}
        <div className="flex items-center gap-1.5 pl-1 pr-3" title="نظام التشغيل">
          <div className="w-3 h-3 rounded-full bg-rose-500/90 hover:opacity-80 cursor-pointer shadow-sm transition" />
          <div className="w-3 h-3 rounded-full bg-amber-500/90 hover:opacity-80 cursor-pointer shadow-sm transition" />
          <div className="w-3 h-3 rounded-full bg-emerald-500/90 hover:opacity-80 cursor-pointer shadow-sm transition" />
        </div>

        {/* Browser Tabs List */}
        <div className="flex items-center gap-1.5 flex-1 overflow-x-auto no-scrollbar scroll-smooth">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`group relative flex items-center gap-2 px-3.5 py-1.5 text-xs rounded-t-lg cursor-pointer transition-all max-w-[240px] min-w-[140px] truncate ${
                  isActive
                    ? 'bg-[#0f172a] text-sky-300 font-medium shadow-sm border-t-2 border-sky-400'
                    : 'bg-slate-900/60 text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                {/* Status indicator / Sleeping icon */}
                {tab.isSleeping ? (
                  <span
                    className="flex items-center gap-1 text-[10px] text-amber-400 font-mono bg-amber-950/60 px-1 py-0.5 rounded border border-amber-800/40"
                    title={`تبويب خامل - وفر ${tab.savedMemoryMB} MB من الذاكرة`}
                  >
                    <Moon className="w-2.5 h-2.5" />
                    <span>خامل</span>
                  </span>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                )}

                <span className="truncate flex-1 text-right">{tab.title}</span>

                {/* Tab Close button */}
                {tabs.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-slate-700/60 text-slate-400 hover:text-rose-400 rounded transition"
                    title="إغلاق التبويب"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          {/* New Tab Button */}
          <button
            onClick={onNewTab}
            className="p-1 text-slate-400 hover:text-white hover:bg-slate-800/80 rounded transition"
            title="تبويب جديد"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Global Action Icons Right */}
        <div className="flex items-center gap-1 text-slate-400 pr-2">
          <button
            onClick={onToggleSettings}
            className="p-1.5 hover:text-white hover:bg-slate-800/80 rounded-md transition"
            title="إعدادات المتصفح"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            className="p-1.5 hover:text-white hover:bg-slate-800/80 rounded-md transition relative"
            title="التنبيهات والأمان"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500" />
          </button>
        </div>
      </div>

      {/* Navigation Row & Omnibox */}
      <div className="flex items-center justify-between px-2 sm:px-3 py-2 gap-1.5 sm:gap-2 bg-[#0f172a]">
        {/* Mobile Menu Button */}
        {onToggleMobileMenu && (
          <button
            onClick={onToggleMobileMenu}
            className="lg:hidden p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition shrink-0"
            title="القائمة"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        {/* Navigation Buttons */}
        <div className="hidden md:flex items-center gap-1 text-slate-300">
          <button
            onClick={() => window.history.back()}
            className="p-1.5 hover:bg-slate-800 rounded-md transition text-slate-400 hover:text-white"
            title="السابق"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => window.history.forward()}
            className="p-1.5 hover:bg-slate-800 rounded-md transition text-slate-400 hover:text-white"
            title="التالي"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => onNavigate(urlInput)}
            className="p-1.5 hover:bg-slate-800 rounded-md transition text-slate-400 hover:text-white"
            title="إعادة تحميل الصفحة"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => onNavigate('https://alaghalab.internal/dashboard')}
            className="p-1.5 hover:bg-slate-800 rounded-md transition text-slate-400 hover:text-white"
            title="الرئيسية"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        {/* Omnibox / Smart Search + Address Bar */}
        <form onSubmit={handleUrlSubmit} className="flex-1 min-w-0 max-w-3xl">
          <div className="flex items-center gap-1.5 sm:gap-2 bg-[#1e293b]/90 hover:bg-[#1e293b] focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-sky-500/50 border border-slate-700/70 rounded-xl px-2 sm:px-3 py-1.5 transition">
            {/* Lock / Security Button */}
            <button
              type="button"
              onClick={onOpenSecurityModal}
              className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 bg-emerald-950/40 px-1.5 sm:px-2 py-0.5 rounded-md border border-emerald-800/40 transition shrink-0"
              title="انقر لفحص شهادة الأمان وعزل العمليات"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="font-mono text-[11px] hidden xl:inline">آمن (Site Isolation)</span>
            </button>

            {/* URL or Search Query Input */}
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onFocus={(e) => {
                if (onOpenSearchOverlay) {
                  e.currentTarget.blur();
                  onOpenSearchOverlay();
                } else {
                  e.currentTarget.select();
                }
              }}
              onClick={() => {
                if (onOpenSearchOverlay) onOpenSearchOverlay();
              }}
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-slate-100 placeholder-slate-400 outline-none px-1 text-right cursor-pointer"
              dir="auto"
              placeholder="ابحث في Google أو اكتب عنوان URL"
              readOnly={Boolean(onOpenSearchOverlay)}
            />

            {/* Submit Search Button */}
            <button
              type="submit"
              className="px-2 sm:px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 transition"
              title="بحث مباشر في الويب أو انتقال للرابط"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">بحث</span>
            </button>

            {/* In-Omnibox Tools */}
            <div className="hidden sm:flex items-center gap-0.5 text-slate-400 shrink-0">
              <button
                type="button"
                onClick={onToggleReaderMode}
                className={`p-1 rounded transition ${
                  isReaderMode ? 'text-amber-400 bg-amber-950/60' : 'hover:text-slate-200 hover:bg-slate-800'
                }`}
                title="وضع القراءة الخالي من المشتتات"
              >
                <BookOpen className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsBookmarked(!isBookmarked)}
                className={`p-1 rounded transition ${
                  isBookmarked ? 'text-amber-400 fill-amber-400' : 'hover:text-slate-200 hover:bg-slate-800'
                }`}
                title="إضافة إلى الإشارات المرجعية"
              >
                <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-amber-400 text-amber-400' : ''}`} />
              </button>
            </div>
          </div>
        </form>

        {/* Right Toolbar Features */}
        <div className="hidden lg:flex items-center gap-1.5 shrink-0">
          {/* Split View Toggle */}
          <button
            onClick={onToggleSplitView}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border transition ${
              isSplitView
                ? 'bg-sky-950/80 text-sky-400 border-sky-700/60'
                : 'text-slate-300 border-slate-700/60 hover:bg-slate-800'
            }`}
            title="العرض المنقسم (Split View)"
          >
            <Columns className="w-3.5 h-3.5" />
            <span className="hidden xl:inline font-medium">عرض منقسم</span>
          </button>

          {/* Task Manager / Process Monitor */}
          <button
            onClick={onOpenTaskManager}
            className="flex items-center gap-1 px-2.5 py-1 text-xs text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 rounded-lg border border-slate-700/60 transition"
            title="مدير مهام المتصفح وعزل العمليات (Task Manager)"
          >
            <Cpu className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden xl:inline font-medium">العمليات</span>
          </button>

          {/* Download Manager Drawer Button */}
          <button
            onClick={onToggleDownloads}
            className={`relative p-1.5 rounded-lg border transition ${
              showDownloads
                ? 'bg-emerald-950/80 text-emerald-400 border-emerald-700/60'
                : 'text-slate-300 border-slate-700/60 hover:bg-slate-800'
            }`}
            title="مدير التحميلات"
          >
            <Download className="w-4 h-4" />
            {activeDownloadsCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-emerald-500 text-black text-[10px] font-bold px-1 rounded-full">
                {activeDownloadsCount}
              </span>
            )}
          </button>

          {/* AI Assistant Drawer Button */}
          <button
            onClick={onToggleAI}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border transition shadow-sm ${
              showAI
                ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white border-transparent shadow-indigo-500/20'
                : 'bg-indigo-950/60 text-indigo-300 border-indigo-800/60 hover:bg-indigo-900/60'
            }`}
            title="مساعد الذكاء الاصطناعي"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>المساعد</span>
          </button>
        </div>

        {/* Mobile settings button */}
        <button
          onClick={onToggleSettings}
          className="lg:hidden p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition shrink-0"
          title="إعدادات المتصفح"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
