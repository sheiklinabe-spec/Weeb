import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  Globe,
  ExternalLink,
  Loader2,
  Sparkles,
  Clock,
  AlertCircle,
  Trash2,
  BookOpen,
  Languages,
  X,
  Mic,
  MicOff,
  Camera,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  Play,
  Sun,
  Moon,
  Copy,
  Check,
  Image as ImageIcon,
  Newspaper,
  Video,
  TrendingUp,
  SlidersHorizontal,
  Download,
  Lock,
  Unlock,
  ShieldOff,
  ShieldCheck,
  Network,
  FileText,
} from 'lucide-react';
import {
  WebSearchResult,
  SearchSource,
  SerpTab,
  SerpWebResult,
  SerpImageResult,
  SerpVideoResult,
  WebSerpResponse,
} from '../types/browser';
import { classifySiteUrl } from '../utils/siteClassifier';

interface WebSearchViewProps {
  initialQuery?: string;
  activeResult?: WebSearchResult;
  isSearching: boolean;
  onSearch: (query: string) => void;
  onOpenSourceInTab?: (source: SearchSource) => void;
  onOpenUrlDirect?: (url: string, title?: string) => void;
  onSummarize?: (content: string, title: string) => void;
  onTranslate?: (text: string) => void;
  onSaveDownload?: (url: string, fileName: string, category: 'video' | 'image' | 'document') => void;
  searchHistory: string[];
  onClearHistory: () => void;
}

type SearchLangMode = 'auto' | 'ar' | 'en';

const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

const SERP_TABS_LABELS: Record<'ar' | 'en', Array<{ id: SerpTab; label: string }>> = {
  ar: [
    { id: 'ai', label: 'وضع AI' },
    { id: 'all', label: 'الكل' },
    { id: 'images', label: 'صور' },
    { id: 'videos', label: 'فيديوهات' },
    { id: 'news', label: 'أخبار' },
    { id: 'shorts', label: 'فيديوهات قصيرة' },
    { id: 'web', label: 'الويب' },
    { id: 'books', label: 'كتب' },
    { id: 'finance', label: 'شؤون مالية' },
  ],
  en: [
    { id: 'ai', label: 'AI Mode' },
    { id: 'all', label: 'All' },
    { id: 'images', label: 'Images' },
    { id: 'videos', label: 'Videos' },
    { id: 'news', label: 'News' },
    { id: 'shorts', label: 'Short videos' },
    { id: 'web', label: 'Web' },
    { id: 'books', label: 'Books' },
    { id: 'finance', label: 'Finance' },
  ],
};

function getDirectEngines(lang: 'ar' | 'en', safeSearchOff: boolean) {
  const mkt = lang === 'en' ? 'en-US' : 'ar-SA';
  const wikiHost = lang === 'en' ? 'en.wikipedia.org' : 'ar.wikipedia.org';
  return [
    {
      id: 'bing',
      label: lang === 'en' ? 'Bing Live' : 'Bing مباشر',
      buildUrl: (q: string) =>
        q
          ? `https://www.bing.com/search?q=${encodeURIComponent(q)}&mkt=${mkt}${safeSearchOff ? '&adlt=off' : ''}`
          : `https://www.bing.com/?mkt=${mkt}${safeSearchOff ? '&adlt=off' : ''}`,
    },
    {
      id: 'yandex',
      label: lang === 'en' ? 'Yandex Live' : 'Yandex مباشر',
      buildUrl: (q: string) =>
        q
          ? `https://yandex.com/search/?text=${encodeURIComponent(q)}${safeSearchOff ? '&fyandex=0' : ''}`
          : `https://yandex.com${safeSearchOff ? '/?fyandex=0' : ''}`,
    },
    {
      id: 'wiki',
      label: lang === 'en' ? 'Wikipedia' : 'ويكيبيديا',
      buildUrl: (q: string) =>
        q ? `https://${wikiHost}/w/index.php?search=${encodeURIComponent(q)}` : `https://${wikiHost}`,
    },
    {
      id: 'google',
      label: 'Google',
      buildUrl: (q: string) =>
        q
          ? `https://www.google.com/search?q=${encodeURIComponent(q)}&hl=${lang}${safeSearchOff ? '&safe=off' : ''}`
          : `https://www.google.com/?hl=${lang}${safeSearchOff ? '&safe=off' : ''}`,
    },
    {
      id: 'ddg',
      label: 'DuckDuckGo',
      buildUrl: (q: string) =>
        q
          ? `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(q)}${safeSearchOff ? '&kp=-2' : ''}`
          : `https://duckduckgo.com${safeSearchOff ? '/?kp=-2' : ''}`,
    },
    {
      id: 'brave',
      label: 'Brave',
      buildUrl: (q: string) =>
        q
          ? `https://search.brave.com/search?q=${encodeURIComponent(q)}`
          : 'https://search.brave.com',
    },
  ];
}

const QUICK_TOPICS_BY_LANG: Record<'ar' | 'en', string[]> = {
  ar: [
    'التركة',
    'أخبار الذكاء الاصطناعي اليوم',
    'مواصفات Samsung Galaxy Note 10+',
    'أسعار الذهب اليوم',
    'تطورات WebGPU في المتصفحات',
  ],
  en: [
    'Artificial intelligence news today',
    'Samsung Galaxy Note 10+ specifications',
    'Gold price today',
    'WebGPU browser updates',
    'Modern web standards 2026',
  ],
};

