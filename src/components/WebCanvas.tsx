import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  Unlock,
  ShieldCheck,
  BookOpen,
  Sparkles,
  Languages,
  ZoomIn,
  ZoomOut,
  ExternalLink,
  RotateCw,
  Loader2,
  Globe,
  Clock,
  User,
  ArrowRight,
  Smartphone,
  Monitor,
  AlertTriangle,
  Download,
  CheckCircle2,
  ShieldAlert,
  ShieldOff,
  Network,
  FileDown,
  Video as VideoIcon,
  Image as ImageIcon,
} from 'lucide-react';
import { BrowserTab } from '../types/browser';
import { classifySiteUrl, SiteClassification } from '../utils/siteClassifier';

interface WebCanvasProps {
  activeTab: BrowserTab;
  secondTab?: BrowserTab;
  isSplitView: boolean;
  isReaderMode: boolean;
  onToggleReaderMode: () => void;
  onSummarize: (content: string, title: string) => void;
  onTranslate: (text: string) => void;
  onNavigateInTab?: (tabId: string, url: string, title?: string) => void;
  onTabMetaUpdate?: (tabId: string, url: string, title?: string) => void;
  onBackToSearch?: () => void;
  onSaveDownload?: (url: string, fileName: string, category: 'video' | 'image' | 'document') => void;
}

type WebDisplayLang = 'auto' | 'ar' | 'en';
type ReaderDirOverride = 'auto' | 'rtl' | 'ltr';
type WebViewMode = 'desktop' | 'mobile';
type ConnectionRouteId = 'auto' | 'ipv4' | 'ipv6' | 'firefox' | 'safari';

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

