import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  ArrowRight,
  ArrowUpLeft,
  Clock,
  Mic,
  MicOff,
  Camera,
  X,
  Copy,
  Check,
  Share2,
  Pencil,
  Globe,
  Trash2,
  Loader2,
  Sparkles,
  BookOpen,
  Code2,
} from 'lucide-react';

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  initialValue?: string;
  activeTabTitle: string;
  activeTabUrl: string;
  searchHistory: string[];
  onSubmitSearch: (urlOrQuery: string) => void;
  onRemoveHistoryItem: (query: string) => void;
  onClearHistory: () => void;
}

interface QuickShortcut {
  id: string;
  label: string;
  url: string;
  colorClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

const QUICK_SHORTCUTS: QuickShortcut[] = [
  {
    id: 'bing',
    label: 'Bing',
    url: 'https://www.bing.com',
    colorClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    icon: Search,
  },
  {
    id: 'yandex',
    label: 'Yandex',
    url: 'https://yandex.com',
    colorClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    icon: Globe,
  },
  {
    id: 'wikipedia',
    label: 'ويكيبيديا',
    url: 'https://ar.wikipedia.org',
    colorClass: 'bg-slate-600/30 text-slate-200 border-slate-500/40',
    icon: BookOpen,
  },
  {
    id: 'google',
    label: 'Google',
    url: 'https://www.google.com',
    colorClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    icon: Globe,
  },
  {
    id: 'gemini',
    label: 'Gemini',
    url: 'https://gemini.google.com',
    colorClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    icon: Sparkles,
  },
  {
    id: 'github',
    label: 'GitHub',
    url: 'https://github.com',
    colorClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    icon: Code2,
  },
];

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  isOpen,
  onClose,
  initialValue = '',
  activeTabTitle,
  activeTabUrl,
  searchHistory,
  onSubmitSearch,
  onRemoveHistoryItem,
  onClearHistory,
}) => {
  const [query, setQuery] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  // Sync & focus when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSuggestions([]);
      setStatusNotice(null);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
    } else if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }
  }, [isOpen]);

  // Escape key closes overlay
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Debounced live Google Autocomplete fetch
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setIsLoadingSuggestions(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsLoadingSuggestions(true);
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        }
      } catch {
        // ignore aborted or failed fetches
      } finally {
        setIsLoadingSuggestions(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    onSubmitSearch(trimmed);
    onClose();
  };

  const handleSelectItem = (value: string) => {
    onSubmitSearch(value);
    onClose();
  };

  const handleFillItem = (value: string) => {
    setQuery(value);
    inputRef.current?.focus();
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(activeTabUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setStatusNotice('تعذر نسخ الرابط تلقائياً');
      setTimeout(() => setStatusNotice(null), 2000);
    }
  };

  const handleShareUrl = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: activeTabTitle, url: activeTabUrl });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyUrl();
    setShareToast('تم نسخ الرابط للمشاركة');
    setTimeout(() => setShareToast(null), 2000);
  };

  // Real Voice Search using Web Speech API (Arabic + fallback notice)
  const handleToggleVoiceSearch = () => {
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setStatusNotice('البحث الصوتي المباشر غير مدعوم في هذا المتصفح — يمكنك استخدام الميكروفون في المساعد الذكي.');
      setTimeout(() => setStatusNotice(null), 3500);
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'ar-SA';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      recognition.onstart = () => {
        setIsListening(true);
        setStatusNotice('تحدث الآن للبحث بالصوت...');
      };

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setQuery(transcript);
        if (event.results[event.results.length - 1]?.isFinal && transcript.trim()) {
          setIsListening(false);
          setStatusNotice(null);
          onSubmitSearch(transcript.trim());
          onClose();
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        setStatusNotice('تعذر التعرف على الصوت. تأكد من منح إذن الميكروفون.');
        setTimeout(() => setStatusNotice(null), 3000);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
      setStatusNotice('تعذر تشغيل البحث الصوتي حالياً.');
      setTimeout(() => setStatusNotice(null), 3000);
    }
  };

  // Visual / Image Search using Gemini vision identification
  const handleImageSearchFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setIsAnalyzingImage(true);
    setStatusNotice('جارٍ تحليل الصورة واستخراج عبارة البحث...');
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const res = await fetch('/api/ai/vision-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageData: reader.result,
            mimeType: file.type || 'image/jpeg',
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.query) {
          throw new Error(data.error || 'تعذر تحليل الصورة');
        }
        setStatusNotice(null);
        onSubmitSearch(data.query);
        onClose();
      } catch (err: any) {
        setStatusNotice(err?.message || 'تعذر البحث بالصورة حالياً');
        setTimeout(() => setStatusNotice(null), 3500);
      } finally {
        setIsAnalyzingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const trimmedQuery = query.trim();
  const displayDomain = (() => {
    try {
      return new URL(activeTabUrl).hostname.replace(/^www\./, '');
    } catch {
      return activeTabUrl;
    }
  })();

  const matchingHistory = trimmedQuery
    ? searchHistory.filter((item) => item.toLowerCase().includes(trimmedQuery.toLowerCase()))
    : searchHistory;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#090d16]/95 backdrop-blur-md flex flex-col text-right animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="نافذة بحث الويب المباشر"
    >
      {/* Top Omnibox Search Header */}
      <div className="bg-[#0f172a] border-b border-slate-800/90 px-2.5 sm:px-4 py-2.5 shrink-0">
        <form
          onSubmit={handleSubmit}
          className="max-w-3xl mx-auto flex items-center gap-2"
        >
          {/* Close / Back Button */}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-slate-800 transition shrink-0"
            title="إغلاق البحث"
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          {/* Realistic Pill Search Input */}
          <div className="flex-1 min-w-0 flex items-center gap-2 bg-[#1e293b] border border-sky-500/50 focus-within:ring-2 focus-within:ring-sky-500/40 rounded-full px-3.5 py-2 shadow-lg">
            {/* Search / Google badge */}
            <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-sky-500 via-emerald-400 to-amber-400 flex items-center justify-center shrink-0">
              <span className="text-[12px] font-black text-slate-950 leading-none">G</span>
            </div>

            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث في Google أو اكتب عنوان URL"
              className="flex-1 min-w-0 bg-transparent text-sm sm:text-base text-slate-100 placeholder-slate-400 outline-none text-right"
              dir="auto"
              autoComplete="off"
              enterKeyHint="search"
            />

            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="p-1 text-slate-400 hover:text-white rounded-full transition shrink-0"
                title="مسح"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* Voice Search Mic */}
            <button
              type="button"
              onClick={handleToggleVoiceSearch}
              className={`p-1.5 rounded-full transition shrink-0 ${
                isListening
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'text-slate-300 hover:text-sky-300 hover:bg-slate-700/60'
              }`}
              title="بحث صوتي مباشر"
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            {/* Visual / Image Search */}
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={isAnalyzingImage}
              className="p-1.5 rounded-full text-slate-300 hover:text-sky-300 hover:bg-slate-700/60 transition shrink-0 disabled:opacity-50"
              title="البحث بالصورة (تحليل ذكي)"
            >
              {isAnalyzingImage ? (
                <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageSearchFile}
              className="hidden"
            />
          </div>

          {/* Submit button */}
          <button
            type="submit"
            disabled={!trimmedQuery}
            className="hidden sm:flex px-4 py-2 rounded-full bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-sm font-semibold items-center gap-1.5 transition shrink-0"
          >
            <Search className="w-4 h-4" />
            <span>الذهاب</span>
          </button>
        </form>

        {/* Live Voice / Vision Status Notice */}
        {(statusNotice || shareToast) && (
          <div className="max-w-3xl mx-auto mt-2 px-3 py-1.5 rounded-xl bg-sky-950/60 border border-sky-800/50 text-xs text-sky-200 flex items-center gap-2">
            {(isListening || isAnalyzingImage) && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
            )}
            <span>{statusNotice || shareToast}</span>
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-3">
        <div className="max-w-3xl mx-auto space-y-4">
          {/* Active Page Quick-Action Card (shown when input is empty, matching mobile screenshot) */}
          {!trimmedQuery && (
            <>
              <div className="p-3 rounded-2xl bg-[#0f172a] border border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-100 truncate">
                      {activeTabTitle}
                    </p>
                    <p className="text-xs text-slate-400 font-mono truncate text-left" dir="ltr">
                      {displayDomain}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 text-slate-300">
                  <button
                    type="button"
                    onClick={() => handleFillItem(activeTabUrl)}
                    className="p-2 rounded-full hover:bg-slate-800 hover:text-white transition"
                    title="تعديل الرابط"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="p-2 rounded-full hover:bg-slate-800 hover:text-white transition"
                    title="نسخ الرابط"
                  >
                    {copiedUrl ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleShareUrl}
                    className="p-2 rounded-full hover:bg-slate-800 hover:text-white transition"
                    title="مشاركة"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Image Search Quick Row */}
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="w-full p-3 rounded-2xl bg-[#0f172a] border border-slate-800 hover:border-sky-500/40 flex items-center gap-3 text-right transition"
              >
                <div className="w-9 h-9 rounded-full bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-100">البحث بالصورة</p>
                  <p className="text-xs text-slate-400">اختر صورة لتحليلها والبحث عن موضوعها في الويب</p>
                </div>
              </button>

              {/* Quick Circular Site Shortcuts Row (opens directly in browser window) */}
              <div className="flex items-start gap-3 overflow-x-auto pb-1 no-scrollbar">
                {QUICK_SHORTCUTS.map((site) => {
                  const Icon = site.icon;
                  return (
                    <button
                      key={site.id}
                      type="button"
                      onClick={() => handleSelectItem(site.url)}
                      className="flex flex-col items-center gap-1.5 min-w-[66px] group"
                    >
                      <div
                        className={`w-12 h-12 rounded-full border flex items-center justify-center transition group-hover:scale-105 ${site.colorClass}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] text-slate-300 group-hover:text-white truncate max-w-[70px]">
                        {site.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Direct Search Action Row when typing */}
          {trimmedQuery && (
            <button
              type="button"
              onClick={() => handleSelectItem(trimmedQuery)}
              className="w-full p-3 rounded-2xl bg-sky-950/50 border border-sky-700/50 hover:bg-sky-900/50 flex items-center justify-between gap-3 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <Search className="w-4 h-4" />
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-sm font-semibold text-white truncate">{trimmedQuery}</p>
                  <p className="text-[11px] text-sky-300">بحث مباشر في الويب</p>
                </div>
              </div>
              <span className="text-xs font-semibold text-sky-200 px-2.5 py-1 rounded-lg bg-sky-600/40 shrink-0">
                بحث الآن
              </span>
            </button>
          )}

          {/* Live Google Autocomplete Suggestions */}
          {trimmedQuery && (
            <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-hidden divide-y divide-slate-800/70">
              <div className="px-4 py-2 flex items-center justify-between text-[11px] text-slate-400 bg-slate-900/60">
                <span>اقتراحات Google الفورية</span>
                {isLoadingSuggestions && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />}
              </div>

              {suggestions.length === 0 && !isLoadingSuggestions ? (
                <div className="px-4 py-3 text-xs text-slate-500">
                  اضغط «بحث» للحصول على النتائج المباشرة من الويب.
                </div>
              ) : (
                suggestions.map((suggestion, idx) => (
                  <div
                    key={`${suggestion}-${idx}`}
                    className="flex items-center gap-2 px-3 py-2.5 hover:bg-slate-800/60 transition"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectItem(suggestion)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-right"
                    >
                      <Search className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-sm text-slate-100 truncate">{suggestion}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFillItem(suggestion)}
                      className="p-1.5 text-slate-400 hover:text-sky-300 hover:bg-slate-700/60 rounded-lg transition shrink-0"
                      title="إدراج في شريط البحث"
                    >
                      <ArrowUpLeft className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Search History List (exact Brave/Chrome style with clock + diagonal arrow) */}
          {matchingHistory.length > 0 && (
            <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-hidden divide-y divide-slate-800/70">
              <div className="px-4 py-2 flex items-center justify-between text-[11px] text-slate-400 bg-slate-900/60">
                <span>عمليات البحث الأخيرة</span>
                {!trimmedQuery && (
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="text-slate-400 hover:text-rose-400 flex items-center gap-1 transition"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>مسح السجل</span>
                  </button>
                )}
              </div>

              {matchingHistory.map((item, idx) => (
                <div
                  key={`${item}-${idx}`}
                  className="flex items-center gap-1 px-3 py-2.5 hover:bg-slate-800/60 transition"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectItem(item)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-right"
                  >
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-sm text-slate-100 truncate">{item}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFillItem(item)}
                    className="p-1.5 text-slate-400 hover:text-sky-300 hover:bg-slate-700/60 rounded-lg transition shrink-0"
                    title="إدراج في شريط البحث"
                  >
                    <ArrowUpLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveHistoryItem(item)}
                    className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-700/60 rounded-lg transition shrink-0"
                    title="حذف من السجل"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
