import React, { useState } from 'react';
import {
  Lock,
  Zap,
  Activity,
  Wifi,
  WifiOff,
  Download,
  Smartphone,
  CheckCircle2,
  X
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface StatusBarProps {
  totalSavedMemoryMB: number;
  gpuEnabled: boolean;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  totalSavedMemoryMB,
  gpuEnabled,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showInstallSuccess, setShowInstallSuccess] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setShowInstallSuccess(true);
        setTimeout(() => setShowInstallSuccess(false), 3000);
      }
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <footer className="h-8 bg-[#090d16] border-t border-slate-800/80 px-3 flex items-center justify-between gap-2 text-[11px] text-slate-400 select-none font-mono shrink-0 overflow-hidden">
        {/* Right side items in RTL */}
        <div className="flex items-center gap-3 min-w-0 overflow-hidden whitespace-nowrap">
          <div className="flex items-center gap-1.5 text-slate-300 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
            <span className="font-sans font-medium text-slate-200 truncate">
              Alaghalab
            </span>
          </div>

          <div className="flex items-center gap-1 text-emerald-400 shrink-0">
            <Lock className="w-3 h-3" />
            <span className="hidden sm:inline">حالة الويب: </span>
            <span>HTTPS</span>
          </div>

          <div className="hidden md:flex items-center gap-1 text-amber-300 shrink-0">
            <Activity className="w-3 h-3" />
            <span>
              توفير {totalSavedMemoryMB} MB
            </span>
          </div>

          {gpuEnabled && (
            <div className="hidden lg:flex items-center gap-1 text-cyan-400 shrink-0">
              <Zap className="w-3 h-3" />
              <span>WebGPU مفعل</span>
            </div>
          )}

          <div className="hidden xl:flex items-center gap-1 text-indigo-300 shrink-0">
            {isOnline ? (
              <>
                <Wifi className="w-3 h-3 text-emerald-400" />
                <span>PWA جاهز بدون اتصال</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3 h-3 text-amber-400 animate-pulse" />
                <span className="text-amber-400">وضع غير متصل</span>
              </>
            )}
          </div>
        </div>

        {/* Left side: PWA Install Button */}
        <div className="flex items-center gap-2 shrink-0">
          {showInstallSuccess && (
            <span className="text-emerald-400 flex items-center gap-1 text-[11px] whitespace-nowrap">
              <CheckCircle2 className="w-3 h-3" />
              تم التثبيت
            </span>
          )}

          {!isInstalled && (
            <button
              onClick={handleInstallClick}
              className="flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-sky-600/30 hover:bg-sky-600/50 text-sky-300 hover:text-white border border-sky-500/40 transition font-sans text-[11px] whitespace-nowrap"
              title="تثبيت متصفح Alaghalab كتطبيق ويب تقدمي (PWA)"
            >
              <Download className="w-3 h-3" />
              <span>تثبيت PWA</span>
            </button>
          )}

          {isInstalled && (
            <span className="text-emerald-400/80 font-sans text-[10px] flex items-center gap-1 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/40 whitespace-nowrap">
              <CheckCircle2 className="w-3 h-3" />
              <span>مثبت</span>
            </span>
          )}
        </div>
      </footer>

      {/* iOS Safari Install Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0f172a] border border-slate-700 rounded-2xl w-full max-w-sm p-5 shadow-2xl text-right space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-sky-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  تثبيت على أجهزة iPhone / iPad
                </h3>
              </div>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="text-xs text-slate-300 space-y-2 list-decimal list-inside pr-1 leading-relaxed">
              <li>
                اضغط على زر <strong className="text-sky-400">مشاركة (Share)</strong> في شريط متصفح Safari.
              </li>
              <li>مرر للأسفل واضغط على <strong className="text-sky-400">إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong>.</li>
              <li>اضغط على <strong className="text-sky-400">إضافة (Add)</strong> بالأعلى لتثبيت التطبيق على هاتفك.</li>
            </ol>

            <button
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition"
            >
              فهمت ذلك
            </button>
          </div>
        </div>
      )}
    </>
  );
};
