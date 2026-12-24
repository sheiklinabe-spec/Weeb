import React from 'react';
import {
  X,
  Cpu,
  Zap,
  Moon,
  Sun,
  ShieldCheck,
  AlertOctagon,
  RefreshCw,
  Layers
} from 'lucide-react';
import { BrowserProcess } from '../types/browser';

interface ProcessManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  processes: BrowserProcess[];
  onKillProcess: (id: string) => void;
  onToggleSleepProcess: (id: string) => void;
}

export const ProcessManagerModal: React.FC<ProcessManagerModalProps> = ({
  isOpen,
  onClose,
  processes,
  onKillProcess,
  onToggleSleepProcess,
}) => {
  if (!isOpen) return null;

  const totalMemory = processes.reduce((acc, p) => acc + p.memoryMB, 0);
  const totalCpu = processes.reduce((acc, p) => acc + p.cpu, 0).toFixed(1);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="bg-[#0f172a] border border-slate-700/80 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden text-right flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-sky-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                مدير مهام المتصفح وعزل العمليات (Task Manager)
              </h3>
              <p className="text-[11px] text-slate-400">
                مراقبة استهلاك الموارد المادية وفصل مساحات الذاكرة لكل نطاق (Origin)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Global Resource Summary */}
        <div className="grid grid-cols-3 gap-3 p-3 bg-slate-950/80 border-b border-slate-800 text-xs font-mono">
          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-center">
            <span className="text-slate-400 block text-[10px]">العمليات النشطة</span>
            <span className="text-sky-400 font-bold text-sm">{processes.length}</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-center">
            <span className="text-slate-400 block text-[10px]">إجمالي المعالج</span>
            <span className="text-emerald-400 font-bold text-sm">{totalCpu}%</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-center">
            <span className="text-slate-400 block text-[10px]">إجمالي الذاكرة</span>
            <span className="text-amber-400 font-bold text-sm">{totalMemory} MB</span>
          </div>
        </div>

        {/* Processes Table */}
        <div className="flex-1 overflow-y-auto p-3">
          <table className="w-full text-xs text-slate-300">
            <thead className="text-[11px] text-slate-400 border-b border-slate-800">
              <tr>
                <th className="text-right pb-2 font-medium">اسم العملية</th>
                <th className="text-center pb-2 font-medium font-mono">PID</th>
                <th className="text-center pb-2 font-medium font-mono">CPU</th>
                <th className="text-center pb-2 font-medium font-mono">الذاكرة</th>
                <th className="text-center pb-2 font-medium">البيئة</th>
                <th className="text-left pb-2 font-medium">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {processes.map((proc) => {
                const isSleeping = proc.status === 'sleeping';
                return (
                  <tr key={proc.id} className="hover:bg-slate-800/40 transition">
                    <td className="py-2.5 text-right font-medium text-slate-100 flex items-center gap-1.5">
                      {proc.type === 'browser' ? (
                        <Cpu className="w-3.5 h-3.5 text-sky-400" />
                      ) : proc.type === 'gpu' ? (
                        <Zap className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Layers className="w-3.5 h-3.5 text-indigo-400" />
                      )}
                      <span>{proc.nameAr}</span>
                      {isSleeping && (
                        <span className="text-[10px] text-amber-400 bg-amber-950/60 px-1.5 py-0.2 rounded border border-amber-800/40">
                          Zzz خامل
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-center font-mono text-slate-400">
                      {proc.pid}
                    </td>
                    <td className="py-2.5 text-center font-mono text-emerald-400">
                      {proc.cpu}%
                    </td>
                    <td className="py-2.5 text-center font-mono text-slate-200">
                      {proc.memoryMB} MB
                    </td>
                    <td className="py-2.5 text-center">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full border ${
                          proc.sandboxed
                            ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/40'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {proc.sandboxed ? 'Sandboxed' : 'Master'}
                      </span>
                    </td>
                    <td className="py-2.5 text-left">
                      <div className="flex items-center gap-1.5 justify-end">
                        {proc.type === 'renderer' && (
                          <button
                            onClick={() => onToggleSleepProcess(proc.id)}
                            className="p-1 hover:bg-slate-800 text-amber-400 rounded transition"
                            title={isSleeping ? 'إيقاظ التبويب' : 'وضع التبويب في حالة خمول'}
                          >
                            {isSleeping ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        {proc.type !== 'browser' && (
                          <button
                            onClick={() => onKillProcess(proc.id)}
                            className="p-1 hover:bg-rose-950/80 text-rose-400 rounded transition"
                            title="إنهاء العملية"
                          >
                            <AlertOctagon className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>* التبويبات الخاملة تُفرغ ذاكرة الرام دون فقدان محتوى النموذج.</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs transition"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
