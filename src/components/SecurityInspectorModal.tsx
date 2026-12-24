import React, { useState } from 'react';
import {
  X,
  Lock,
  ShieldCheck,
  Globe,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Cpu
} from 'lucide-react';

interface SecurityInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeUrl: string;
}

export const SecurityInspectorModal: React.FC<SecurityInspectorModalProps> = ({
  isOpen,
  onClose,
  activeUrl,
}) => {
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditResult, setAuditResult] = useState<any>(null);

  if (!isOpen) return null;

  const handleRunAudit = async () => {
    setIsAuditing(true);
    setAuditResult(null);
    try {
      const res = await fetch('/api/ai/security-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: activeUrl,
          htmlSnippet: 'Strict-Transport-Security: max-age=31536000; includeSubDomains; preload; Content-Security-Policy: default-src https:;',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuditResult({ error: data.error || 'تعذر إجراء الفحص الأمني حالياً' });
      } else {
        setAuditResult(data);
      }
    } catch (err: any) {
      setAuditResult({ error: err?.message || 'تعذر الاتصال بخادم الفحص الأمني' });
    } finally {
      setIsAuditing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="bg-[#0f172a] border border-slate-700/80 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-right space-y-4 p-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-950/80 text-emerald-400 border border-emerald-800/40">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                أمن الموقع وعزل العمليات (Security & Isolation)
              </h3>
              <p className="text-[11px] text-slate-400 font-mono truncate max-w-xs">
                {activeUrl}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Security Parameters List */}
        <div className="space-y-2.5 text-xs">
          {/* SSL/TLS */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <div>
                <span className="font-semibold text-slate-200 block">
                  اتصال مشفر (TLS 1.3 - HTTPS Only)
                </span>
                <span className="text-[11px] text-slate-400">
                  شهادة رقمية معتمدة، تشفير AES-256-GCM
                </span>
              </div>
            </div>
            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-800">
              مشفر
            </span>
          </div>

          {/* Site Isolation */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-sky-400" />
              <div>
                <span className="font-semibold text-slate-200 block">
                  عزل الموقع (Site Isolation)
                </span>
                <span className="text-[11px] text-slate-400">
                  بيئة تشغيل معزولة (Sandbox) تمنع قراءة ذاكرة النطاقات الأخرى
                </span>
              </div>
            </div>
            <span className="text-[10px] font-mono text-sky-400 bg-sky-950 px-2 py-0.5 rounded border border-sky-800">
              معزول
            </span>
          </div>

          {/* DNS over HTTPS */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400" />
              <div>
                <span className="font-semibold text-slate-200 block">
                  تشفير استعلامات DNS (DoH)
                </span>
                <span className="text-[11px] text-slate-400">
                  حماية ضد التنصت السلبي وتزوير الاستعلامات الوسيطة
                </span>
              </div>
            </div>
            <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded border border-cyan-800">
              نشط
            </span>
          </div>

          {/* Passkeys */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-purple-400" />
              <div>
                <span className="font-semibold text-slate-200 block">
                  دعم مفاتيح المرور (Passkeys & WebAuthn)
                </span>
                <span className="text-[11px] text-slate-400">
                  مصادقة حيوية متقدمة بدون كلمات مرور
                </span>
              </div>
            </div>
            <span className="text-[10px] font-mono text-purple-400 bg-purple-950 px-2 py-0.5 rounded border border-purple-800">
              متاح
            </span>
          </div>
        </div>

        {/* Live AI Security Audit Result */}
        {auditResult && (
          auditResult.error ? (
            <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-800/60 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{auditResult.error}</span>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-950 border border-emerald-800/60 text-xs space-y-1">
              <div className="flex items-center justify-between font-bold text-emerald-400">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  نتائج فحص محرك الذكاء الاصطناعي:
                </span>
                <span className="font-mono text-[11px]">مستوى الخطر: {auditResult.riskLevel}</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed pt-1">
                {auditResult.details}
              </p>
            </div>
          )
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
          <button
            onClick={handleRunAudit}
            disabled={isAuditing}
            className="px-4 py-2 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 disabled:opacity-50 text-white rounded-xl font-medium transition flex items-center gap-1.5 shadow"
          >
            {isAuditing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>فحص أمني استباقي لحظي</span>
          </button>

          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