const UI_TEXT = {
  ar: {
    gatewayBtn: 'بوابة المحركات',
    gatewayTooltip: 'بوابة محركات البحث المباشرة',
    gatewayBarTitle: 'فتح الموقع الكامل مباشرة داخل المتصفح:',
    searchPlaceholder: 'ابحث في الويب مباشرة...',
    searchBtn: 'بحث',
    clearBtn: 'مسح',
    voiceBtn: 'بحث صوتي',
    voiceUnsupported: 'البحث الصوتي غير مدعوم في هذا المتصفح.',
    voiceListening: 'تحدث الآن للبحث بالصوت...',
    voiceError: 'تعذر التقاط الصوت. تأكد من إذن الميكروفون.',
    imageBtn: 'البحث بالصورة',
    imageAnalyzing: 'جارٍ تحليل الصورة واستخراج عبارة البحث...',
    imageFailed: 'تعذر البحث بالصورة حالياً',
    darkMode: 'الوضع الداكن للنتائج',
    lightMode: 'الوضع الفاتح للنتائج',
    langAuto: 'تلقائي',
    langAr: 'عربي',
    langEn: 'EN',
    langToggleTitle: 'لغة عرض نتائج الويب',
    tabsAria: 'تصنيفات البحث',
    homeSubtitle: 'ابحث في الويب الحي وافتح أي موقع أو فيديو أو خبر مباشرة داخل التطبيق',
    directEnginesTitle: 'بوابة المحركات المباشرة:',
    quickTopicsTitle: 'مواضيع مقترحة للبحث الفوري:',
    historyTitle: 'سجل البحث الأخير',
    clearHistory: 'مسح السجل',
    loadingText: 'جارٍ جلب نتائج الويب المباشرة لـ',
    errorTitle: 'تعذر جلب نتائج الويب',
    openBingBtn: 'افتح النتائج مباشرة عبر بوابة Bing',
    fetchErrorFallback: 'تعذر جلب نتائج الويب المباشرة',
    connectErrorFallback: 'حدث خطأ أثناء الاتصال بخادم البحث المباشر',
    copyError: 'تعذر نسخ الرابط تلقائياً',
    menuOptions: 'خيارات',
    openDirect: 'فتح مباشر داخل التطبيق',
    copied: 'تم نسخ الرابط',
    copyLink: 'نسخ الرابط',
    summarizeAi: 'تلخيص بالذكاء الاصطناعي',
    openExternal: 'فتح في متصفح خارجي',
    noImages: 'لا توجد صور مطابقة حالياً.',
    noVideos: 'لا توجد فيديوهات مطابقة حالياً.',
    aiModeTitle: 'وضع الذكاء الاصطناعي',
    translate: 'ترجمة',
    noOverview: 'لم تتوفر نبذة إضافية لهذا الاستعلام.',
    sourcesUsed: 'المصادر المستخدمة في الإجابة:',
    newsBanner: 'أحدث الأخبار المباشرة',
    financeBanner: 'نتائج وتقارير مالية مرتبطة',
    booksBanner: 'كتب ومراجع مفتوحة',
    relatedTitle: 'تم البحث أيضًا عن',
    aiOverviewTitle: 'نبذة باستخدام الذكاء الاصطناعي',
    showMore: 'عرض المزيد',
    showLess: 'عرض أقل',
    imagesTitle: 'صور',
    videosTitle: 'فيديوهات',
    viewAll: 'عرض الكل',
    noResults: 'لم يتم العثور على نتائج مطابقة مباشرة في هذا التصنيف.',
    openFullGateway: 'افتح بوابة البحث الكاملة مباشرة داخل التطبيق',
    footerGatewayTitle: 'عرض صفحة محرك البحث الكاملة مباشرة داخل التطبيق:',
    openOriginalInApp: 'فتح الصفحة الأصلية داخل التطبيق',
    externalShort: 'خارجي',
    unlockOn: 'عرض حر ✓',
    unlockOff: 'تصفح مقيد',
    unlockTooltip: 'تفعيل أو إيقاف الموافقة اليدوية على عرض المحتوى والوسائط المحظورة بدون قيود',
    unlockBannerTitle: 'محتوى أو وسائط مقيّدة تتطلب موافقة يدوية للعرض',
    unlockBannerDesc: 'تم حجب بعض الصور أو الروابط تلقائياً. اضغط للموافقة اليدوية وعرض جميع الصور والفيديوهات والمستندات بسهولة بدون قيود.',
    unlockBannerBtn: '✓ موافقة يدوية — عرض بدون قيود',
    cardRestrictedLabel: 'محتوى محظور — اضغط للموافقة اليدوية',
    downloadMedia: 'تنزيل وحفظ',
    quickDocPreview: 'معاينة المستند',
    translateSerpBtn: 'ترجمة للعربية',
    translateSerpActive: 'مترجم للعربية ✓',
    translateSerpTooltip: 'تفعيل أو إيقاف الترجمة الفورية لنتائج البحث إلى اللغة العربية',
    safeSearchOffBtn: 'البحث الآمن: متوقف',
    safeSearchOnBtn: 'البحث الآمن: مفعّل',
    safeSearchTooltip: 'إيقاف البحث والتصفح الآمن بشكل حقيقي في جميع النتائج ومحركات البحث',
    multiRouteBadge: 'شبكة IP متعددة',
  },
  en: {
    gatewayBtn: 'Search Gateways',
    gatewayTooltip: 'Direct Search Engine Gateways',
    gatewayBarTitle: 'Open the full live engine directly inside the browser:',
    searchPlaceholder: 'Search the live web...',
    searchBtn: 'Search',
    clearBtn: 'Clear',
    voiceBtn: 'Voice search',
    voiceUnsupported: 'Voice search is not supported in this browser.',
    voiceListening: 'Listening for voice query...',
    voiceError: 'Could not capture audio. Check microphone permission.',
    imageBtn: 'Search by image',
    imageAnalyzing: 'Analyzing image to extract search query...',
    imageFailed: 'Could not search by image right now',
    darkMode: 'Dark results theme',
    lightMode: 'Light results theme',
    langAuto: 'Auto',
    langAr: 'عربي',
    langEn: 'EN',
    langToggleTitle: 'Web results display language',
    tabsAria: 'Search categories',
    homeSubtitle: 'Search the live web and open any site, video, or article directly inside the app',
    directEnginesTitle: 'Direct Engine Gateways:',
    quickTopicsTitle: 'Suggested instant searches:',
    historyTitle: 'Recent searches',
    clearHistory: 'Clear history',
    loadingText: 'Fetching live web results for',
    errorTitle: 'Could not fetch web results',
    openBingBtn: 'Open results directly via Bing gateway',
    fetchErrorFallback: 'Failed to fetch live web results',
    connectErrorFallback: 'Error connecting to live search server',
    copyError: 'Could not copy link automatically',
    menuOptions: 'Options',
    openDirect: 'Open directly in app',
    copied: 'Link copied',
    copyLink: 'Copy link',
    summarizeAi: 'Summarize with AI',
    openExternal: 'Open in external browser',
    noImages: 'No matching images found right now.',
    noVideos: 'No matching videos found right now.',
    aiModeTitle: 'AI Mode',
    translate: 'Translate',
    noOverview: 'No additional overview was available for this query.',
    sourcesUsed: 'Sources referenced:',
    newsBanner: 'Latest live news',
    financeBanner: 'Related finance & market results',
    booksBanner: 'Open books & references',
    relatedTitle: 'People also search for',
    aiOverviewTitle: 'AI Overview',
    showMore: 'Show more',
    showLess: 'Show less',
    imagesTitle: 'Images',
    videosTitle: 'Videos',
    viewAll: 'View all',
    noResults: 'No matching direct results found in this category.',
    openFullGateway: 'Open full search gateway inside the app',
    footerGatewayTitle: 'Open the full search engine page inside the app:',
    openOriginalInApp: 'Open original page inside app',
    externalShort: 'External',
    unlockOn: 'Unlocked ✓',
    unlockOff: 'Filtered',
    unlockTooltip: 'Toggle manual approval to display blocked/restricted media and sites without restrictions',
    unlockBannerTitle: 'Restricted media requires manual approval to view',
    unlockBannerDesc: 'Some images or links were held by default filtering. Tap to manually approve and display everything smoothly.',
    unlockBannerBtn: '✓ Approve Manually — View Unrestricted',
    cardRestrictedLabel: 'Restricted — Tap to unlock manually',
    downloadMedia: 'Download & Save',
    quickDocPreview: 'Preview Document',
    translateSerpBtn: 'Translate AR',
    translateSerpActive: 'Arabic ON ✓',
    translateSerpTooltip: 'Toggle instant Arabic translation for search results',
    safeSearchOffBtn: 'SafeSearch: OFF',
    safeSearchOnBtn: 'SafeSearch: ON',
    safeSearchTooltip: 'Disable SafeSearch & safe browsing filters across all results and engines',
    multiRouteBadge: 'Multi-IP Pool',
  },
} as const;

function renderFormattedLine(line: string, keyPrefix: string, isLight: boolean) {
  const parts = line.split(/(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (linkMatch) {
      return (
        <span
          key={`${keyPrefix}-${idx}`}
          className={isLight ? 'text-[#1a0dab] underline' : 'text-sky-400 underline'}
        >
          {linkMatch[1]}
        </span>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong
          key={`${keyPrefix}-${idx}`}
          className={isLight ? 'font-bold text-[#1f1f1f]' : 'font-bold text-white'}
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className={`px-1.5 py-0.5 rounded font-mono text-[12px] ${
            isLight ? 'bg-slate-100 text-slate-800' : 'bg-slate-800 text-sky-300'
          }`}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
  });
}

function renderOverviewMarkdown(text: string, isLight: boolean, dir: 'rtl' | 'ltr') {
  const lines = text.split('\n');
  const padCls = dir === 'rtl' ? 'pr-1' : 'pl-1';
  return (
    <div
      dir={dir}
      className={`space-y-2 text-[14.5px] leading-7 ${dir === 'rtl' ? 'text-right' : 'text-left'} ${
        isLight ? 'text-[#202124]' : 'text-slate-200'
      }`}
    >
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-0.5" />;

        if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
          const clean = line.replace(/^#{1,3}\s+/, '');
          return (
            <h4
              key={i}
              className={`text-[15.5px] font-bold pt-2 ${isLight ? 'text-[#1f1f1f]' : 'text-sky-200'}`}
            >
              {renderFormattedLine(clean, `h-${i}`, isLight)}
            </h4>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ') || line.startsWith('• ')) {
          return (
            <div key={i} className={`flex items-start gap-2.5 ${padCls}`}>
              <span
                className={`mt-2.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                  isLight ? 'bg-[#1f1f1f]' : 'bg-sky-400'
                }`}
              />
              <p className="flex-1">{renderFormattedLine(line.slice(2), `li-${i}`, isLight)}</p>
            </div>
          );
        }
        const numberedMatch = line.match(/^(\d+)\.\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={i} className={`flex items-start gap-2 ${padCls}`}>
              <span className={`font-bold shrink-0 ${isLight ? 'text-[#1f1f1f]' : 'text-sky-400'}`}>
                {numberedMatch[1]}.
              </span>
              <p className="flex-1">{renderFormattedLine(numberedMatch[2], `ol-${i}`, isLight)}</p>
            </div>
          );
        }

        return <p key={i}>{renderFormattedLine(line, `p-${i}`, isLight)}</p>;
      })}
    </div>
  );
}