function getSearchEngines(lang: 'ar' | 'en', safeSearchOff: boolean) {
  const mkt = lang === 'en' ? 'en-US' : 'ar-SA';
  const wikiHost = lang === 'en' ? 'en.wikipedia.org' : 'ar.wikipedia.org';
  return [
    {
      id: 'bing',
      label: 'Bing',
      buildUrl: (q: string) =>
        q
          ? `https://www.bing.com/search?q=${encodeURIComponent(q)}&mkt=${mkt}${safeSearchOff ? '&adlt=off' : ''}`
          : `https://www.bing.com/?mkt=${mkt}${safeSearchOff ? '&adlt=off' : ''}`,
    },
    {
      id: 'yandex',
      label: 'Yandex',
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

function getHostnameSafe(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

const CANVAS_TEXT = {
  ar: {
    resultsBtn: 'النتائج',
    resultsTooltip: 'العودة إلى نتائج البحث',
    enginesLabel: 'بوابة المحركات:',
    reloadTooltip: 'إعادة تحميل الصفحة',
    readerLabel: 'قراءة',
    readerTooltip: 'وضع القراءة',
    summarizeLabel: 'تلخيص',
    summarizeTooltip: 'تلخيص بالذكاء الاصطناعي',
    translateTooltip: 'ترجمة فورية',
    externalTooltip: 'فتح في تبويب مستقل خارج الإطار',
    langTitle: 'لغة عرض الموقع',
    langAuto: 'تلقائي',
    langAr: 'عربي',
    langEn: 'EN',
    mobileView: 'وضع الجوال',
    desktopView: 'وضع الويب',
    webModeTooltip: 'تفعيل أو تبديل وضع الويب الكامل (سطح المكتب) أو الجوال أثناء الاستعراض',
    loadingPrefix: 'جارٍ فتح',
    slowNotice: 'يستغرق الموقع وقتاً أطول للتحميل',
    retryBtn: 'إعادة المحاولة',
    openReaderBtn: 'وضع القراءة',
    openExternalBtn: 'فتح خارجياً',
    readerBanner: 'وضع القراءة المستخرج من الموقع الحي',
    readerLoading: 'جارٍ استخراج نص الصفحة...',
    readerErrorFallback: 'تعذر استخراج المقال',
    readerConnectError: 'تعذر الاتصال بالخادم',
    backToLive: 'العودة للعرض المباشر',
    openEngineHeading: 'افتح أي محرك بحث مباشرة داخل هذه النافذة:',
    gatewayNotice:
      'تعمل بوابة العبور عبر خادم Alaghalab مع حماية ضد طلبات النطاقات المحلية وعزل الإطار داخل بيئة Sandbox آمنة.',
    unlockOn: 'عرض حر ✓',
    unlockOff: 'مقيد',
    unlockTooltip: 'تفعيل أو إيقاف الموافقة اليدوية لعرض المواقع والوسائط المحظورة بدون قيود',
    downloadLabel: 'حفظ',
    downloadTooltip: 'تنزيل وحفظ المحتوى أو الملف في مدير التحميلات',
    translateArBtn: 'ترجمة للعربية',
    translateArActive: 'مترجم للعربية ✓',
    translateArTooltip: 'تفعيل أو إيقاف الترجمة الفورية لصفحة الويب إلى اللغة العربية',
    siteTypeLabel: 'نوع الموقع:',
    preNoticeTitle: 'تنبيه بنوع الموقع قبل العرض',
    approveAndViewBtn: 'موافقة وعرض بوضع الويب (بدون قيود)',
    approveAndTranslateBtn: 'موافقة + ترجمة فورية للعربية',
    alwaysApproveBtn: 'الموافقة الدائمة وتخطي التنبيه مستقبلاً',
    directDownloadFileBtn: 'تنزيل الملف مباشرة',
    translatingReader: 'جارٍ الترجمة الفورية للعربية...',
    safeSearchOffLabel: 'البحث الآمن: متوقف',
    safeSearchOnLabel: 'البحث الآمن: مفعّل',
    safeSearchTooltip: 'إيقاف البحث والتصفح الآمن بشكل حقيقي (ADLT=OFF / kp=-2 / safe=off)',
    routeTooltip: 'اختيار مسار الاتصال متعدد IP والمتصفحات لفك القيود',
    routeAuto: 'IP متعدد (تلقائي)',
    routeIpv4: 'IPv4 مباشر',
    routeIpv6: 'IPv6 مباشر',
    routeFirefox: 'مسار Firefox',
    routeSafari: 'مسار Safari',
  },
  en: {
    resultsBtn: 'Results',
    resultsTooltip: 'Back to search results',
    enginesLabel: 'Gateways:',
    reloadTooltip: 'Reload page',
    readerLabel: 'Reader',
    readerTooltip: 'Reader Mode',
    summarizeLabel: 'Summarize',
    summarizeTooltip: 'Summarize with AI',
    translateTooltip: 'Instant Arabic translation',
    externalTooltip: 'Open in a new external tab',
    langTitle: 'Website display language',
    langAuto: 'Auto',
    langAr: 'عربي',
    langEn: 'EN',
    mobileView: 'Mobile Mode',
    desktopView: 'Web Mode',
    webModeTooltip: 'Switch between Desktop Web Mode and Mobile Mode while browsing',
    loadingPrefix: 'Loading',
    slowNotice: 'This site is taking longer than usual to respond',
    retryBtn: 'Retry',
    openReaderBtn: 'Reader Mode',
    openExternalBtn: 'Open External',
    readerBanner: 'Reader Mode extracted from the live website',
    readerLoading: 'Extracting clean page text...',
    readerErrorFallback: 'Could not extract article content',
    readerConnectError: 'Failed to reach server',
    backToLive: 'Back to live view',
    openEngineHeading: 'Open any search engine directly inside this window:',
    gatewayNotice:
      'The Alaghalab gateway fetches pages server-side with SSRF protection and renders them inside a sandboxed iframe.',
    unlockOn: 'Unlocked ✓',
    unlockOff: 'Filtered',
    unlockTooltip: 'Toggle manual approval to open and view restricted sites & media without restrictions',
    downloadLabel: 'Save',
    downloadTooltip: 'Download & save file into Download Manager',
    translateArBtn: 'Translate AR',
    translateArActive: 'Arabic ON ✓',
    translateArTooltip: 'Toggle instant live Arabic translation for this page',
    siteTypeLabel: 'Site Type:',
    preNoticeTitle: 'Site Type Alert Before Display',
    approveAndViewBtn: 'Approve & Open in Web Mode (Unrestricted)',
    approveAndTranslateBtn: 'Approve + Instant Arabic Translation',
    alwaysApproveBtn: 'Always Approve & Skip Notice Next Time',
    directDownloadFileBtn: 'Download File Directly',
    translatingReader: 'Translating to Arabic...',
    safeSearchOffLabel: 'SafeSearch: OFF',
    safeSearchOnLabel: 'SafeSearch: ON',
    safeSearchTooltip: 'Disable SafeSearch & safe browsing filters (ADLT=OFF / kp=-2 / safe=off)',
    routeTooltip: 'Switch multi-IP egress & browser profile route',
    routeAuto: 'Multi-IP Auto',
    routeIpv4: 'Direct IPv4',
    routeIpv6: 'Direct IPv6',
    routeFirefox: 'Firefox Route',
    routeSafari: 'Safari Route',
  },
} as const;

function isExternalWebUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !parsed.hostname.endsWith('.internal')
    );
  } catch {
    return false;
  }
}

function extractQueryFromUrl(url: string, fallback?: string): string {
  if (fallback) return fallback;
  try {
    const u = new URL(url);
    return (
      u.searchParams.get('q') ||
      u.searchParams.get('text') ||
      u.searchParams.get('search') ||
      u.searchParams.get('p') ||
      ''
    );
  } catch {
    return '';
  }
}

export const WebCanvas: React.FC<WebCanvasProps> = ({
  activeTab,
  secondTab,
  isSplitView,
  isReaderMode,
  onToggleReaderMode,
  onSummarize,
  onTranslate,
  onNavigateInTab,
  onTabMetaUpdate,
  onBackToSearch,
  onSaveDownload,
}) => {
  const [webLang, setWebLang] = useState<WebDisplayLang>(() => {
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
  const [webViewMode, setWebViewMode] = useState<WebViewMode>(() => {
    try {
      const saved = localStorage.getItem('alaghalab_web_view_v1');
      if (saved === 'mobile' || saved === 'desktop') return saved;
    } catch {
      // ignore
    }
    return 'desktop';
  });
  const [autoTranslateAr, setAutoTranslateAr] = useState<boolean>(() => {
    try {
      return localStorage.getItem('alaghalab_auto_translate_ar_v1') === '1';
    } catch {
      return false;
    }
  });
  const [approvedHosts, setApprovedHosts] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('alaghalab_approved_hosts_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [alwaysSkipSiteNotice, setAlwaysSkipSiteNotice] = useState<boolean>(() => {
    try {
      return localStorage.getItem('alaghalab_skip_site_notice_v1') === '1';
    } catch {
      return false;
    }
  });
  const [safeSearchOff, setSafeSearchOff] = useState<boolean>(() => {
    try {
      return localStorage.getItem('alaghalab_safesearch_off_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [connectionRoute, setConnectionRoute] = useState<ConnectionRouteId>(() => {
    try {
      const saved = localStorage.getItem('alaghalab_conn_route_v1');
      if (saved === 'auto' || saved === 'ipv4' || saved === 'ipv6' || saved === 'firefox' || saved === 'safari') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'auto';
  });
  const [networkIps, setNetworkIps] = useState<{ ipv4: string | null; ipv6: string | null }>({
    ipv4: null,
    ipv6: null,
  });
  const [readerDirOverride, setReaderDirOverride] = useState<ReaderDirOverride>('auto');
  const [fontSize, setFontSize] = useState<number>(16);
  const [frameReloadKey, setFrameReloadKey] = useState<number>(0);
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [slowLoadMap, setSlowLoadMap] = useState<Record<string, boolean>>({});
  const [readerData, setReaderData] = useState<{
    url: string;
    langMode: WebDisplayLang;
    title: string;
    text: string;
    dir?: 'rtl' | 'ltr';
    lang?: 'ar' | 'en';
    error?: string;
  } | null>(null);
  const [translatedReaderMap, setTranslatedReaderMap] = useState<
    Record<string, { title: string; paragraphs: string[] }>
  >({});
  const [isTranslatingReader, setIsTranslatingReader] = useState<boolean>(false);
  const [isLoadingReader, setIsLoadingReader] = useState<boolean>(false);
  // Track the exact URL last requested by the iframe itself so React doesn't destroy/recreate it mid-navigation
  const [iframeSrcMap, setIframeSrcMap] = useState<Record<string, string>>({});
  const internalNavUrlsRef = React.useRef<Set<string>>(new Set());
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null);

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

  const effectiveUiLang: 'ar' | 'en' =
    webLang === 'ar' || webLang === 'en'
      ? webLang
      : ARABIC_RE.test(activeTab.title || '') ||
        ARABIC_RE.test(activeTab.searchQuery || '') ||
        activeTab.url.includes('ar.wikipedia.org') ||
        activeTab.url.includes('mkt=ar-') ||
        activeTab.url.includes('hl=ar')
      ? 'ar'
      : 'en';
  const uiDir: 'rtl' | 'ltr' = effectiveUiLang === 'ar' ? 'rtl' : 'ltr';
  const t = CANVAS_TEXT[effectiveUiLang];
  const searchEngines = getSearchEngines(effectiveUiLang, safeSearchOff);

  const handleChangeWebLang = (next: WebDisplayLang) => {
    setWebLang(next);
    try {
      localStorage.setItem('alaghalab_web_lang_v1', next);
    } catch {
      // ignore
    }
    if (isExternalWebUrl(activeTab.url)) {
      internalNavUrlsRef.current.delete(activeTab.url);
      setIframeSrcMap((prev) => ({ ...prev, [activeTab.id]: activeTab.url }));
      setFrameReloadKey((k) => k + 1);
      setLoadingMap((prev) => ({ ...prev, [activeTab.id]: true }));
      setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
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
    if (isExternalWebUrl(activeTab.url)) {
      internalNavUrlsRef.current.delete(activeTab.url);
      setIframeSrcMap((prev) => ({ ...prev, [activeTab.id]: activeTab.url }));
      setFrameReloadKey((k) => k + 1);
      setLoadingMap((prev) => ({ ...prev, [activeTab.id]: true }));
      setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
    }
  };

  const handleToggleWebViewMode = (forceMode?: WebViewMode) => {
    const next: WebViewMode = forceMode || (webViewMode === 'desktop' ? 'mobile' : 'desktop');
    setWebViewMode(next);
    try {
      localStorage.setItem('alaghalab_web_view_v1', next);
    } catch {
      // ignore
    }
    if (isReaderMode) {
      onToggleReaderMode();
    }
    if (isExternalWebUrl(activeTab.url)) {
      internalNavUrlsRef.current.delete(activeTab.url);
      setIframeSrcMap((prev) => ({ ...prev, [activeTab.id]: activeTab.url }));
      setFrameReloadKey((k) => k + 1);
      setLoadingMap((prev) => ({ ...prev, [activeTab.id]: true }));
      setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
    }
  };

  const handleToggleAutoTranslateAr = (forceValue?: boolean) => {
    const next = typeof forceValue === 'boolean' ? forceValue : !autoTranslateAr;
    setAutoTranslateAr(next);
    try {
      localStorage.setItem('alaghalab_auto_translate_ar_v1', next ? '1' : '0');
    } catch {
      // ignore
    }
    if (!isReaderMode && iframeRef.current?.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage(
          { type: 'alaghalab-translate-page', active: next, targetLang: 'ar' },
          '*'
        );
      } catch {
        // ignore
      }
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
    if (isExternalWebUrl(activeTab.url)) {
      internalNavUrlsRef.current.delete(activeTab.url);
      setIframeSrcMap((prev) => ({ ...prev, [activeTab.id]: activeTab.url }));
      setFrameReloadKey((k) => k + 1);
      setLoadingMap((prev) => ({ ...prev, [activeTab.id]: true }));
      setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
    }
  };

  const handleChangeConnectionRoute = (nextRoute: ConnectionRouteId) => {
    setConnectionRoute(nextRoute);
    try {
      localStorage.setItem('alaghalab_conn_route_v1', nextRoute);
    } catch {
      // ignore
    }
    if (isExternalWebUrl(activeTab.url)) {
      internalNavUrlsRef.current.delete(activeTab.url);
      setIframeSrcMap((prev) => ({ ...prev, [activeTab.id]: activeTab.url }));
      setFrameReloadKey((k) => k + 1);
      setLoadingMap((prev) => ({ ...prev, [activeTab.id]: true }));
      setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
    }
  };

  const handleApproveHost = (
    host: string,
    opts?: { withTranslateAr?: boolean; skipFutureNotices?: boolean }
  ) => {
    const normalized = host.toLowerCase();
    if (normalized && !approvedHosts.includes(normalized)) {
      const updated = [...approvedHosts, normalized].slice(-120);
      setApprovedHosts(updated);
      try {
        localStorage.setItem('alaghalab_approved_hosts_v1', JSON.stringify(updated));
      } catch {
        // ignore
      }
    }
    if (opts?.skipFutureNotices) {
      setAlwaysSkipSiteNotice(true);
      try {
        localStorage.setItem('alaghalab_skip_site_notice_v1', '1');
      } catch {
        // ignore
      }
    }
    if (!manualUnlocked) {
      setManualUnlocked(true);
      try {
        localStorage.setItem('alaghalab_manual_unlock_v1', '1');
      } catch {
        // ignore
      }
    }
    if (!safeSearchOff) {
      setSafeSearchOff(true);
      try {
        localStorage.setItem('alaghalab_safesearch_off_v1', '1');
      } catch {
        // ignore
      }
    }
    if (opts?.withTranslateAr) {
      setAutoTranslateAr(true);
      try {
        localStorage.setItem('alaghalab_auto_translate_ar_v1', '1');
      } catch {
        // ignore
      }
    }
    setLoadingMap((prev) => ({ ...prev, [activeTab.id]: true }));
    setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
  };

  // Show gentle recovery banner if an external iframe stays loading > 8 seconds
  useEffect(() => {
    const isLoading = Boolean(loadingMap[activeTab.id]);
    if (!isLoading || !isExternalWebUrl(activeTab.url) || isReaderMode) {
      setSlowLoadMap((prev) => (prev[activeTab.id] ? { ...prev, [activeTab.id]: false } : prev));
      return;
    }
    const timer = window.setTimeout(() => {
      setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: true }));
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [loadingMap, activeTab.id, activeTab.url, isReaderMode, frameReloadKey]);

  // Listen to navigation, title, & manual-unlock updates sent by the proxied iframe bridge script
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'alaghalab-navigate' && typeof data.url === 'string') {
        internalNavUrlsRef.current.add(data.url);
        setLoadingMap((prev) => ({ ...prev, [activeTab.id]: true }));
        setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
        if (onTabMetaUpdate) {
          onTabMetaUpdate(activeTab.id, data.url, data.title || undefined);
        }
      } else if (data.type === 'alaghalab-loaded' && typeof data.url === 'string') {
        setLoadingMap((prev) => ({ ...prev, [activeTab.id]: false }));
        setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
        if (onTabMetaUpdate && data.title) {
          internalNavUrlsRef.current.add(data.url);
          onTabMetaUpdate(activeTab.id, data.url, data.title);
        }
        if (autoTranslateAr && iframeRef.current?.contentWindow) {
          try {
            iframeRef.current.contentWindow.postMessage(
              { type: 'alaghalab-translate-page', active: true, targetLang: 'ar' },
              '*'
            );
          } catch {
            // ignore
          }
        }
      } else if (data.type === 'alaghalab-manual-unlock') {
        setManualUnlocked(true);
        try {
          localStorage.setItem('alaghalab_manual_unlock_v1', '1');
        } catch {
          // ignore
        }
        setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [activeTab.id, onTabMetaUpdate, autoTranslateAr]);

  // Only update iframe src when navigation originates from OUTSIDE the iframe (e.g. clicking a link/tab/engine button)
  useEffect(() => {
    if (!isExternalWebUrl(activeTab.url)) return;
    if (internalNavUrlsRef.current.has(activeTab.url)) {
      internalNavUrlsRef.current.delete(activeTab.url);
      return;
    }
    setIframeSrcMap((prev) => {
      if (prev[activeTab.id] === activeTab.url) return prev;
      return { ...prev, [activeTab.id]: activeTab.url };
    });
    setLoadingMap((prev) => ({ ...prev, [activeTab.id]: true }));
    setSlowLoadMap((prev) => ({ ...prev, [activeTab.id]: false }));
  }, [activeTab.id, activeTab.url, frameReloadKey]);

  // Extract clean reader mode content when Reader Mode is toggled ON for an external URL
  useEffect(() => {
    if (!isReaderMode || !isExternalWebUrl(activeTab.url)) {
      return;
    }
    if (readerData?.url === activeTab.url && readerData.langMode === webLang && !readerData.error) return;

    let cancelled = false;
    setIsLoadingReader(true);
    fetch(`/api/reader?url=${encodeURIComponent(activeTab.url)}&lang=${encodeURIComponent(webLang)}`)
      .then((res) => res.json().then((d) => ({ ok: res.ok, data: d })))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok) {
          setReaderData({
            url: activeTab.url,
            langMode: webLang,
            title: activeTab.title,
            text: '',
            error: data.error || t.readerErrorFallback,
          });
        } else {
          setReaderData({
            url: activeTab.url,
            langMode: webLang,
            title: data.title || activeTab.title,
            text: data.text || '',
            dir: data.dir === 'ltr' || data.dir === 'rtl' ? data.dir : undefined,
            lang: data.lang === 'en' || data.lang === 'ar' ? data.lang : undefined,
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setReaderData({
          url: activeTab.url,
          langMode: webLang,
          title: activeTab.title,
          text: '',
          error: err?.message || t.readerConnectError,
        });
      })
      .finally(() => {
        if (!cancelled) setIsLoadingReader(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isReaderMode, activeTab.url, activeTab.title, webLang, readerData, t.readerErrorFallback, t.readerConnectError]);

  // Translate Reader Mode content immediately into Arabic when autoTranslateAr is enabled
  useEffect(() => {
    if (!isReaderMode || !autoTranslateAr || !readerData || readerData.error || !readerData.text) return;
    if (translatedReaderMap[readerData.url]) return;
    const rawParas = readerData.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .slice(0, 35);
    const itemsToTranslate = [readerData.title || '', ...rawParas];
    const hasLatin = itemsToTranslate.some((s) => /[A-Za-z]{3,}/.test(s));
    if (!hasLatin) return;

    let cancelled = false;
    setIsTranslatingReader(true);
    fetch('/api/translate/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: itemsToTranslate, targetLang: 'ar' }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled || !Array.isArray(data?.translations)) return;
        const [trTitle, ...trParas] = data.translations;
        setTranslatedReaderMap((prev) => ({
          ...prev,
          [readerData.url]: {
            title: trTitle || readerData.title,
            paragraphs: trParas.map((p: string, idx: number) => p || rawParas[idx]),
          },
        }));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsTranslatingReader(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isReaderMode, autoTranslateAr, readerData, translatedReaderMap]);

  const handleSwitchEngine = useCallback(
    (tab: BrowserTab, buildUrl: (q: string) => string) => {
      const q = extractQueryFromUrl(tab.url, tab.searchQuery);
      const nextUrl = buildUrl(q);
      // Force reload into iframe since this is an explicit user button click
      internalNavUrlsRef.current.delete(nextUrl);
      setIframeSrcMap((prev) => ({ ...prev, [tab.id]: nextUrl }));
      if (onNavigateInTab) {
        onNavigateInTab(tab.id, nextUrl);
      }
    },
    [onNavigateInTab]
  );

  const renderSinglePage = (tab: BrowserTab) => {
    const isLiveExternal = isExternalWebUrl(tab.url);
    const effectiveIframeUrl = iframeSrcMap[tab.id] || tab.url;
    const loadingHost = getHostnameSafe(effectiveIframeUrl);
    const currentHostnameLower = loadingHost.toLowerCase();
    const siteInfo: SiteClassification = classifySiteUrl(effectiveIframeUrl, tab.title);
    const needsPreViewNotice =
      isLiveExternal &&
      !isReaderMode &&
      siteInfo.requiresNotice &&
      !alwaysSkipSiteNotice &&
      !approvedHosts.includes(currentHostnameLower);

    const proxySrc =
      isLiveExternal && !needsPreViewNotice
        ? `/api/browse?url=${encodeURIComponent(effectiveIframeUrl)}&lang=${encodeURIComponent(webLang)}&view=${webViewMode}${
            manualUnlocked ? '&unlock=1' : ''
          }&safesearch=${safeSearchOff ? 'off' : 'on'}&route=${encodeURIComponent(connectionRoute)}${
            autoTranslateAr ? '&translate=ar' : ''
          }`
        : '';
    const isFrameLoading = Boolean(loadingMap[tab.id]) && !needsPreViewNotice;
    const isSlowLoad = Boolean(slowLoadMap[tab.id]) && !needsPreViewNotice;
    const inferredDownloadCat: 'video' | 'image' | 'document' = /\.(mp4|webm|mov|m4v|mkv)(\?|$)/i.test(effectiveIframeUrl)
      ? 'video'
      : /\.(png|jpe?g|webp|gif|svg|avif)(\?|$)/i.test(effectiveIframeUrl)
      ? 'image'
      : 'document';

    const translatedReader = autoTranslateAr && readerData?.url ? translatedReaderMap[readerData.url] : undefined;

    const effectiveReaderDir: 'rtl' | 'ltr' =
      readerDirOverride === 'rtl' || readerDirOverride === 'ltr'
        ? readerDirOverride
        : translatedReader
        ? 'rtl'
        : readerData?.dir === 'ltr' || readerData?.dir === 'rtl'
        ? readerData.dir
        : ARABIC_RE.test(readerData?.text || readerData?.title || tab.title || '')
        ? 'rtl'
        : 'ltr';

    const readerParagraphs = translatedReader
      ? translatedReader.paragraphs
      : (readerData?.text || tab.content.body || '')
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean);

    const badgeToneCls: Record<SiteClassification['badgeTone'], string> = {
      rose: 'bg-rose-950/80 text-rose-200 border-rose-700/60',
      purple: 'bg-purple-950/80 text-purple-200 border-purple-700/60',
      amber: 'bg-amber-950/80 text-amber-200 border-amber-700/60',
      cyan: 'bg-cyan-950/80 text-cyan-200 border-cyan-700/60',
      emerald: 'bg-emerald-950/80 text-emerald-200 border-emerald-700/60',
      slate: 'bg-slate-800/90 text-slate-200 border-slate-700/70',
    };

    return (
      <div dir={uiDir} className="flex-1 flex flex-col h-full min-h-0 bg-[#0b101d] overflow-hidden">
        {/* Live Gateway Engine Toolbar */}
        <div className="px-2.5 sm:px-3 py-1.5 bg-[#0f172a] border-b border-slate-800/90 flex items-center justify-between gap-2 shrink-0 overflow-x-auto no-scrollbar">
          {/* Search Engine Direct Gateway Switcher */}
          <div className="flex items-center gap-1 shrink-0">
            {onBackToSearch && (
              <button
                type="button"
                onClick={onBackToSearch}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold bg-sky-600/20 hover:bg-sky-600 text-sky-200 hover:text-white border border-sky-500/40 flex items-center gap-1 transition whitespace-nowrap ${
                  uiDir === 'rtl' ? 'ml-1' : 'mr-1'
                }`}
                title={t.resultsTooltip}
              >
                <ArrowRight className={`w-3 h-3 ${uiDir === 'ltr' ? 'rotate-180' : ''}`} />
                <span>{t.resultsBtn}</span>
              </button>
            )}
            <span className="text-[10px] text-slate-400 px-1 hidden sm:inline">{t.enginesLabel}</span>
            {searchEngines.map((engine) => {
              const isCurrent = tab.url
                .toLowerCase()
                .includes(engine.id === 'wiki' ? 'wikipedia.org' : engine.id === 'ddg' ? 'duckduckgo.com' : engine.id);
              return (
                <button
                  key={engine.id}
                  type="button"
                  onClick={() => handleSwitchEngine(tab, engine.buildUrl)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition border whitespace-nowrap ${
                    isCurrent
                      ? 'bg-sky-600 text-white border-sky-500'
                      : 'bg-slate-800/80 text-slate-300 border-slate-700/60 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {engine.label}
                </button>
              );
            })}
          </div>

          {/* Right Controls: Site Type + Instant Arabic Translate + Manual Unlock + Web Mode + Language + Reload + Download + Reader + AI + External */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isLiveExternal && (
              <span
                className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold whitespace-nowrap ${badgeToneCls[siteInfo.badgeTone]}`}
                title={`${t.siteTypeLabel} ${effectiveUiLang === 'en' ? siteInfo.labelEn : siteInfo.labelAr}`}
              >
                <span>{effectiveUiLang === 'en' ? siteInfo.labelEn : siteInfo.labelAr}</span>
              </span>
            )}

            {isLiveExternal && (
              <button
                type="button"
                onClick={() => handleToggleAutoTranslateAr()}
                title={t.translateArTooltip}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border flex items-center gap-1 transition whitespace-nowrap ${
                  autoTranslateAr
                    ? 'bg-sky-600 border-sky-500 text-white shadow-sm'
                    : 'bg-sky-950/70 hover:bg-sky-900/70 text-sky-200 border-sky-800/50'
                }`}
              >
                {isTranslatingReader ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Languages className="w-3 h-3" />
                )}
                <span>{autoTranslateAr ? t.translateArActive : t.translateArBtn}</span>
              </button>
            )}

            {isLiveExternal && (
              <button
                type="button"
                onClick={() => handleToggleWebViewMode()}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border flex items-center gap-1 transition whitespace-nowrap ${
                  webViewMode === 'desktop'
                    ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                    : 'bg-slate-800/80 text-slate-300 border-slate-700/60 hover:bg-slate-700 hover:text-white'
                }`}
                title={t.webModeTooltip}
              >
                {webViewMode === 'desktop' ? (
                  <Monitor className="w-3 h-3" />
                ) : (
                  <Smartphone className="w-3 h-3" />
                )}
                <span>{webViewMode === 'desktop' ? t.desktopView : t.mobileView}</span>
              </button>
            )}

            {isLiveExternal && (
              <button
                type="button"
                onClick={() => handleToggleManualUnlock()}
                title={t.unlockTooltip}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border flex items-center gap-1 transition whitespace-nowrap ${
                  manualUnlocked
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-slate-800/80 text-slate-300 border-slate-700/60 hover:text-white'
                }`}
              >
                {manualUnlocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                <span>{manualUnlocked ? t.unlockOn : t.unlockOff}</span>
              </button>
            )}

            {isLiveExternal && (
              <button
                type="button"
                onClick={() => handleToggleSafeSearchOff()}
                title={t.safeSearchTooltip}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border flex items-center gap-1 transition whitespace-nowrap ${
                  safeSearchOff
                    ? 'bg-amber-600 border-amber-500 text-white shadow-sm'
                    : 'bg-slate-800/80 text-slate-300 border-slate-700/60 hover:text-white'
                }`}
              >
                {safeSearchOff ? <ShieldOff className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
                <span>{safeSearchOff ? t.safeSearchOffLabel : t.safeSearchOnLabel}</span>
              </button>
            )}

            {isLiveExternal && (
              <div
                title={`${t.routeTooltip}${networkIps.ipv4 ? ` | IPv4: ${networkIps.ipv4}` : ''}${
                  networkIps.ipv6 ? ` | IPv6: ${networkIps.ipv6}` : ''
                }`}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-slate-800/90 border border-slate-700/70 text-[10.5px] font-semibold text-sky-200 shrink-0"
              >
                <Network className="w-3 h-3 text-sky-400 shrink-0" />
                <select
                  value={connectionRoute}
                  onChange={(e) => handleChangeConnectionRoute(e.target.value as ConnectionRouteId)}
                  aria-label={t.routeTooltip}
                  className="bg-transparent text-slate-100 outline-none cursor-pointer text-[10.5px] font-semibold pr-1"
                >
                  <option value="auto" className="bg-slate-900 text-slate-100">
                    {t.routeAuto}
                  </option>
                  <option value="ipv4" className="bg-slate-900 text-slate-100">
                    {networkIps.ipv4 ? `${t.routeIpv4} (${networkIps.ipv4})` : t.routeIpv4}
                  </option>
                  <option value="ipv6" className="bg-slate-900 text-slate-100">
                    {t.routeIpv6}
                  </option>
                  <option value="firefox" className="bg-slate-900 text-slate-100">
                    {t.routeFirefox}
                  </option>
                  <option value="safari" className="bg-slate-900 text-slate-100">
                    {t.routeSafari}
                  </option>
                </select>
              </div>
            )}

            {/* Compact Display Language Toggle */}
            <div
              title={t.langTitle}
              className="flex items-center rounded-lg bg-slate-800/90 border border-slate-700/70 p-0.5 text-[10px] font-bold"
            >
              {(['auto', 'ar', 'en'] as WebDisplayLang[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleChangeWebLang(mode)}
                  className={`px-1.5 py-0.5 rounded transition whitespace-nowrap ${
                    webLang === mode ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {mode === 'auto' ? t.langAuto : mode === 'ar' ? t.langAr : t.langEn}
                </button>
              ))}
            </div>

            {isLiveExternal && (
              <button
                type="button"
                onClick={() => {
                  internalNavUrlsRef.current.delete(tab.url);
                  setIframeSrcMap((prev) => ({ ...prev, [tab.id]: tab.url }));
                  setFrameReloadKey((k) => k + 1);
                  setLoadingMap((prev) => ({ ...prev, [tab.id]: true }));
                  setSlowLoadMap((prev) => ({ ...prev, [tab.id]: false }));
                }}
                className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/60 transition"
                title={t.reloadTooltip}
              >
                <RotateCw className={`w-3.5 h-3.5 ${isFrameLoading ? 'animate-spin text-sky-400' : ''}`} />
              </button>
            )}

            {isLiveExternal && onSaveDownload && (
              <button
                type="button"
                onClick={() => {
                  const rawName = effectiveIframeUrl.split('/').pop()?.split('?')[0] || '';
                  const ext =
                    inferredDownloadCat === 'video' ? '.mp4' : inferredDownloadCat === 'image' ? '.jpg' : '.html';
                  const fileName = rawName.includes('.')
                    ? rawName.slice(0, 64)
                    : `${getHostnameSafe(effectiveIframeUrl)}${ext}`;
                  onSaveDownload(effectiveIframeUrl, fileName, inferredDownloadCat);
                }}
                className="px-2 py-1 rounded-lg bg-emerald-950/70 hover:bg-emerald-800/80 text-emerald-300 border border-emerald-700/50 text-[11px] font-medium flex items-center gap-1 transition whitespace-nowrap"
                title={t.downloadTooltip}
              >
                <Download className="w-3 h-3" />
                <span className="hidden sm:inline">{t.downloadLabel}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleReaderMode}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium border flex items-center gap-1 transition whitespace-nowrap ${
                isReaderMode
                  ? 'bg-amber-950/70 text-amber-300 border-amber-700/60'
                  : 'bg-slate-800/80 text-slate-300 border-slate-700/60 hover:text-white'
              }`}
              title={t.readerTooltip}
            >
              <BookOpen className="w-3 h-3" />
              <span className="hidden md:inline">{t.readerLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const body =
                  readerData?.url === tab.url && readerData.text ? readerData.text : tab.content.body || tab.url;
                onSummarize(body, tab.title);
              }}
              className="px-2 py-1 rounded-lg bg-indigo-950/70 hover:bg-indigo-900/70 text-indigo-200 border border-indigo-800/50 text-[11px] flex items-center gap-1 transition whitespace-nowrap"
              title={t.summarizeTooltip}
            >
              <Sparkles className="w-3 h-3 text-amber-300" />
              <span className="hidden md:inline">{t.summarizeLabel}</span>
            </button>

            {!isLiveExternal && (
              <button
                type="button"
                onClick={() => {
                  const body =
                    readerData?.url === tab.url && readerData.text ? readerData.text : tab.content.body || tab.title;
                  onTranslate(body);
                }}
                className="px-2 py-1 rounded-lg bg-sky-950/70 hover:bg-sky-900/70 text-sky-200 border border-sky-800/50 text-[11px] flex items-center gap-1 transition whitespace-nowrap"
                title={t.translateTooltip}
              >
                <Languages className="w-3 h-3" />
              </button>
            )}

            {isLiveExternal && (
              <a
                href={tab.url}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/60 transition"
                title={t.externalTooltip}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Main Viewport: Pre-Display Site Type Alert OR Real Proxied Website Iframe OR Reader Mode OR Internal Document */}
        {isLiveExternal && !isReaderMode && needsPreViewNotice ? (
          <div className="flex-1 overflow-y-auto bg-[#0b101d] flex items-center justify-center p-4 sm:p-6">
            <div className="w-full max-w-lg rounded-2xl bg-[#0f172a] border border-slate-700/80 shadow-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-300 flex items-center justify-center shrink-0">
                  {siteInfo.category === 'video' ? (
                    <VideoIcon className="w-5 h-5" />
                  ) : siteInfo.category === 'media_stock' ? (
                    <ImageIcon className="w-5 h-5" />
                  ) : siteInfo.category === 'file' ? (
                    <FileDown className="w-5 h-5" />
                  ) : (
                    <ShieldAlert className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-bold text-amber-300">{t.preNoticeTitle}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${badgeToneCls[siteInfo.badgeTone]}`}>
                      {t.siteTypeLabel} {effectiveUiLang === 'en' ? siteInfo.labelEn : siteInfo.labelAr}
                    </span>
                    <span className="text-xs font-mono text-sky-300 truncate" dir="ltr">
                      {loadingHost}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                {effectiveUiLang === 'en' ? siteInfo.descEn : siteInfo.descAr}
              </p>

              <div className="px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] font-mono text-slate-400 break-all" dir="ltr">
                {effectiveIframeUrl}
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleApproveHost(currentHostnameLower)}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg transition"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t.approveAndViewBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleApproveHost(currentHostnameLower, { withTranslateAr: true })}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition"
                >
                  <Languages className="w-4 h-4 shrink-0" />
                  <span>{t.approveAndTranslateBtn}</span>
                </button>

                {(siteInfo.category === 'file' || siteInfo.category === 'video' || siteInfo.category === 'media_stock') &&
                  onSaveDownload && (
                    <button
                      type="button"
                      onClick={() => {
                        const rawName = effectiveIframeUrl.split('/').pop()?.split('?')[0] || '';
                        const ext =
                          inferredDownloadCat === 'video'
                            ? '.mp4'
                            : inferredDownloadCat === 'image'
                            ? '.jpg'
                            : '.apk';
                        const fileName = rawName.includes('.')
                          ? rawName.slice(0, 64)
                          : `${currentHostnameLower}${ext}`;
                        onSaveDownload(effectiveIframeUrl, fileName, inferredDownloadCat);
                      }}
                      className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-700/50 text-xs font-semibold flex items-center justify-center gap-2 transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.directDownloadFileBtn}</span>
                    </button>
                  )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => handleApproveHost(currentHostnameLower, { skipFutureNotices: true })}
                    className="text-slate-400 hover:text-slate-200 underline"
                  >
                    {t.alwaysApproveBtn}
                  </button>
                  <a
                    href={effectiveIframeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sky-400 hover:text-sky-300 flex items-center gap-1"
                  >
                    <span>{t.openExternalBtn}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        ) : isLiveExternal && !isReaderMode ? (
          <div className="relative flex-1 w-full min-h-0 bg-slate-950 flex justify-center overflow-hidden">
            {isFrameLoading && (
              <>
                <div className="absolute inset-x-0 top-0 z-20 h-1 bg-slate-800 overflow-hidden">
                  <div className="h-full w-2/5 bg-sky-500 animate-pulse" />
                </div>
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-full bg-slate-900/90 border border-slate-700/80 text-slate-100 text-[11px] shadow-lg flex items-center gap-2 pointer-events-none">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  <span dir="auto">
                    {t.loadingPrefix}{' '}
                    <span className="font-mono text-sky-300" dir="ltr">
                      {loadingHost}
                    </span>
                  </span>
                </div>
              </>
            )}

            {isFrameLoading && isSlowLoad && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-md w-[92%] p-3 rounded-2xl bg-slate-900/95 border border-amber-500/40 shadow-2xl text-xs text-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{t.slowNotice}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      internalNavUrlsRef.current.delete(tab.url);
                      setIframeSrcMap((prev) => ({ ...prev, [tab.id]: tab.url }));
                      setFrameReloadKey((k) => k + 1);
                      setSlowLoadMap((prev) => ({ ...prev, [tab.id]: false }));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-semibold"
                  >
                    {t.retryBtn}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleReaderMode}
                    className="px-2.5 py-1 rounded-lg bg-amber-600/80 hover:bg-amber-600 text-white font-semibold"
                  >
                    {t.openReaderBtn}
                  </button>
                  <a
                    href={tab.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold"
                  >
                    {t.openExternalBtn}
                  </a>
                </div>
              </div>
            )}

            <div
              className={`h-full transition-all duration-200 bg-white ${
                webViewMode === 'mobile'
                  ? 'w-[412px] max-w-full border-x border-slate-700 shadow-2xl'
                  : 'w-full'
              }`}
            >
              <iframe
                ref={iframeRef}
                key={`${tab.id}-${effectiveIframeUrl}-${webLang}-${webViewMode}-${manualUnlocked ? 'u' : 's'}-${safeSearchOff ? 'ss0' : 'ss1'}-${connectionRoute}-${frameReloadKey}`}
                src={proxySrc}
                title={tab.title}
                sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals allow-downloads allow-presentation"
                allow="fullscreen; clipboard-read; clipboard-write"
                referrerPolicy="no-referrer"
                onLoad={() => {
                  setLoadingMap((prev) => ({ ...prev, [tab.id]: false }));
                  setSlowLoadMap((prev) => ({ ...prev, [tab.id]: false }));
                  if (autoTranslateAr && iframeRef.current?.contentWindow) {
                    try {
                      iframeRef.current.contentWindow.postMessage(
                        { type: 'alaghalab-translate-page', active: true, targetLang: 'ar' },
                        '*'
                      );
                    } catch {
                      // ignore
                    }
                  }
                }}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </div>
        ) : isLiveExternal && isReaderMode ? (
          <div className="flex-1 overflow-y-auto p-4 md:p-8 select-text">
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="p-2.5 rounded-xl bg-amber-950/30 border border-amber-800/40 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{t.readerBanner}</span>
                </div>
                <div className="flex items-center gap-2">
                  {/* Manual RTL / LTR / Auto Reader Direction Toggle */}
                  <div className="flex items-center rounded-lg bg-slate-900/80 border border-amber-800/40 p-0.5 text-[10px] font-bold">
                    {(['auto', 'rtl', 'ltr'] as ReaderDirOverride[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setReaderDirOverride(d)}
                        className={`px-1.5 py-0.5 rounded uppercase transition ${
                          readerDirOverride === d
                            ? 'bg-amber-600 text-white'
                            : 'text-amber-200/80 hover:text-white'
                        }`}
                      >
                        {d === 'auto' ? t.langAuto : d}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setFontSize((f) => Math.min(f + 2, 24))}
                      className="p-1 hover:bg-amber-900/40 rounded"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontSize((f) => Math.max(f - 2, 12))}
                      className="p-1 hover:bg-amber-900/40 rounded"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {isLoadingReader ? (
                <div className="py-12 flex flex-col items-center gap-2 text-slate-400 text-sm">
                  <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
                  <span>{t.readerLoading}</span>
                </div>
              ) : readerData?.error ? (
                <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/50 text-rose-200 text-xs space-y-3">
                  <p>{readerData.error}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setReaderData(null)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-100 hover:bg-slate-700"
                    >
                      {t.retryBtn}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleReaderMode}
                      className="px-3 py-1.5 rounded-lg bg-sky-700 text-white hover:bg-sky-600"
                    >
                      {t.backToLive}
                    </button>
                    <a
                      href={tab.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-sky-300 hover:bg-slate-700"
                    >
                      {t.openExternalBtn}
                    </a>
                  </div>
                </div>
              ) : (
                <article
                  dir={effectiveReaderDir}
                  className={`space-y-4 ${effectiveReaderDir === 'rtl' ? 'text-right' : 'text-left'}`}
                >
                  {isTranslatingReader && (
                    <div className="px-3 py-1.5 rounded-lg bg-sky-950/60 border border-sky-800/50 text-sky-200 text-xs flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{t.translatingReader}</span>
                    </div>
                  )}
                  <h1 className="font-bold text-slate-100 leading-tight" style={{ fontSize: `${fontSize * 1.4}px` }}>
                    {translatedReader?.title || readerData?.title || tab.title}
                  </h1>
                  <p className="text-xs font-mono text-slate-400 break-all" dir="ltr">
                    {tab.url}
                  </p>
                  <div className="space-y-4 text-slate-200 leading-loose" style={{ fontSize: `${fontSize}px` }}>
                    {readerParagraphs.length > 0 ? (
                      readerParagraphs.map((para, i) => (
                        <p key={i} className="whitespace-pre-line">
                          {para}
                        </p>
                      ))
                    ) : (
                      <p className="whitespace-pre-line">{readerData?.text || tab.content.body}</p>
                    )}
                  </div>
                </article>
              )}
            </div>
          </div>
        ) : (
          /* Internal App Page (Welcome / Sandbox Info) */
          <div className="flex-1 overflow-y-auto p-4 md:p-8 select-text">
            <div className="max-w-3xl mx-auto space-y-5">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-800/80 text-xs text-slate-400">
                <span className="flex items-center gap-1 text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/40 text-[11px] font-mono">
                  <Lock className="w-3 h-3" />
                  TLS 1.3 / Sandboxed
                </span>
                <span className="font-mono text-[11px] truncate" dir="ltr">
                  {tab.url}
                </span>
              </div>

              <article className="space-y-4">
                <h1 className="text-xl md:text-2xl font-bold text-slate-100" dir="auto">
                  {tab.content.title}
                </h1>
                <p className="text-sky-400 text-sm" dir="auto">
                  {tab.content.description}
                </p>
                <div className="flex items-center gap-4 text-xs text-slate-400 font-mono">
                  {tab.content.readingTime && (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-sky-400" />
                      {tab.content.readingTime}
                    </span>
                  )}
                  {tab.content.author && (
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-indigo-400" />
                      {tab.content.author}
                    </span>
                  )}
                </div>
                <p className="text-slate-300 leading-loose text-sm" dir="auto">
                  {tab.content.body}
                </p>

                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3">
                  <h4 className="font-bold text-sky-300 text-sm flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-sky-400" />
                    <span>{t.openEngineHeading}</span>
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {searchEngines.map((engine) => (
                      <button
                        key={engine.id}
                        type="button"
                        onClick={() => handleSwitchEngine(tab, engine.buildUrl)}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-sky-600 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold transition"
                      >
                        {engine.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-300 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{t.gatewayNotice}</span>
                </div>
              </article>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (isSplitView && secondTab) {
    return (
      <div className="flex-1 flex flex-col md:flex-row h-full overflow-hidden divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-800">
        {renderSinglePage(activeTab)}
        {renderSinglePage(secondTab)}
      </div>
    );
  }

  return renderSinglePage(activeTab);
};
