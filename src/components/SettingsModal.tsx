import React, { useState } from 'react';
import {
  X,
  Settings,
  Shield,
  Eye,
  Zap,
  Globe,
  Bell,
  HardDrive,
  RefreshCw,
  CheckCircle2
} from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  gpuEnabled: boolean;
  onToggleGpu: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  gpuEnabled,
  onToggleGpu,
}) => {
  const [httpsOnly, setHttpsOnly] = useState(true);
  const [dohEnabled, setDohEnabled] = useState(true);
  const [trackerBlocker, setTrackerBlocker] = useState(true);
  const [tabSleepingAuto, setTabSleepingAuto] = useState(true);
  const [savedToast, setSavedToast] = useState(false);

  if (!isOpen) return null;

  const handleSave = () => {
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="bg-[#0f172a] border border-slate-700/80 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-right space-y-4 p-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-sky-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                إعدادات متصفح Alaghalab_mazanweep
              </h3>
              <p className="text-[11px] text-slate-400">
                تهيئة الأمان المتقدم، عزل العمليات، وترشيد الموارد
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toggles */}
        <div className="space-y-3 text-xs">
          {/* HTTPS-Only */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <div>
                <span className="font-semibold text-slate-200 block">
                  وضع فرض الاتصال المشفر (HTTPS-Only)
                </span>
                <span className="text-[11px] text-slate-400">
                  ترقية جميع الروابط تلقائياً إلى HTTPS ومنع الاتصالات غير الآمنة
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={httpsOnly}
              onChange={(e) => setHttpsOnly(e.target.checked)}
              className="w-4 h-4 accent-sky-500 cursor-pointer"
            />
          </div>

          {/* DoH */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400" />
              <div>
                <span className="font-semibold text-slate-200 block">
                  تشفير استعلامات DNS (DoH)
                </span>
                <span className="text-[11px] text-slate-400">
                  تمرير طلبات ترجمة النطاقات داخل نفق HTTPS مشفر
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={dohEnabled}
              onChange={(e) => setDohEnabled(e.target.checked)}
              className="w-4 h-4 accent-sky-500 cursor-pointer"
            />
          </div>

          {/* Tracker Blocker */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-indigo-400" />
              <div>
                <span className="font-semibold text-slate-200 block">
                  حظر التتبع وتقسيم مخازن الكوكيز
                </span>
                <span className="text-[11px] text-slate-400">
                  منع الشركات الإعلانية من بناء ملفات تعريفية عبر النطاقات
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={trackerBlocker}
              onChange={(e) => setTrackerBlocker(e.target.checked)}
              className="w-4 h-4 accent-sky-500 cursor-pointer"
            />
          </div>

          {/* Tab Sleeping Auto */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-amber-400" />
              <div>
                <span className="font-semibold text-slate-200 block">
                  تعليق التبويبات الخاملة التلقائي (Tab Sleeping)
                </span>
                <span className="text-[11px] text-slate-400">
                  تحرير ذاكرة التبويب بعد 15 دقيقة من عدم النشاط
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={tabSleepingAuto}
              onChange={(e) => setTabSleepingAuto(e.target.checked)}
              className="w-4 h-4 accent-sky-500 cursor-pointer"
            />
          </div>

          {/* GPU Hardware Acceleration */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-400" />
              <div>
                <span className="font-semibold text-slate-200 block">
                  التسريع العتادي (WebGPU & Hardware Acceleration)
                </span>
                <span className="text-[11px] text-slate-400">
                  تفويض تركيب الطبقات وتصيير المشاهد ثلاثية الأبعاد لـ GPU
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={gpuEnabled}
              onChange={onToggleGpu}
              className="w-4 h-4 accent-sky-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
          {savedToast ? (
            <span className="text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              تم حفظ الإعدادات بنجاح
            </span>
          ) : (
            <span className="text-slate-500 text-[11px]">الإصدار: v2.5.0-ModernEngine</span>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl"
            >
              إلغاء
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-medium shadow"
            >
              حفظ وتطبيق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