const FaviconImg: React.FC<{ domain: string; isLight: boolean }> = ({ domain, isLight }) => {
  const [failed, setFailed] = useState(false);
  if (!domain || failed) {
    return (
      <div
        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
          isLight ? 'bg-slate-100 border-slate-200 text-slate-500' : 'bg-slate-800 border-slate-700 text-slate-400'
        }`}
      >
        <Globe className="w-3.5 h-3.5" />
      </div>
    );
  }
  return (
    <div
      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 overflow-hidden border ${
        isLight ? 'bg-[#f1f3f4] border-slate-200' : 'bg-slate-800 border-slate-700'
      }`}
    >
      <img
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`}
        alt=""
        className="w-4 h-4 object-contain"
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </div>
  );
};

function isRestrictedMediaUrl(url?: string): boolean {
  if (!url) return false;
  return /explicit\.bing\.net/i.test(url);
}

function detectFileCategoryFromUrl(url: string): 'video' | 'image' | 'document' | null {
  if (/\.(mp4|webm|mov|m4v|mkv)(\?|$)/i.test(url)) return 'video';
  if (/\.(png|jpe?g|webp|gif|svg|avif)(\?|$)/i.test(url)) return 'image';
  if (/\.(pdf|docx?|xlsx?|pptx?|txt|csv|json|zip|rar)(\?|$)/i.test(url)) return 'document';
  return null;
}

const ProxyResilientImg: React.FC<{
  primaryUrl?: string;
  fallbackUrl?: string;
  alt: string;
  className?: string;
  unlocked?: boolean;
  preferProxy?: boolean;
}> = ({ primaryUrl, fallbackUrl, alt, className = '', unlocked = false, preferProxy = true }) => {
  const candidates = React.useMemo(() => {
    const list: string[] = [];
    const push = (u?: string) => {
      if (u && !list.includes(u)) list.push(u);
    };
    const uq = unlocked ? '&unlock=1' : '';
    if (preferProxy) {
      if (primaryUrl) push(`/api/media?url=${encodeURIComponent(primaryUrl)}${uq}`);
      if (fallbackUrl && fallbackUrl !== primaryUrl) push(`/api/media?url=${encodeURIComponent(fallbackUrl)}${uq}`);
      push(primaryUrl);
      push(fallbackUrl);
    } else {
      push(primaryUrl);
      if (primaryUrl) push(`/api/media?url=${encodeURIComponent(primaryUrl)}${uq}`);
      push(fallbackUrl);
      if (fallbackUrl && fallbackUrl !== primaryUrl) push(`/api/media?url=${encodeURIComponent(fallbackUrl)}${uq}`);
    }
    return list;
  }, [primaryUrl, fallbackUrl, unlocked, preferProxy]);

  const [idx, setIdx] = useState(0);
  useEffect(() => {
    setIdx(0);
  }, [primaryUrl, fallbackUrl, unlocked]);

  if (!candidates.length || idx >= candidates.length) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-800/40 text-slate-400">
        <ImageIcon className="w-6 h-6 opacity-60" />
      </div>
    );
  }

  return (
    <img
      src={candidates[idx]}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setIdx((prev) => prev + 1)}
      className={className}
    />
  );
};

export const WebSearchView: React.FC<WebSearchViewProps> = ({
  initialQuery = '',
  activeResult,
  isSearching: parentSearching,
  onSearch,
  onOpenSourceInTab,
  onOpenUrlDirect,
  onSummarize,
  onTranslate,
  onSaveDownload,
  searchHistory,
  onClearHistory,
}) => {
  const [langMode, setLangMode] = useState<SearchLangMode>(() => {
    try {
      const saved = localStorage.getItem('alaghalab_web_lang_v1');
      if (saved === 'ar' || saved === 'en' || saved === 'auto') return saved;
    } catch {
      // ignore
    }
    return 'auto';
  });
  const [manualUnlocked, setManualUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('alaghalab_manual_unlock_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [safeSearchOff, setSafeSearchOff] = useState<boolean>(() => {
    try {
      return localStorage.getItem('alaghalab_safesearch_off_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [networkIps, setNetworkIps] = useState<{ ipv4: string | null; ipv6: string | null }>({
    ipv4: null,
    ipv6: null,
  });
  const [translateSerpAr, setTranslateSerpAr] = useState<boolean>(() => {
    try {
      return localStorage.getItem('alaghalab_auto_translate_ar_v1') === '1';
    } catch {
      return false;
    }
  });
  const [translatedSerpMap, setTranslatedSerpMap] = useState<Record<string, string>>({});
  const [isTranslatingSerp, setIsTranslatingSerp] = useState(false);
  const [queryInput, setQueryInput] = useState(initialQuery || activeResult?.query || '');
  const [committedQuery, setCommittedQuery] = useState(initialQuery || activeResult?.query || '');
  const [activeTab, setActiveTab] = useState<SerpTab>('all');
  const [serpCache, setSerpCache] = useState<Record<string, WebSerpResponse>>({});
  const [isLoadingSerp, setIsLoadingSerp] = useState(false);
  const [serpError, setSerpError] = useState<string | null>(null);
  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const [isLightTheme, setIsLightTheme] = useState(true);
  const [showGatewayBar, setShowGatewayBar] = useState(false);
  const [openMenuUrl, setOpenMenuUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [activeVideo, setActiveVideo] = useState<SerpVideoResult | null>(null);
  const [activeImage, setActiveImage] = useState<SerpImageResult | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleToggleTranslateSerpAr = () => {
    const next = !translateSerpAr;
    setTranslateSerpAr(next);
    try {
      localStorage.setItem('alaghalab_auto_translate_ar_v1', next ? '1' : '0');
    } catch {
      // ignore
    }
  };

  const trText = useCallback(
    (text?: string) => {
      if (!text) return '';
      if (!translateSerpAr) return text;
      return translatedSerpMap[text] || text;
    },
    [translateSerpAr, translatedSerpMap]
  );

  const imageInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const activeFetchRef = useRef<AbortController | null>(null);
  const attemptedKeyRef = useRef<string>('');

  const handleChangeLangMode = (mode: SearchLangMode) => {
    setLangMode(mode);
    try {
      localStorage.setItem('alaghalab_web_lang_v1', mode);
    } catch {
      // ignore
    }
    if (committedQuery) {
      fetchSerpData(committedQuery, activeTab, false, mode, manualUnlocked, safeSearchOff);
    }
  };

  const handleToggleManualUnlock = (forceValue?: boolean) => {
    const next = typeof forceValue === 'boolean' ? forceValue : !manualUnlocked;
    setManualUnlocked(next);
    try {
      localStorage.setItem('alaghalab_manual_unlock_v1', next ? '1' : '0');
    } catch {
      // ignore
    }
    if (committedQuery) {
      fetchSerpData(committedQuery, activeTab, false, langMode, next, safeSearchOff);
    }
  };

  const handleToggleSafeSearchOff = (forceValue?: boolean) => {
    const next = typeof forceValue === 'boolean' ? forceValue : !safeSearchOff;
    setSafeSearchOff(next);
    try {
      localStorage.setItem('alaghalab_safesearch_off_v1', next ? '1' : '0');
    } catch {
      // ignore
    }
    if (committedQuery) {
      fetchSerpData(committedQuery, activeTab, false, langMode, manualUnlocked, next);
    }
  };

  useEffect(() => {
    fetch('/api/network-routes')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.ips) {
          setNetworkIps({ ipv4: data.ips.ipv4 || null, ipv6: data.ips.ipv6 || null });
        }
      })
      .catch(() => {});
  }, []);

  const fetchSerpData = useCallback(
    async (
      query: string,
      tab: SerpTab,
      force = false,
      langOverride?: SearchLangMode,
      unlockOverride?: boolean,
      safeSearchOffOverride?: boolean
    ) => {
      const clean = query.trim();
      if (!clean) return;
      const effectiveMode = langOverride || langMode;
      const effectiveUnlock = typeof unlockOverride === 'boolean' ? unlockOverride : manualUnlocked;
      const effectiveSafeOff =
        typeof safeSearchOffOverride === 'boolean' ? safeSearchOffOverride : safeSearchOff;
      const cacheKey = `${clean.toLowerCase()}::${tab}::${effectiveMode}::${effectiveUnlock ? 'u' : 's'}::${
        effectiveSafeOff ? 'ss0' : 'ss1'
      }`;
      if (!force && serpCache[cacheKey]) {
        setSerpError(null);
        return;
      }

      if (activeFetchRef.current) {
        activeFetchRef.current.abort();
      }
      const controller = new AbortController();
      activeFetchRef.current = controller;

      setIsLoadingSerp(true);
      setSerpError(null);
      try {
        const res = await fetch(
          `/api/web-serp?q=${encodeURIComponent(clean)}&tab=${encodeURIComponent(tab)}&lang=${encodeURIComponent(
            effectiveMode
          )}${effectiveUnlock ? '&unlock=1' : ''}&safesearch=${effectiveSafeOff ? 'off' : 'on'}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data.error ||
              (effectiveMode === 'en' ? UI_TEXT.en.fetchErrorFallback : UI_TEXT.ar.fetchErrorFallback)
          );
        }
        setSerpCache((prev) => ({ ...prev, [cacheKey]: data }));
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setSerpError(
          err?.message ||
            (effectiveMode === 'en' ? UI_TEXT.en.connectErrorFallback : UI_TEXT.ar.connectErrorFallback)
        );
      } finally {
        if (activeFetchRef.current === controller) {
          setIsLoadingSerp(false);
        }
      }
    },
    [serpCache, langMode, manualUnlocked, safeSearchOff]
  );

  // Sync incoming initialQuery from App / SearchOverlay / BrowserChrome and fetch on remount if needed
  useEffect(() => {
    const incoming = (initialQuery || activeResult?.query || '').trim();
    if (!incoming) return;
    const ssTag = safeSearchOff ? 'ss0' : 'ss1';
    if (incoming !== committedQuery) {
      setQueryInput(incoming);
      setCommittedQuery(incoming);
      setActiveTab('all');
      setOverviewExpanded(false);
      attemptedKeyRef.current = `${incoming.toLowerCase()}::all::${langMode}::${manualUnlocked ? 'u' : 's'}::${ssTag}`;
      fetchSerpData(incoming, 'all');
    } else {
      const key = `${incoming.toLowerCase()}::${activeTab}::${langMode}::${manualUnlocked ? 'u' : 's'}::${ssTag}`;
      if (!serpCache[key] && attemptedKeyRef.current !== key) {
        attemptedKeyRef.current = key;
        fetchSerpData(incoming, activeTab);
      }
    }
  }, [
    initialQuery,
    activeResult?.query,
    committedQuery,
    activeTab,
    langMode,
    manualUnlocked,
    safeSearchOff,
    serpCache,
    fetchSerpData,
  ]);

  // Close menus on outside click
  useEffect(() => {
    if (!openMenuUrl) return;
    const handler = () => setOpenMenuUrl(null);
    window.addEventListener('click', handler);
    return () => window.removeEventListener('click', handler);
  }, [openMenuUrl]);

  const executeSearch = (raw: string, tabOverride?: SerpTab) => {
    const clean = raw.trim();
    if (!clean) return;
    const targetTab = tabOverride || activeTab;
    setQueryInput(clean);
    setCommittedQuery(clean);
    setOverviewExpanded(false);
    if (tabOverride) setActiveTab(tabOverride);
    onSearch(clean);
    fetchSerpData(clean, targetTab);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(queryInput, activeTab === 'images' || activeTab === 'videos' || activeTab === 'news' ? activeTab : 'all');
  };

  const handleSelectTab = (tab: SerpTab) => {
    setActiveTab(tab);
    if (committedQuery) {
      fetchSerpData(committedQuery, tab);
    }
  };

  const handleOpenLiveUrl = (url: string, title?: string) => {
    setOpenMenuUrl(null);
    if (onOpenUrlDirect) {
      onOpenUrlDirect(url, title);
    } else if (onOpenSourceInTab) {
      onOpenSourceInTab({ title: title || url, url });
    }
  };

  const unlockFlag = manualUnlocked ? 'u' : 's';
  const safeFlag = safeSearchOff ? 'ss0' : 'ss1';
  const cacheKey = committedQuery ? `${committedQuery.toLowerCase()}::${activeTab}::${langMode}::${unlockFlag}::${safeFlag}` : '';
  const currentSerp: WebSerpResponse | undefined = cacheKey ? serpCache[cacheKey] : undefined;
  const fallbackAllKey = committedQuery ? `${committedQuery.toLowerCase()}::all::${langMode}::${unlockFlag}::${safeFlag}` : '';
  const cachedAll = fallbackAllKey ? serpCache[fallbackAllKey] : undefined;

  const effectiveLang: 'ar' | 'en' =
    langMode === 'ar' || langMode === 'en'
      ? langMode
      : currentSerp?.lang === 'en' || currentSerp?.lang === 'ar'
      ? currentSerp.lang
      : committedQuery
      ? ARABIC_CHAR_RE.test(committedQuery)
        ? 'ar'
        : 'en'
      : 'ar';
  const serpDir: 'rtl' | 'ltr' = effectiveLang === 'ar' ? 'rtl' : 'ltr';
  const isRtl = serpDir === 'rtl';
  const alignCls = isRtl ? 'text-right' : 'text-left';
  const t = UI_TEXT[effectiveLang];
  const tabsList = SERP_TABS_LABELS[effectiveLang];
  const directEngines = getDirectEngines(effectiveLang, safeSearchOff);
  const quickTopics = QUICK_TOPICS_BY_LANG[effectiveLang];

  const handleCopyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 1600);
    } catch {
      setNotice(t.copyError);
      setTimeout(() => setNotice(null), 2000);
    }
    setOpenMenuUrl(null);
  };

  const handleVoiceSearch = () => {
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
      setNotice(t.voiceUnsupported);
      setTimeout(() => setNotice(null), 3000);
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = effectiveLang === 'en' ? 'en-US' : 'ar-SA';
      recognition.interimResults = true;
      recognitionRef.current = recognition;
      recognition.onstart = () => {
        setIsListening(true);
        setNotice(t.voiceListening);
      };
      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setQueryInput(transcript);
        if (event.results[event.results.length - 1]?.isFinal && transcript.trim()) {
          setIsListening(false);
          setNotice(null);
          executeSearch(transcript.trim(), 'all');
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
        setNotice(t.voiceError);
        setTimeout(() => setNotice(null), 3000);
      };
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleImageSearchFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setIsAnalyzingImage(true);
    setNotice(t.imageAnalyzing);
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
        if (!res.ok || !data.query) throw new Error(data.error || t.imageFailed);
        setNotice(null);
        executeSearch(data.query, 'all');
      } catch (err: any) {
        setNotice(err?.message || t.imageFailed);
        setTimeout(() => setNotice(null), 3000);
      } finally {
        setIsAnalyzingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const loading = isLoadingSerp || (!currentSerp && parentSearching && !serpError);
  const aiText =
    currentSerp?.aiOverview ||
    (activeTab === 'all' || activeTab === 'ai' ? activeResult?.answer || '' : '');
  const webResults: SerpWebResult[] = currentSerp?.results || [];
  const imageResults: SerpImageResult[] = currentSerp?.images || [];
  const videoResults: SerpVideoResult[] = currentSerp?.videos || [];
  const relatedSearches: string[] = currentSerp?.relatedSearches || cachedAll?.relatedSearches || [];

  // Batch-translate non-Arabic SERP titles, snippets, media titles, & overview when translateSerpAr is ON
  useEffect(() => {
    if (!translateSerpAr || !committedQuery) return;
    const pool: string[] = [];
    const pushCandidate = (s?: string) => {
      const clean = (s || '').trim();
      if (!clean || clean.length < 2 || pool.includes(clean)) return;
      if (translatedSerpMap[clean]) return;
      if (!/[A-Za-z]{2,}/.test(clean)) return;
      pool.push(clean);
    };

    webResults.slice(0, 12).forEach((r) => {
      pushCandidate(r.title);
      pushCandidate(r.snippet);
    });
    imageResults.slice(0, 12).forEach((i) => pushCandidate(i.title));
    videoResults.slice(0, 10).forEach((v) => pushCandidate(v.title));
    relatedSearches.slice(0, 6).forEach((rel) => pushCandidate(rel));
    if (aiText) pushCandidate(aiText.slice(0, 1400));

    if (!pool.length) return;
    const batch = pool.slice(0, 40);
    let cancelled = false;
    setIsTranslatingSerp(true);
    fetch('/api/translate/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: batch, targetLang: 'ar' }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled || !Array.isArray(data?.translations)) return;
        setTranslatedSerpMap((prev) => {
          const next = { ...prev };
          batch.forEach((orig, idx) => {
            const tr = data.translations[idx];
            if (typeof tr === 'string' && tr.trim()) {
              next[orig] = tr.trim();
            }
          });
          return next;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsTranslatingSerp(false);
      });

    return () => {
      cancelled = true;
    };
  }, [translateSerpAr, committedQuery, webResults, imageResults, videoResults, relatedSearches, aiText, translatedSerpMap]);

  // Surface colors matching screenshot (crisp white web SERP) with optional dark mode
  const bgPage = isLightTheme ? 'bg-white text-[#202124]' : 'bg-[#0b101d] text-slate-100';
  const bgHeader = isLightTheme ? 'bg-white border-[#dadce0]' : 'bg-[#0f172a] border-slate-800';
  const bgCard = isLightTheme ? 'bg-white border-[#dadce0]' : 'bg-[#0f172a] border-slate-800';
  const bgPill = isLightTheme
    ? 'bg-white border-[#dfe1e5] shadow-[0_2px_8px_rgba(32,33,36,0.08)]'
    : 'bg-[#1e293b] border-slate-700';
  const linkTitleCls = isLightTheme
    ? 'text-[#1a0dab] hover:underline'
    : 'text-[#8ab4f8] hover:underline';
  const mutedText = isLightTheme ? 'text-[#5f6368]' : 'text-slate-400';
  const urlText = isLightTheme ? 'text-[#4d5156]' : 'text-emerald-400/90';
  const dividerCls = isLightTheme ? 'border-[#ebebeb]' : 'border-slate-800/80';

  const renderResultCard = (item: SerpWebResult, idx: number) => {
    let displayUrl = item.url;
    try {
      const parsed = new URL(item.url);
      displayUrl = `${parsed.protocol}//${parsed.hostname}${parsed.pathname !== '/' ? parsed.pathname.slice(0, 32) : ''}`;
    } catch {
      displayUrl = item.domain || item.url;
    }

    const isMenuOpen = openMenuUrl === item.url;
    const fileCat = detectFileCategoryFromUrl(item.url);
    const siteClass = classifySiteUrl(item.url, item.title);
    const displayTitle = trText(item.title);
    const displaySnippet = trText(item.snippet);
    const guessFileName = (() => {
      const seg = item.url.split('/').pop()?.split('?')[0] || '';
      if (seg.includes('.')) return seg.slice(0, 64);
      const ext = fileCat === 'video' ? '.mp4' : fileCat === 'image' ? '.jpg' : '.pdf';
      return `${(item.title || 'document').replace(/[^\w\u0600-\u06FF.-]+/g, '_').slice(0, 40)}${ext}`;
    })();

    return (
      <article
        key={`${item.url}-${idx}`}
        className={`py-3.5 px-4 border-b ${dividerCls} transition ${
          isLightTheme ? 'hover:bg-[#f8f9fa]' : 'hover:bg-slate-900/50'
        }`}
      >
        {/* Top Row: Favicon + Site Name + URL + 3-dot Menu */}
        <div className="flex items-center justify-between gap-2 mb-1">
          <button
            type="button"
            onClick={() => handleOpenLiveUrl(item.url, item.title)}
            className={`flex items-center gap-2.5 min-w-0 flex-1 ${alignCls}`}
          >
            <FaviconImg domain={item.domain} isLight={isLightTheme} />
            <div className="min-w-0 leading-tight">
              <div
                dir="auto"
                className={`text-[13px] font-medium truncate ${
                  isLightTheme ? 'text-[#202124]' : 'text-slate-200'
                }`}
              >
                {item.siteName || item.domain}
              </div>
              <div
                className={`text-[11.5px] truncate font-mono ${alignCls} ${urlText}`}
                dir="ltr"
              >
                {displayUrl}
              </div>
            </div>
          </button>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenuUrl(isMenuOpen ? null : item.url);
              }}
              className={`p-1.5 rounded-full transition ${
                isLightTheme ? 'text-[#5f6368] hover:bg-slate-100' : 'text-slate-400 hover:bg-slate-800'
              }`}
              title={t.menuOptions}
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {isMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute ${isRtl ? 'left-0' : 'right-0'} top-8 z-30 w-52 rounded-xl border shadow-xl py-1 text-xs ${
                  isLightTheme
                    ? 'bg-white border-slate-200 text-slate-800'
                    : 'bg-[#0f172a] border-slate-700 text-slate-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleOpenLiveUrl(item.url, item.title)}
                  className={`w-full px-3 py-2 flex items-center gap-2 ${alignCls} ${
                    isLightTheme ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span>{t.openDirect}</span>
                </button>
                {onSaveDownload && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuUrl(null);
                      onSaveDownload(item.url, guessFileName, fileCat || 'document');
                    }}
                    className={`w-full px-3 py-2 flex items-center gap-2 ${alignCls} ${
                      isLightTheme ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{t.downloadMedia}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyLink(item.url)}
                  className={`w-full px-3 py-2 flex items-center gap-2 ${alignCls} ${
                    isLightTheme ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                  }`}
                >
                  {copiedUrl === item.url ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <span>{copiedUrl === item.url ? t.copied : t.copyLink}</span>
                </button>
                {onSummarize && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuUrl(null);
                      onSummarize(`${item.title}\n${item.snippet}\n${item.url}`, item.title);
                    }}
                    className={`w-full px-3 py-2 flex items-center gap-2 ${alignCls} ${
                      isLightTheme ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>{t.summarizeAi}</span>
                  </button>
                )}
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpenMenuUrl(null)}
                  className={`w-full px-3 py-2 flex items-center gap-2 ${alignCls} ${
                    isLightTheme ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{t.openExternal}</span>
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Content Row (with optional thumbnail for books/articles) */}
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <button
              type="button"
              onClick={() => handleOpenLiveUrl(item.url, item.title)}
              dir="auto"
              className={`text-[18px] leading-snug font-medium block w-full ${
                ARABIC_CHAR_RE.test(displayTitle) ? 'text-right' : isRtl ? 'text-left' : 'text-left'
              } ${linkTitleCls}`}
            >
              {displayTitle}
            </button>

            {siteClass.requiresNotice && siteClass.category !== 'web' && (
              <div className="mt-1 flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                    siteClass.category === 'adult'
                      ? isLightTheme
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-rose-950/60 border-rose-800/60 text-rose-300'
                      : siteClass.category === 'video'
                      ? isLightTheme
                        ? 'bg-purple-50 border-purple-200 text-purple-700'
                        : 'bg-purple-950/60 border-purple-800/60 text-purple-300'
                      : siteClass.category === 'media_stock'
                      ? isLightTheme
                        ? 'bg-amber-50 border-amber-200 text-amber-700'
                        : 'bg-amber-950/60 border-amber-800/60 text-amber-300'
                      : isLightTheme
                      ? 'bg-cyan-50 border-cyan-200 text-cyan-700'
                      : 'bg-cyan-950/60 border-cyan-800/60 text-cyan-300'
                  }`}
                >
                  {effectiveLang === 'en' ? siteClass.labelEn : siteClass.labelAr}
                </span>
              </div>
            )}

            <p
              dir="auto"
              className={`mt-1 text-[13.5px] leading-relaxed line-clamp-3 ${mutedText}`}
            >
              {item.date && (
                <span className={isLightTheme ? 'text-[#5f6368] font-medium' : 'text-slate-300 font-medium'}>
                  {item.date} —{' '}
                </span>
              )}
              {displaySnippet}
            </p>

            {fileCat && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOpenLiveUrl(item.url, item.title)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold flex items-center gap-1 transition ${
                    isLightTheme
                      ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                      : 'bg-sky-950/60 border-sky-700/60 text-sky-300 hover:bg-sky-900/60'
                  }`}
                >
                  <FileText className="w-3 h-3" />
                  <span>{t.quickDocPreview}</span>
                </button>
                {onSaveDownload && (
                  <button
                    type="button"
                    onClick={() => onSaveDownload(item.url, guessFileName, fileCat)}
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold flex items-center gap-1 transition ${
                      isLightTheme
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300 hover:bg-emerald-900/60'
                    }`}
                  >
                    <Download className="w-3 h-3" />
                    <span>{t.downloadMedia}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {item.thumbnail && (activeTab === 'books' || item.source === 'book') && (
            <button
              type="button"
              onClick={() => handleOpenLiveUrl(item.url, item.title)}
              className="w-16 h-22 rounded-lg overflow-hidden shrink-0 border border-slate-200 bg-slate-100"
            >
              <ProxyResilientImg
                primaryUrl={item.thumbnail}
                alt={item.title}
                unlocked={manualUnlocked}
                preferProxy={true}
                className="w-full h-full object-cover"
              />
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div dir={serpDir} className={`flex-1 flex flex-col min-h-0 overflow-hidden ${alignCls} ${bgPage}`}>
      {/* Sticky Google-style Mobile/Desktop SERP Header */}
      <header className={`sticky top-0 z-20 border-b ${bgHeader} shrink-0`}>
        <div className="max-w-3xl mx-auto px-3 sm:px-4 pt-2.5 pb-0 space-y-2.5">
          {/* Top Brand + Controls Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowGatewayBar((v) => !v)}
              className={`p-2 rounded-full transition flex items-center gap-1 text-xs font-medium shrink-0 ${
                isLightTheme ? 'text-[#444746] hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-800'
              }`}
              title={t.gatewayTooltip}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden sm:inline">{t.gatewayBtn}</span>
            </button>

            {/* Clean Wordmark */}
            <button
              type="button"
              onClick={() => {
                setCommittedQuery('');
                setQueryInput('');
                setSerpError(null);
              }}
              className="text-[22px] font-extrabold tracking-tight select-none flex items-center gap-0.5 shrink-0"
              dir="ltr"
            >
              <span className="text-[#4285F4]">G</span>
              <span className="text-[#EA4335]">o</span>
              <span className="text-[#FBBC05]">o</span>
              <span className="text-[#4285F4]">g</span>
              <span className="text-[#34A853]">l</span>
              <span className="text-[#EA4335]">e</span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Instant Arabic SERP Translation Toggle */}
              <button
                type="button"
                onClick={handleToggleTranslateSerpAr}
                title={t.translateSerpTooltip}
                className={`px-2 py-1 rounded-full border text-[10.5px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                  translateSerpAr
                    ? 'bg-[#1a73e8] border-[#1a73e8] text-white shadow-sm'
                    : isLightTheme
                    ? 'bg-[#f1f3f4] border-[#dadce0] text-[#3c4043] hover:text-[#1f1f1f]'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:text-white'
                }`}
              >
                {isTranslatingSerp ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                ) : (
                  <Languages className="w-3 h-3 shrink-0" />
                )}
                <span>{translateSerpAr ? t.translateSerpActive : t.translateSerpBtn}</span>
              </button>

              {/* Manual Unrestricted Approval Toggle */}
              <button
                type="button"
                onClick={() => handleToggleManualUnlock()}
                title={t.unlockTooltip}
                className={`px-2 py-1 rounded-full border text-[10.5px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                  manualUnlocked
                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                    : isLightTheme
                    ? 'bg-[#f1f3f4] border-[#dadce0] text-[#5f6368] hover:text-[#1f1f1f]'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {manualUnlocked ? (
                  <Unlock className="w-3 h-3 shrink-0" />
                ) : (
                  <Lock className="w-3 h-3 shrink-0" />
                )}
                <span>{manualUnlocked ? t.unlockOn : t.unlockOff}</span>
              </button>

              {/* Real SafeSearch OFF Toggle */}
              <button
                type="button"
                onClick={() => handleToggleSafeSearchOff()}
                title={t.safeSearchTooltip}
                className={`px-2 py-1 rounded-full border text-[10.5px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                  safeSearchOff
                    ? 'bg-amber-600 border-amber-500 text-white shadow-sm'
                    : isLightTheme
                    ? 'bg-[#f1f3f4] border-[#dadce0] text-[#5f6368] hover:text-[#1f1f1f]'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {safeSearchOff ? (
                  <ShieldOff className="w-3 h-3 shrink-0" />
                ) : (
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {safeSearchOff ? t.safeSearchOffBtn : t.safeSearchOnBtn}
                </span>
              </button>

              {/* Language Selector Pill (Auto | AR | EN) */}
              <div
                title={t.langToggleTitle}
                className={`flex items-center rounded-full border p-0.5 text-[10.5px] font-bold ${
                  isLightTheme ? 'bg-[#f1f3f4] border-[#dadce0]' : 'bg-slate-800 border-slate-700'
                }`}
              >
                {(['auto', 'ar', 'en'] as SearchLangMode[]).map((mode) => {
                  const active = langMode === mode;
                  const label = mode === 'auto' ? t.langAuto : mode === 'ar' ? t.langAr : t.langEn;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleChangeLangMode(mode)}
                      className={`px-2 py-0.5 rounded-full transition whitespace-nowrap ${
                        active
                          ? 'bg-[#1a73e8] text-white shadow-sm'
                          : isLightTheme
                          ? 'text-[#5f6368] hover:text-[#1f1f1f]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setIsLightTheme((v) => !v)}
                className={`p-1.5 rounded-full transition ${
                  isLightTheme ? 'text-[#444746] hover:bg-slate-100' : 'text-amber-300 hover:bg-slate-800'
                }`}
                title={isLightTheme ? t.darkMode : t.lightMode}
              >
                {isLightTheme ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Search Pill Bar */}
          <form onSubmit={handleFormSubmit} className="relative">
            <div className={`flex items-center gap-2 rounded-full border px-3.5 py-2 transition ${bgPill}`}>
              <button
                type="submit"
                className={`shrink-0 ${mutedText}`}
                title={t.searchBtn}
              >
                <Search className="w-4 h-4" />
              </button>

              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder={t.searchPlaceholder}
                dir="auto"
                autoComplete="off"
                enterKeyHint="search"
                className={`flex-1 min-w-0 bg-transparent outline-none text-[15px] ${
                  isLightTheme ? 'text-[#202124] placeholder-[#70757a]' : 'text-slate-100 placeholder-slate-400'
                }`}
              />

              {queryInput && (
                <button
                  type="button"
                  onClick={() => setQueryInput('')}
                  className={`p-1 rounded-full transition shrink-0 ${
                    isLightTheme ? 'text-[#5f6368] hover:bg-slate-100' : 'text-slate-400 hover:bg-slate-700'
                  }`}
                  title={t.clearBtn}
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={handleVoiceSearch}
                className={`p-1 rounded-full transition shrink-0 ${
                  isListening
                    ? 'bg-rose-600 text-white animate-pulse'
                    : isLightTheme
                    ? 'text-[#4285F4] hover:bg-blue-50'
                    : 'text-sky-400 hover:bg-slate-700'
                }`}
                title={t.voiceBtn}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                disabled={isAnalyzingImage}
                className={`p-1 rounded-full transition shrink-0 ${
                  isLightTheme ? 'text-[#4285F4] hover:bg-blue-50' : 'text-sky-400 hover:bg-slate-700'
                }`}
                title={t.imageBtn}
              >
                {isAnalyzingImage ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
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
          </form>

          {/* Optional Direct Engine Gateway Bar (opens full live site inside WebCanvas iframe) */}
          {showGatewayBar && onOpenUrlDirect && (
            <div
              className={`p-2.5 rounded-2xl border flex flex-wrap items-center gap-1.5 ${
                isLightTheme ? 'bg-[#f8f9fa] border-[#dadce0]' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <span className={`text-[11px] font-semibold ${isRtl ? 'ml-1' : 'mr-1'} ${mutedText}`}>
                {t.gatewayBarTitle}
              </span>
              {directEngines.map((eng) => (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => {
                    const q = queryInput.trim() || committedQuery;
                    onOpenUrlDirect(eng.buildUrl(q), q ? `${eng.label}: ${q}` : eng.label);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                    isLightTheme
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-[#1a73e8] hover:text-white hover:border-[#1a73e8]'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-sky-600 hover:text-white'
                  }`}
                >
                  {eng.label}
                </button>
              ))}
              {(networkIps.ipv4 || networkIps.ipv6) && (
                <span
                  dir="ltr"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                    isLightTheme
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-emerald-950/50 border-emerald-700/50 text-emerald-300'
                  }`}
                >
                  <Network className="w-3 h-3" />
                  <span>
                    {t.multiRouteBadge}
                    {networkIps.ipv4 ? ` • IPv4:${networkIps.ipv4}` : ''}
                    {networkIps.ipv6 ? ' • IPv6' : ''}
                  </span>
                </span>
              )}
            </div>
          )}

          {/* Voice / Vision Notice */}
          {notice && (
            <div className="px-3 py-1.5 rounded-xl bg-sky-600/10 border border-sky-500/30 text-sky-600 text-xs flex items-center gap-2">
              {(isListening || isAnalyzingImage) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{notice}</span>
            </div>
          )}

          {/* Scrollable Category Tabs (matches screenshot exact order) */}
          <nav
            className="flex items-center gap-5 overflow-x-auto no-scrollbar pt-0.5"
            aria-label={t.tabsAria}
          >
            {tabsList.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className={`relative pb-2.5 pt-1 text-[13.5px] whitespace-nowrap transition shrink-0 ${
                    isActive
                      ? isLightTheme
                        ? 'font-bold text-[#1f1f1f]'
                        : 'font-bold text-white'
                      : isLightTheme
                      ? 'font-medium text-[#5f6368] hover:text-[#1f1f1f]'
                      : 'font-medium text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span
                      className={`absolute inset-x-0 bottom-0 h-[3px] rounded-t-full ${
                        isLightTheme ? 'bg-[#1f1f1f]' : 'bg-sky-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Scrollable Main Results Body */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto pb-12">
          {/* Empty Home State (when no query has been searched yet) */}
          {!committedQuery && !loading && (
            <div className="px-4 py-8 space-y-6">
              <div className="text-center space-y-2">
                <p className={`text-sm ${mutedText}`}>{t.homeSubtitle}</p>
              </div>

              {/* Direct Engine Shortcuts */}
              {onOpenUrlDirect && (
                <div className="space-y-2">
                  <h3 className={`text-xs font-bold ${mutedText}`}>{t.directEnginesTitle}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {directEngines.map((eng) => (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => onOpenUrlDirect(eng.buildUrl(''), eng.label)}
                        className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                          isLightTheme
                            ? 'bg-[#f8f9fa] border-[#dadce0] text-[#1f1f1f] hover:bg-blue-50 hover:border-blue-300'
                            : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-sky-500/50'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5 text-[#4285F4]" />
                        <span>{eng.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Popular Queries */}
              <div className="space-y-2">
                <h3 className={`text-xs font-bold ${mutedText}`}>{t.quickTopicsTitle}</h3>
                <div className={`rounded-2xl border overflow-hidden divide-y ${bgCard} ${dividerCls}`}>
                  {quickTopics.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => executeSearch(topic, 'all')}
                      className={`w-full px-4 py-3 flex items-center justify-between text-[14px] transition ${alignCls} ${
                        isLightTheme ? 'hover:bg-[#f8f9fa]' : 'hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="font-medium" dir="auto">{topic}</span>
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          isLightTheme ? 'bg-[#f1f3f4] text-[#5f6368]' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        <Search className="w-4 h-4" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Search History */}
              {searchHistory.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className={`text-xs font-bold flex items-center gap-1.5 ${mutedText}`}>
                      <Clock className="w-3.5 h-3.5" />
                      <span>{t.historyTitle}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={onClearHistory}
                      className="text-[11px] text-rose-500 hover:underline flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{t.clearHistory}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {searchHistory.map((item, idx) => (
                      <button
                        key={`${item}-${idx}`}
                        type="button"
                        dir="auto"
                        onClick={() => executeSearch(item, 'all')}
                        className={`px-3 py-1.5 rounded-full border text-xs transition ${
                          isLightTheme
                            ? 'bg-[#f1f3f4] border-[#dadce0] text-[#3c4043] hover:bg-slate-200'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && committedQuery && (
            <div className="px-4 py-6 space-y-5 animate-pulse">
              <div className="flex items-center gap-2 text-xs font-medium text-[#4285F4]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {t.loadingText} &ldquo;{committedQuery}&rdquo;...
                </span>
              </div>
              {[1, 2, 3].map((i) => (
                <div key={i} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className={`w-7 h-7 rounded-full ${isLightTheme ? 'bg-slate-200' : 'bg-slate-800'}`} />
                    <div className={`h-3 w-36 rounded ${isLightTheme ? 'bg-slate-200' : 'bg-slate-800'}`} />
                  </div>
                  <div className={`h-4 w-3/4 rounded ${isLightTheme ? 'bg-slate-200' : 'bg-slate-800'}`} />
                  <div className={`h-3 w-full rounded ${isLightTheme ? 'bg-slate-100' : 'bg-slate-800/60'}`} />
                </div>
              ))}
            </div>
          )}

          {/* Error Banner */}
          {!loading && serpError && (
            <div className="m-4 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-rose-600 flex items-start gap-3 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="font-bold">{t.errorTitle}</p>
                <p className="text-xs opacity-90">{serpError}</p>
                {onOpenUrlDirect && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenUrlDirect(
                        `https://www.bing.com/search?q=${encodeURIComponent(committedQuery)}&mkt=${
                          effectiveLang === 'en' ? 'en-US' : 'ar-SA'
                        }${safeSearchOff ? '&adlt=off' : ''}`,
                        `Bing: ${committedQuery}`
                      )
                    }
                    className="px-3 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-semibold"
                  >
                    {t.openBingBtn}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* === RESULTS BODY === */}
          {!loading && committedQuery && !serpError && (
            <>
              {/* One-Tap Manual Approval Banner when filtered/restricted media is detected */}
              {!manualUnlocked &&
                (imageResults.some((i) => isRestrictedMediaUrl(i.thumbUrl) || isRestrictedMediaUrl(i.imageUrl)) ||
                  ((activeTab === 'images' || activeTab === 'videos' || activeTab === 'shorts') &&
                    imageResults.length === 0 &&
                    videoResults.length === 0)) && (
                  <div
                    className={`mx-3 mt-3 p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isLightTheme
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : 'bg-amber-950/30 border-amber-700/50 text-amber-100'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Lock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold">{t.unlockBannerTitle}</p>
                        <p className="text-[11px] opacity-85 leading-relaxed">{t.unlockBannerDesc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleManualUnlock(true)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 shadow-sm transition"
                    >
                      {t.unlockBannerBtn}
                    </button>
                  </div>
                )}

              {/* 1. IMAGES TAB */}
              {activeTab === 'images' && (
                <div className="px-3 py-3 space-y-3">
                  {imageResults.length === 0 ? (
                    <div className={`p-8 text-center text-sm space-y-3 ${mutedText}`}>
                      <ImageIcon className="w-8 h-8 mx-auto opacity-50" />
                      <p>{t.noImages}</p>
                      {!manualUnlocked && (
                        <button
                          type="button"
                          onClick={() => handleToggleManualUnlock(true)}
                          className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                        >
                          {t.unlockBannerBtn}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {imageResults.map((img, idx) => {
                        const needsApproval =
                          !manualUnlocked &&
                          (isRestrictedMediaUrl(img.thumbUrl) || isRestrictedMediaUrl(img.imageUrl));
                        return (
                          <button
                            key={`${img.imageUrl}-${idx}`}
                            type="button"
                            onClick={() =>
                              needsApproval ? handleToggleManualUnlock(true) : setActiveImage(img)
                            }
                            className={`group rounded-xl overflow-hidden border transition ${alignCls} ${bgCard}`}
                          >
                            <div className="relative aspect-square bg-slate-200/60 overflow-hidden">
                              {needsApproval ? (
                                <div className="w-full h-full bg-slate-900/90 text-slate-100 flex flex-col items-center justify-center p-3 text-center gap-2">
                                  <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                                    <Lock className="w-4 h-4" />
                                  </div>
                                  <span className="text-[11px] font-bold leading-snug">
                                    {t.cardRestrictedLabel}
                                  </span>
                                </div>
                              ) : (
                                <ProxyResilientImg
                                  primaryUrl={img.thumbUrl || img.imageUrl}
                                  fallbackUrl={img.imageUrl}
                                  alt={img.title}
                                  unlocked={manualUnlocked}
                                  preferProxy={true}
                                  className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                                />
                              )}
                            </div>
                            <div className="p-2 space-y-0.5">
                              <p className={`text-[11px] truncate font-medium ${mutedText}`} dir="ltr">
                                {img.domain}
                              </p>
                              <p dir="auto" className="text-[12px] line-clamp-1 font-medium">
                                {trText(img.title)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 2. VIDEOS & SHORTS TABS */}
              {(activeTab === 'videos' || activeTab === 'shorts') && (
                <div className="px-3 py-3 space-y-3">
                  {videoResults.length === 0 ? (
                    <div className={`p-8 text-center text-sm space-y-3 ${mutedText}`}>
                      <Video className="w-8 h-8 mx-auto opacity-50" />
                      <p>{t.noVideos}</p>
                      {!manualUnlocked && (
                        <button
                          type="button"
                          onClick={() => handleToggleManualUnlock(true)}
                          className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                        >
                          {t.unlockBannerBtn}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className={activeTab === 'shorts' ? 'grid grid-cols-2 sm:grid-cols-3 gap-3' : 'space-y-3'}>
                      {videoResults.map((vid, idx) => {
                        const isDirectVid = /\.(mp4|webm|mov|m4v|mkv)(\?|$)/i.test(vid.url);
                        const openVideoItem = () =>
                          vid.youtubeId || isDirectVid
                            ? setActiveVideo(vid)
                            : handleOpenLiveUrl(vid.url, vid.title);
                        const vidFileName =
                          vid.url.split('/').pop()?.split('?')[0] ||
                          `${(vid.title || 'video').replace(/[^\w\u0600-\u06FF.-]+/g, '_').slice(0, 40)}.mp4`;

                        return (
                          <div
                            key={`${vid.url}-${idx}`}
                            className={`rounded-2xl border overflow-hidden transition ${bgCard} ${
                              activeTab === 'shorts' ? 'flex flex-col' : 'flex flex-row gap-3 p-2.5'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={openVideoItem}
                              className={`relative shrink-0 bg-slate-900 overflow-hidden group ${
                                activeTab === 'shorts'
                                  ? 'w-full aspect-[9/14]'
                                  : 'w-36 sm:w-44 aspect-video rounded-xl'
                              }`}
                            >
                              {vid.thumbnail ? (
                                <ProxyResilientImg
                                  primaryUrl={vid.thumbnail}
                                  alt={vid.title}
                                  unlocked={manualUnlocked}
                                  preferProxy={true}
                                  className="w-full h-full object-cover group-hover:scale-105 transition"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-400">
                                  <Play className="w-7 h-7" />
                                </div>
                              )}
                              <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                                <div className="w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center">
                                  <Play className="w-4 h-4 fill-white ml-0.5" />
                                </div>
                              </div>
                              {vid.duration && (
                                <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono">
                                  {vid.duration}
                                </span>
                              )}
                            </button>

                            <div className={`min-w-0 flex-1 flex flex-col justify-between ${activeTab === 'shorts' ? 'p-2.5' : 'py-0.5'}`}>
                              <button
                                type="button"
                                dir="auto"
                                onClick={openVideoItem}
                                className={`text-[14.5px] font-semibold leading-snug line-clamp-2 ${alignCls} ${linkTitleCls}`}
                              >
                                {trText(vid.title)}
                              </button>
                              <div className={`mt-1.5 flex items-center justify-between gap-2 text-[11.5px] ${mutedText}`}>
                                <div className="min-w-0 space-y-0.5">
                                  {vid.channel && <p dir="auto" className="truncate font-medium">{vid.channel}</p>}
                                  <p className={`truncate ${alignCls}`} dir="ltr">
                                    {vid.domain}
                                  </p>
                                </div>
                                {onSaveDownload && (
                                  <button
                                    type="button"
                                    onClick={() => onSaveDownload(vid.url, vidFileName, 'video')}
                                    className={`p-1.5 rounded-lg border shrink-0 transition ${
                                      isLightTheme
                                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-emerald-400'
                                    }`}
                                    title={t.downloadMedia}
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 3. AI MODE TAB (Full Expanded Overview First) */}
              {activeTab === 'ai' && (
                <div className="px-4 py-4 space-y-4">
                  <div
                    className={`rounded-2xl border p-4 space-y-3 ${
                      isLightTheme
                        ? 'bg-gradient-to-b from-[#f0f4ff] to-white border-[#d3e3fd]'
                        : 'bg-gradient-to-b from-sky-950/40 to-[#0f172a] border-sky-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[14px] font-bold">
                        <Sparkles className="w-4 h-4 text-[#4285F4]" />
                        <span>{t.aiModeTitle}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onTranslate && aiText && (
                          <button
                            type="button"
                            onClick={() => onTranslate(aiText)}
                            className={`px-2.5 py-1 rounded-full border text-[11px] flex items-center gap-1 ${
                              isLightTheme ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-800 border-slate-700 text-slate-200'
                            }`}
                          >
                            <Languages className="w-3 h-3" />
                            <span>{t.translate}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {aiText ? (
                      renderOverviewMarkdown(
                        translateSerpAr ? translatedSerpMap[aiText.slice(0, 1400).trim()] || aiText : aiText,
                        isLightTheme,
                        translateSerpAr ? 'rtl' : serpDir
                      )
                    ) : (
                      <p className={`text-sm ${mutedText}`}>{t.noOverview}</p>
                    )}
                  </div>

                  {webResults.length > 0 && (
                    <div className="space-y-1">
                      <h3 className={`text-xs font-bold px-1 ${mutedText}`}>{t.sourcesUsed}</h3>
                      {webResults.slice(0, 6).map(renderResultCard)}
                    </div>
                  )}
                </div>
              )}

              {/* 4. ALL / NEWS / WEB / BOOKS / FINANCE TABS */}
              {activeTab !== 'images' && activeTab !== 'videos' && activeTab !== 'shorts' && activeTab !== 'ai' && (
                <div>
                  {/* Tab Context Banner for News / Finance / Books */}
                  {(activeTab === 'news' || activeTab === 'finance' || activeTab === 'books') && (
                    <div className={`px-4 py-2 border-b text-xs font-semibold flex items-center gap-1.5 ${dividerCls} ${mutedText}`}>
                      {activeTab === 'news' && <Newspaper className="w-3.5 h-3.5 text-[#4285F4]" />}
                      {activeTab === 'finance' && <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />}
                      {activeTab === 'books' && <BookOpen className="w-3.5 h-3.5 text-amber-500" />}
                      <span>
                        {activeTab === 'news' && t.newsBanner}
                        {activeTab === 'finance' && t.financeBanner}
                        {activeTab === 'books' && t.booksBanner}
                      </span>
                    </div>
                  )}

                  {/* First Result Card (exact screenshot order: primary result on top) */}
                  {webResults.length > 0 && renderResultCard(webResults[0], 0)}

                  {/* Related Searches Block */}
                  {activeTab === 'all' && relatedSearches.length > 0 && (
                    <section className={`py-3 px-4 border-b ${dividerCls}`}>
                      <h2
                        className={`text-[18px] font-medium mb-2 ${
                          isLightTheme ? 'text-[#202124]' : 'text-slate-100'
                        }`}
                      >
                        {t.relatedTitle}
                      </h2>
                      <div className={`divide-y ${dividerCls}`}>
                        {relatedSearches.slice(0, 6).map((rel, idx) => (
                          <button
                            key={`${rel}-${idx}`}
                            type="button"
                            onClick={() => executeSearch(rel, 'all')}
                            className={`w-full py-3 flex items-center justify-between gap-3 transition ${alignCls} ${
                              isLightTheme ? 'hover:bg-[#f8f9fa]' : 'hover:bg-slate-900/50'
                            }`}
                          >
                            <span
                              dir="auto"
                              className={`text-[15px] font-medium ${
                                isLightTheme ? 'text-[#202124]' : 'text-slate-200'
                              }`}
                            >
                              {trText(rel)}
                            </span>
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                isLightTheme ? 'bg-[#f1f3f4] text-[#5f6368]' : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              <Search className="w-4 h-4" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* AI Overview Card */}
                  {activeTab === 'all' && aiText && (
                    <section
                      className={`px-4 py-4 border-b ${dividerCls} ${
                        isLightTheme
                          ? 'bg-gradient-to-b from-[#fafbff] to-white'
                          : 'bg-gradient-to-b from-sky-950/20 to-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-[#4285F4]" />
                          <h2
                            className={`text-[14.5px] font-semibold ${
                              isLightTheme ? 'text-[#202124]' : 'text-slate-100'
                            }`}
                          >
                            {t.aiOverviewTitle}
                          </h2>
                        </div>
                        {onTranslate && (
                          <button
                            type="button"
                            onClick={() => onTranslate(aiText)}
                            className={`text-[11px] flex items-center gap-1 ${mutedText} hover:underline`}
                          >
                            <Languages className="w-3 h-3" />
                            <span>{t.translate}</span>
                          </button>
                        )}
                      </div>

                      <div className={`relative ${overviewExpanded ? '' : 'max-h-[210px] overflow-hidden'}`}>
                        {renderOverviewMarkdown(
                          translateSerpAr ? translatedSerpMap[aiText.slice(0, 1400).trim()] || aiText : aiText,
                          isLightTheme,
                          translateSerpAr ? 'rtl' : serpDir
                        )}
                        {!overviewExpanded && (
                          <div
                            className={`absolute inset-x-0 bottom-0 h-16 pointer-events-none ${
                              isLightTheme
                                ? 'bg-gradient-to-t from-white via-white/85 to-transparent'
                                : 'bg-gradient-to-t from-[#0b101d] via-[#0b101d]/85 to-transparent'
                            }`}
                          />
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setOverviewExpanded((v) => !v)}
                        className={`mt-3 w-full py-2.5 rounded-full border text-[13.5px] font-medium flex items-center justify-center gap-1.5 transition ${
                          isLightTheme
                            ? 'bg-white border-[#c2d4f8] text-[#1f1f1f] hover:bg-[#f0f4ff]'
                            : 'bg-slate-900 border-sky-700/60 text-slate-100 hover:bg-slate-800'
                        }`}
                      >
                        <span>{overviewExpanded ? t.showLess : t.showMore}</span>
                        {overviewExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </section>
                  )}

                  {/* Inline Image Carousel Preview on 'all' */}
                  {activeTab === 'all' && imageResults.length > 0 && (
                    <section className={`py-3.5 px-4 border-b ${dividerCls} space-y-2.5`}>
                      <div className="flex items-center justify-between">
                        <h3 className="text-[16px] font-medium">{t.imagesTitle}</h3>
                        <button
                          type="button"
                          onClick={() => handleSelectTab('images')}
                          className="text-xs font-semibold text-[#1a73e8] hover:underline"
                        >
                          {t.viewAll}
                        </button>
                      </div>
                      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                        {imageResults.slice(0, 6).map((img, idx) => {
                          const needsApproval =
                            !manualUnlocked &&
                            (isRestrictedMediaUrl(img.thumbUrl) || isRestrictedMediaUrl(img.imageUrl));
                          return (
                            <button
                              key={`${img.imageUrl}-${idx}`}
                              type="button"
                              onClick={() =>
                                needsApproval ? handleToggleManualUnlock(true) : setActiveImage(img)
                              }
                              className={`w-32 h-28 rounded-xl overflow-hidden shrink-0 border ${
                                isLightTheme ? 'border-slate-200 bg-slate-100' : 'border-slate-800 bg-slate-900'
                              }`}
                            >
                              {needsApproval ? (
                                <div className="w-full h-full bg-slate-900/90 text-slate-100 flex flex-col items-center justify-center p-2 text-center gap-1">
                                  <Lock className="w-4 h-4 text-amber-400" />
                                  <span className="text-[10px] font-bold leading-tight">
                                    {t.unlockBannerBtn}
                                  </span>
                                </div>
                              ) : (
                                <ProxyResilientImg
                                  primaryUrl={img.thumbUrl || img.imageUrl}
                                  fallbackUrl={img.imageUrl}
                                  alt={img.title}
                                  unlocked={manualUnlocked}
                                  preferProxy={true}
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Inline Videos Preview on 'all' */}
                  {activeTab === 'all' && videoResults.length > 0 && (
                    <section className={`py-3.5 px-4 border-b ${dividerCls} space-y-2.5`}>
                      <div className="flex items-center justify-between">
                        <h3 className="text-[16px] font-medium">{t.videosTitle}</h3>
                        <button
                          type="button"
                          onClick={() => handleSelectTab('videos')}
                          className="text-xs font-semibold text-[#1a73e8] hover:underline"
                        >
                          {t.viewAll}
                        </button>
                      </div>
                      <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                        {videoResults.slice(0, 5).map((vid, idx) => {
                          const isDirectVid = /\.(mp4|webm|mov|m4v|mkv)(\?|$)/i.test(vid.url);
                          return (
                            <button
                              key={`${vid.url}-${idx}`}
                              type="button"
                              onClick={() =>
                                vid.youtubeId || isDirectVid
                                  ? setActiveVideo(vid)
                                  : handleOpenLiveUrl(vid.url, vid.title)
                              }
                              className={`w-48 rounded-xl overflow-hidden shrink-0 border ${alignCls} ${bgCard}`}
                            >
                              <div className="relative aspect-video bg-slate-900">
                                {vid.thumbnail && (
                                  <ProxyResilientImg
                                    primaryUrl={vid.thumbnail}
                                    alt={vid.title}
                                    unlocked={manualUnlocked}
                                    preferProxy={true}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                                <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                                  <div className="w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center">
                                    <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                                  </div>
                                </div>
                                {vid.duration && (
                                  <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono">
                                    {vid.duration}
                                  </span>
                                )}
                              </div>
                              <div className="p-2">
                                <p dir="auto" className="text-[12px] font-medium line-clamp-2 leading-snug">
                                  {trText(vid.title)}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Remaining Web Results */}
                  {webResults.slice(1).map((item, idx) => renderResultCard(item, idx + 1))}

                  {webResults.length === 0 && (
                    <div className={`p-8 text-center text-sm space-y-3 ${mutedText}`}>
                      <p>{t.noResults}</p>
                      {onOpenUrlDirect && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenUrlDirect(
                              `https://www.bing.com/search?q=${encodeURIComponent(committedQuery)}&mkt=${
                                effectiveLang === 'en' ? 'en-US' : 'ar-SA'
                              }${safeSearchOff ? '&adlt=off' : ''}`,
                              `Bing: ${committedQuery}`
                            )
                          }
                          className="px-4 py-2 rounded-full bg-[#1a73e8] text-white text-xs font-semibold"
                        >
                          {t.openFullGateway}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Direct Full Engine Gateway Footer Strip */}
                  {onOpenUrlDirect && webResults.length > 0 && (
                    <div className="px-4 pt-5 pb-3 space-y-2">
                      <p className={`text-xs font-semibold ${mutedText}`}>
                        {t.footerGatewayTitle}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {directEngines.map((eng) => (
                          <button
                            key={eng.id}
                            type="button"
                            onClick={() =>
                              onOpenUrlDirect(eng.buildUrl(committedQuery), `${eng.label}: ${committedQuery}`)
                            }
                            className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
                              isLightTheme
                                ? 'bg-[#f1f3f4] border-[#dadce0] text-[#3c4043] hover:bg-[#1a73e8] hover:text-white'
                                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-sky-600 hover:text-white'
                            }`}
                          >
                            {eng.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Inline YouTube & Direct HTML5 Video Player Modal */}
      {activeVideo && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setActiveVideo(null)}
        >
          <div
            className="w-full max-w-3xl bg-[#0f172a] border border-slate-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 text-white">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{activeVideo.title}</p>
                {activeVideo.channel && (
                  <p className="text-[11px] text-slate-400 truncate">{activeVideo.channel}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                className="p-1.5 rounded-full hover:bg-slate-800 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-video bg-black">
              {activeVideo.youtubeId ? (
                <iframe
                  src={`https://www.youtube.com/embed/${encodeURIComponent(activeVideo.youtubeId)}?autoplay=1&rel=0`}
                  title={activeVideo.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <video
                  src={`/api/media?url=${encodeURIComponent(activeVideo.url)}&inline=1${manualUnlocked ? '&unlock=1' : ''}`}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full"
                />
              )}
            </div>
            <div className="p-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const u = activeVideo.url;
                  const title = activeVideo.title;
                  setActiveVideo(null);
                  handleOpenLiveUrl(u, title);
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{t.openOriginalInApp}</span>
              </button>
              {onSaveDownload && (
                <button
                  type="button"
                  onClick={() => {
                    const seg = activeVideo.url.split('/').pop()?.split('?')[0] || '';
                    const name = seg.includes('.') ? seg : `${(activeVideo.title || 'video').slice(0, 32)}.mp4`;
                    onSaveDownload(activeVideo.url, name, 'video');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.downloadMedia}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inline Image Lightbox Modal */}
      {activeImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setActiveImage(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#0f172a] border border-slate-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 text-white">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{activeImage.title}</p>
                <p className="text-[11px] text-slate-400 truncate">{activeImage.domain}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveImage(null)}
                className="p-1.5 rounded-full hover:bg-slate-800 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[60vh] min-h-[200px] overflow-hidden">
              <ProxyResilientImg
                primaryUrl={activeImage.imageUrl}
                fallbackUrl={activeImage.thumbUrl}
                alt={activeImage.title}
                unlocked={manualUnlocked}
                preferProxy={true}
                className="max-w-full max-h-[60vh] object-contain"
              />
            </div>
            <div className="p-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const url = activeImage.sourceUrl;
                  const title = activeImage.title;
                  setActiveImage(null);
                  handleOpenLiveUrl(url, title);
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{t.openOriginalInApp}</span>
              </button>
              {onSaveDownload && (
                <button
                  type="button"
                  onClick={() => {
                    const seg = activeImage.imageUrl.split('/').pop()?.split('?')[0] || '';
                    const name = seg.includes('.') ? seg : `${(activeImage.title || 'image').slice(0, 32)}.jpg`;
                    onSaveDownload(activeImage.imageUrl, name, 'image');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.downloadMedia}</span>
                </button>
              )}
              <a
                href={activeImage.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t.externalShort}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
