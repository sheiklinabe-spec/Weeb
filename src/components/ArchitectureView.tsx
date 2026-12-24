import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Columns,
  Activity,
  Cpu,
  Layers,
  ArrowDown,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Globe,
  KeyRound,
  EyeOff,
  Maximize2,
  Sparkles
} from 'lucide-react';
import { BrowserProcess } from '../types/browser';

interface ArchitectureViewProps {
  processes: BrowserProcess[];
  onTriggerTabSleeping: () => void;
  onOpenSplitView: () => void;
  onRunSecurityAudit: () => void;
  onOpenTaskManager: () => void;
}

export const ArchitectureView: React.FC<ArchitectureViewProps> = ({
  processes,
  onTriggerTabSleeping,
  onOpenSplitView,
  onRunSecurityAudit,
  onOpenTaskManager,
}) => {
  const [selectedProcess, setSelectedProcess] = useState<BrowserProcess | null>(null);
  const [showSecurityToast, setShowSecurityToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const browserProc = processes.find((p) => p.type === 'browser');
  const networkProc = processes.find((p) => p.type === 'network');
  const gpuProc = processes.find((p) => p.type === 'gpu');
  const rendererProcs = processes.filter((p) => p.type === 'renderer');

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setShowSecurityToast(true);
    setTimeout(() => setShowSecurityToast(false), 4000);
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 text-right select-none">
      {/* Toast Notification */}
      {showSecurityToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-emerald-950/90 border border-emerald-500 text-emerald-200 px-4 py-2 rounded-xl shadow-2xl flex items-center gap-2 text-xs animate-bounce">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Title Banner */}
      <div className="text-center space-y-1">
        <h1 className="text-lg md:text-xl font-black text-slate-100 flex items-center justify-center gap-2">
          <span>متصفح Alaghalab_mazanweep - بيئة الويب الحديثة</span>
        </h1>
        <p className="text-xs text-sky-400/90 font-medium">
          الخصائص المعمارية والوظيفية لمتصفح الويب الحديث متعدد العمليات
        </p>
      </div>

      {/* Interactive Process Tree Architecture Diagram */}
      <div className="p-4 md:p-5 rounded-2xl bg-[#0f172a]/80 border border-slate-800/90 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400" />
            <h2 className="text-xs md:text-sm font-bold text-slate-200">
              بنية متعددة العمليات (Multi-Process Architecture)
            </h2>
          </div>
          <button
            onClick={onOpenTaskManager}
            className="text-[11px] text-sky-400 hover:text-sky-300 font-medium flex items-center gap-1 transition"
          >
            <span>عرض مدير المهام الكامل</span>
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>

        {/* Tree Visual Flow */}
        <div className="flex flex-col items-center gap-4 py-2">
          {/* Level 1: Root Browser Process */}
          <div
            onClick={() => setSelectedProcess(browserProc || null)}
            className="w-full max-w-xs p-3 rounded-xl bg-gradient-to-r from-sky-900/60 to-blue-900/60 border border-sky-600/50 hover:border-sky-400 cursor-pointer shadow-lg transition transform hover:-translate-y-0.5 text-center group"
          >
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-sky-200 group-hover:text-white">
              <Cpu className="w-4 h-4 text-sky-400" />
              <span>عملية المتصفح الرئيسية (Browser Process)</span>
            </div>
            <div className="flex items-center justify-center gap-2 text-[10px] text-sky-300/80 mt-1 font-mono">
              <span>PID: {browserProc?.pid || 1042}</span>
              <span>•</span>
              <span>الذاكرة: {browserProc?.memoryMB || 184} MB</span>
              <span>•</span>
              <span className="text-emerald-400">Master Privilege</span>
            </div>
          </div>

          {/* Directed Connector Lines */}
          <div className="w-full max-w-xl flex justify-around text-slate-600 px-6">
            <div className="flex flex-col items-center">
              <div className="w-px h-6 bg-slate-700" />
              <ArrowDown className="w-3.5 h-3.5 text-sky-500" />
            </div>
            <div className="flex flex-col items-center">
              <div className="w-px h-6 bg-slate-700" />
              <ArrowDown className="w-indigo-500 w-3.5 h-3.5" />
            </div>
            <div className="flex flex-col items-center">
              <div className="w-px h-6 bg-slate-700" />
              <ArrowDown className="w-emerald-500 w-3.5 h-3.5" />
            </div>
          </div>

          {/* Level 2: Sandboxed Child Processes */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full max-w-3xl">
            {/* Box 1: Sandboxed Renderers */}
            <div
              onClick={() => setSelectedProcess(rendererProcs[0] || null)}
              className="p-3 rounded-xl bg-slate-900/90 border border-sky-800/40 hover:border-sky-500/80 cursor-pointer transition shadow text-center group"
            >
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-200 group-hover:text-sky-300">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                <span>عمليات التصيير المعزولة</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-1 font-mono">
                (Sandboxed Renderers)
              </p>
              <div className="mt-2 text-[10px] bg-slate-950/80 rounded px-2 py-0.5 text-emerald-400 inline-block border border-emerald-900/40">
                عزل تام للنطاقات Origin Isolation
              </div>
            </div>

            {/* Box 2: Network Process */}
            <div
              onClick={() => setSelectedProcess(networkProc || null)}
              className="p-3 rounded-xl bg-slate-900/90 border border-indigo-800/40 hover:border-indigo-500/80 cursor-pointer transition shadow text-center group"
            >
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-200 group-hover:text-indigo-300">
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                <span>عملية الشبكة والاتصالات</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-1 font-mono">
                (Network Process)
              </p>
              <div className="mt-2 text-[10px] bg-slate-950/80 rounded px-2 py-0.5 text-cyan-400 inline-block border border-cyan-900/40">
                DNS over HTTPS + CORS Enforcement
              </div>
            </div>

            {/* Box 3: GPU Process */}
            <div
              onClick={() => setSelectedProcess(gpuProc || null)}
              className="p-3 rounded-xl bg-slate-900/90 border border-emerald-800/40 hover:border-emerald-500/80 cursor-pointer transition shadow text-center group"
            >
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-200 group-hover:text-emerald-300">
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                <span>عملية معالجة الرسوميات</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-1 font-mono">
                (GPU Process)
              </p>
              <div className="mt-2 text-[10px] bg-slate-950/80 rounded px-2 py-0.5 text-amber-400 inline-block border border-amber-900/40">
                WebGPU + Hardware Composition
              </div>
            </div>
          </div>
        </div>

        {/* Process Inspector Detail if clicked */}
        {selectedProcess && (
          <div className="p-3 rounded-xl bg-slate-950 border border-sky-800/60 text-xs text-slate-300 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-sky-300 border-b border-slate-800 pb-1">
              <span>تفاصيل العملية المحددة: {selectedProcess.nameAr}</span>
              <button
                onClick={() => setSelectedProcess(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 font-mono text-[11px] pt-1">
              <div>معرف العملية (PID): {selectedProcess.pid}</div>
              <div>استهلاك المعالج: {selectedProcess.cpu}%</div>
              <div>استهلاك الذاكرة: {selectedProcess.memoryMB} MB</div>
              <div>
                حالة البيئة: {selectedProcess.sandboxed ? 'محمية (Sandbox)' : 'رئيسية'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* The 4 Architectural Pillar Cards matching the user mockup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card 1: الأمن والسيبرانية وعزل المواقع */}
        <div className="p-4 rounded-2xl bg-[#0f172a]/90 border border-slate-800/90 hover:border-sky-500/40 transition shadow-lg space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-950 text-sky-400 border border-sky-800/40">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                الأمن والسيبرانية وعزل المواقع (Site Isolation)
              </h3>
              <p className="text-[11px] text-slate-400">
                حماية استباقية وعزل العمليات في بيئات Sandboxed
              </p>
            </div>
          </div>

          <ul className="space-y-1.5 text-xs text-slate-300 pr-2">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>عزل النطاقات (Sandbox) | فحص استباقي للروابط</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>فرض HTTPS-Only وترقية الاتصالات غير المشفرة</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>مفاتيح المرور Passkeys (معايير WebAuthn / FIDO2)</span>
            </li>
          </ul>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
            <span className="text-[11px] font-mono text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/40">
              حماية Spectre/Meltdown نشطة
            </span>
            <button
              onClick={() => {
                onRunSecurityAudit();
                triggerToast('تم إجراء الفحص الأمني الاستباقي: جميع المواقع معزولة تماماً');
              }}
              className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow transition"
            >
              فحص الأمان
            </button>
          </div>
        </div>

        {/* Card 2: الخصوصية وضبط التدفقات */}
        <div className="p-4 rounded-2xl bg-[#0f172a]/90 border border-slate-800/90 hover:border-cyan-500/40 transition shadow-lg space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-950 text-cyan-400 border border-cyan-800/40">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                الخصوصية وضبط التدفقات الشبكية
              </h3>
              <p className="text-[11px] text-slate-400">
                حظر التتبع وتقسيم مخازن الكوكيز وتشفير الاستعلامات
              </p>
            </div>
          </div>

          <ul className="space-y-1.5 text-xs text-slate-300 pr-2">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              <span>حظر التتبع عبر المواقع (Cross-Site Tracking)</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              <span>تقسيم حالة التخزين وملفات الارتباط (State Partitioning)</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              <span>تشفير استعلامات النطاق (DNS over HTTPS - DoH)</span>
            </li>
          </ul>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
            <span className="text-[11px] font-mono text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/40">
              حظر 142 متتبعاً بالجلسة
            </span>
            <button
              onClick={() => triggerToast('جدار حماية الخصوصية نشط: تم حجب ملفات التتبع والـ Fingerprinting')}
              className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold shadow transition"
            >
              فحص الحماية
            </button>
          </div>
        </div>

        {/* Card 3: مساحات العمل والعرض المنقسم */}
        <div className="p-4 rounded-2xl bg-[#0f172a]/90 border border-slate-800/90 hover:border-indigo-500/40 transition shadow-lg space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-950 text-indigo-400 border border-indigo-800/40">
              <Columns className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                مساحات العمل والعرض المنقسم (Split View)
              </h3>
              <p className="text-[11px] text-slate-400">
                تصيير وثيقتين متجاورتين وتخطيط عمودي ذكي
              </p>
            </div>
          </div>

          <ul className="space-y-1.5 text-xs text-slate-300 pr-2">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              <span>مجموعات تبويبات ذكية تفصل مهام العمل والبحث</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              <span>عرض منقسم (Split View) للمقارنة وتدوين الملاحظات</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              <span>تخطيط عمودي للتبويبات يدعم الشاشات العريضة</span>
            </li>
          </ul>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
            <span className="text-[11px] font-mono text-indigo-400 bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-800/40">
              وضع الإنتاجية المتعدد
            </span>
            <button
              onClick={onOpenSplitView}
              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow transition"
            >
              تشغيل العرض المنقسم
            </button>
          </div>
        </div>

        {/* Card 4: الأداء وإدارة الموارد */}
        <div className="p-4 rounded-2xl bg-[#0f172a]/90 border border-slate-800/90 hover:border-amber-500/40 transition shadow-lg space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-950 text-amber-400 border border-amber-800/40">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                الأداء وإدارة موارد النظام
              </h3>
              <p className="text-[11px] text-slate-400">
                تحرير ذاكرة التبويبات وتسريع عتادي WebGPU
              </p>
            </div>
          </div>

          <ul className="space-y-1.5 text-xs text-slate-300 pr-2">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span>تعليق التبويبات الخاملة (Tab Sleeping) - توفير 1.4 GB</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span>تسريع عتادي GPU لفك ترميز الوسائط وتصيير الطبقات</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span>دعم أصيل لتقنيات WebAssembly و WebGPU فائقة السرعة</span>
            </li>
          </ul>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
            <span className="text-[11px] font-mono text-amber-400 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-800/40">
              توفير 1.4 GB RAM
            </span>
            <button
              onClick={() => {
                onTriggerTabSleeping();
                triggerToast('تم تعليق التبويبات الخاملة بنجاح وتوفير 1.4 GB من ذاكرة الرام!');
              }}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold shadow transition"
            >
              تعليق التبويبات الآن
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
