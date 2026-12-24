import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Search,
  Download,
  Sparkles,
  Compass,
} from 'lucide-react';
import { BrowserChrome } from './components/BrowserChrome';
import { Sidebar } from './components/Sidebar';
import { DownloadManager } from './components/DownloadManager';
import { AIAssistant } from './components/AIAssistant';
import { ArchitectureView } from './components/ArchitectureView';
import { WebCanvas } from './components/WebCanvas';
import { WebSearchView } from './components/WebSearchView';
import { SearchOverlay } from './components/SearchOverlay';
import { StatusBar } from './components/StatusBar';
import { ProcessManagerModal } from './components/ProcessManagerModal';
import { SecurityInspectorModal } from './components/SecurityInspectorModal';
import { SettingsModal } from './components/SettingsModal';
import {
  INITIAL_PROCESSES,
  INITIAL_DOWNLOADS,
  INITIAL_TABS,
  INITIAL_CHAT,
} from './data/mockData';
import {
  BrowserTab,
  DownloadItem,
  BrowserProcess,
  ChatMessage,
  ActiveView,
  WebSearchResult,
  SearchSource,
} from './types/browser';

const SEARCH_HISTORY_KEY = 'alaghalab_search_history_v1';

function isProbablyUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(trimmed)) return true;
  // Domain-like pattern (e.g. google.com, news.bbc.co.uk/tech)
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(trimmed);
}

export default function App() {
  // Navigation & View States
  const [currentView, setCurrentView] = useState<ActiveView>('dashboard');
  const [tabs, setTabs] = useState<BrowserTab[]>(INITIAL_TABS);
  const [activeTabId, setActiveTabId] = useState<string>(INITIAL_TABS[0].id);

  // Desktop Side Panels visibility
  const [showDownloads, setShowDownloads] = useState<boolean>(true);
  const [showAI, setShowAI] = useState<boolean>(true);
  const [showMobileMenu, setShowMobileMenu] = useState<boolean>(false);
  const [showSearchOverlay, setShowSearchOverlay] = useState<boolean>(false);

  // Split View & Reader Mode
  const [isSplitView, setIsSplitView] = useState<boolean>(false);
  const [isReaderMode, setIsReaderMode] = useState<boolean>(false);

  // Modals
  const [showTaskManager, setShowTaskManager] = useState<boolean>(false);
  const [showSecurityModal, setShowSecurityModal] = useState<boolean>(false);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);

  // Hardware & Processes state
  const [processes, setProcesses] = useState<BrowserProcess[]>(INITIAL_PROCESSES);
  const [gpuEnabled, setGpuEnabled] = useState<boolean>(true);
  const [cpuUsage, setCpuUsage] = useState<number>(4.2);

  // Downloads state
  const [downloads, setDownloads] = useState<DownloadItem[]>(INITIAL_DOWNLOADS);

  // AI Chat state
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>(INITIAL_CHAT);

  // Live Web Search state
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [activeSearchQuery, setActiveSearchQuery] = useState<string>('');
  const [activeSearchResult, setActiveSearchResult] = useState<WebSearchResult | undefined>(undefined);
  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(SEARCH_HISTORY_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory));
    } catch {
      // ignore storage quota errors
    }
  }, [searchHistory]);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const secondTab = tabs.find((t) => t.id !== activeTabId) || tabs[1] || tabs[0];

  const activeDownloadsCount = downloads.filter(
    (d) => d.status === 'downloading' || d.status === 'resumed'
  ).length;

  const totalSavedMemoryMB = tabs.reduce((acc, t) => acc + (t.isSleeping ? t.savedMemoryMB : 0), 1420);

  // Realistic Download Progress Simulation
  useEffect(() => {
    const interval = setInterval(() => {
      setDownloads((prevDownloads) =>
        prevDownloads.map((item) => {
          if (item.status === 'downloading' || item.status === 'resumed') {
            const increment = Math.round(item.speedBytesPerSec * 0.5);
            const newDownloaded = Math.min(item.downloadedBytes + increment, item.totalBytes);
            const newProgress = Math.min(Math.round((newDownloaded / item.totalBytes) * 100), 100);
            const remainingBytes = item.totalBytes - newDownloaded;
            const remainingSecs = Math.max(Math.round(remainingBytes / item.speedBytesPerSec), 0);

            if (newProgress >= 100) {
              return {
                ...item,
                downloadedBytes: item.totalBytes,
                progress: 100,
                status: 'completed',
                speedBytesPerSec: 0,
                timeRemainingSeconds: 0,
                fileSizeText: `مكتمل - ${(item.totalBytes / (1024 * 1024)).toFixed(1)} MB`,
              };
            }

            return {
              ...item,
              downloadedBytes: newDownloaded,
              progress: newProgress,
              timeRemainingSeconds: remainingSecs,
              fileSizeText: `${(newDownloaded / (1024 * 1024)).toFixed(0)} MB / ${(
                item.totalBytes / (1024 * 1024)
              ).toFixed(0)} MB`,
            };
          }
          return item;
        })
      );
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // CPU usage subtle fluctuation
  useEffect(() => {
    const interval = setInterval(() => {
      setCpuUsage((prev) => {
        const delta = (Math.random() - 0.5) * 1.5;
        return Number(Math.max(2.1, Math.min(18.5, prev + delta)).toFixed(1));
      });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // Real-time Web Search (delegates live multi-vertical SERP fetching to WebSearchView -> /api/web-serp)
  const handleWebSearch = useCallback((rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query) return;

    setActiveSearchQuery(query);
    setCurrentView('search');
    setIsSearching(false);
    setShowMobileMenu(false);

    // Save to history (deduplicated, newest first, max 10)
    setSearchHistory((prev) => [query, ...prev.filter((q) => q !== query)].slice(0, 10));

    // Update or create a dedicated search tab
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    const tabId = `search-${Date.now()}`;
    setTabs((prev) => {
      const existingSearchTab = prev.find((t) => t.tabType === 'search');
      if (existingSearchTab) {
        setActiveTabId(existingSearchTab.id);
        return prev.map((t) =>
          t.id === existingSearchTab.id
            ? {
                ...t,
                title: `بحث: ${query}`,
                url: searchUrl,
                isSleeping: false,
                searchQuery: query,
                isSearching: false,
              }
            : t
        );
      }
      setActiveTabId(tabId);
      return [
        ...prev,
        {
          id: tabId,
          title: `بحث: ${query}`,
          url: searchUrl,
          isSleeping: false,
          savedMemoryMB: 0,
          memoryMB: 96,
          processId: `proc-${tabId}`,
          isSecure: true,
          tabType: 'search',
          searchQuery: query,
          isSearching: false,
          content: {
            title: `نتائج بحث الويب: ${query}`,
            description: 'بحث ويب مباشر متعدد التصنيفات داخل التطبيق',
            body: '',
            readingTime: 'فوري',
          },
        },
      ];
    });
  }, []);

  // Tab management handlers
  const handleSelectTab = (id: string) => {
    setActiveTabId(id);
    const chosen = tabs.find((t) => t.id === id);
    if (chosen?.tabType === 'search') {
      setCurrentView('search');
      if (chosen.searchResult) setActiveSearchResult(chosen.searchResult);
      if (chosen.searchQuery) setActiveSearchQuery(chosen.searchQuery);
    }
    setTabs((prev) =>
      prev.map((t) => (t.id === id ? { ...t, isSleeping: false } : t))
    );
  };

  const handleCloseTab = (id: string) => {
    if (tabs.length <= 1) return;
    const remaining = tabs.filter((t) => t.id !== id);
    setTabs(remaining);
    if (activeTabId === id) {
      setActiveTabId(remaining[0].id);
    }
  };

  const handleNewTab = () => {
    const newId = `tab-${Date.now()}`;
    const newTabObj: BrowserTab = {
      id: newId,
      title: 'تبويب جديد | متصفح Alaghalab',
      url: 'https://alaghalab.internal/new-tab',
      isSleeping: false,
      savedMemoryMB: 180,
      memoryMB: 120,
      processId: `proc-${newId}`,
      isSecure: true,
      readerModeAvailable: true,
      content: {
        title: 'تبويب جديد - بيئة عزل العمليات الآمنة',
        description: 'تم تخصيص عملية نظام معزولة (Sandboxed Origin) لحماية بياناتك.',
        body: 'أهلاً بك في متصفح Alaghalab_mazanweep الحديث. يمكنك استخدام شريط البحث بالأعلى للبحث الفعلي في الويب عبر Google Search أو فتح أي رابط مباشرة.',
        readingTime: 'دقيقتان',
      },
    };
    setTabs((prev) => [...prev, newTabObj]);
    setActiveTabId(newId);
    setCurrentView('search');
  };

  // Smart navigation: runs live Web Search if input isn't a URL
  const handleNavigate = (urlOrQuery: string) => {
    const trimmed = urlOrQuery.trim();
    if (!trimmed) return;

    if (trimmed === 'https://alaghalab.internal/dashboard') {
      setCurrentView('dashboard');
      return;
    }

    if (!isProbablyUrl(trimmed)) {
      handleWebSearch(trimmed);
      return;
    }

    let cleanUrl = trimmed;
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      cleanUrl = `https://${cleanUrl}`;
    }

    setTabs((prev) =>
      prev.map((t) => {
        if (t.id === activeTabId) {
          const domain = cleanUrl.replace(/^https?:\/\//, '').split('/')[0];
          return {
            ...t,
            url: cleanUrl,
            title: domain,
            tabType: 'page',
            isSleeping: false,
            content: {
              ...t.content,
              title: `تصفح النطاق المعزول: ${domain}`,
              description: `تم ربط هذا النطاق بعملية مستقلة (Site Isolation Sandbox)`,
              body: `تم فتح العنوان ${cleanUrl} تحت حماية طبقة TLS 1.3 مع حظر متتبعات الطرف الثالث وتفعيل تشفير DNS over HTTPS. يمكنك الضغط على "بحث الويب" للبحث الفوري عن محتوى هذا الموقع عبر Google.`,
            },
          };
        }
        return t;
      })
    );
    setCurrentView('browser');
  };

  // Open any external URL directly inside the embedded WebCanvas window
  const handleOpenUrlInBrowser = useCallback((url: string, title?: string) => {
    const newId = `tab-${Date.now()}`;
    let domain = url;
    try {
      domain = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // keep raw
    }
    const newTabObj: BrowserTab = {
      id: newId,
      title: title || domain || 'صفحة ويب',
      url,
      isSleeping: false,
      savedMemoryMB: 0,
      memoryMB: 132,
      processId: `proc-${newId}`,
      isSecure: url.startsWith('https://'),
      tabType: 'page',
      readerModeAvailable: true,
      content: {
        title: title || domain || url,
        description: `بوابة عبور مباشر: ${domain}`,
        body: '',
        readingTime: 'مباشر',
      },
    };
    setTabs((prev) => [...prev, newTabObj]);
    setActiveTabId(newId);
    setIsReaderMode(false);
    setCurrentView('browser');
  }, []);

  // Open a search source directly inside the browser engine window
  const handleOpenSourceInTab = useCallback((source: SearchSource) => {
    handleOpenUrlInBrowser(source.url, source.title || source.domain);
  }, [handleOpenUrlInBrowser]);

  // Update tab URL/title when user navigates inside the embedded iframe gateway
  const handleNavigateInTab = useCallback((tabId: string, url: string, title?: string) => {
    let domain = url;
    try {
      domain = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // ignore
    }
    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId
          ? {
              ...t,
              url,
              title: title || domain || t.title,
              tabType: 'page',
              isSecure: url.startsWith('https://'),
            }
          : t
      )
    );
    setIsReaderMode(false);
    setCurrentView('browser');
  }, []);

  const handleTabMetaUpdate = useCallback((tabId: string, url: string, title?: string) => {
    let domain = url;
    try {
      domain = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // ignore
    }
    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId
          ? {
              ...t,
              url,
              title: title && title.trim() ? title.trim().slice(0, 60) : domain || t.title,
              isSecure: url.startsWith('https://'),
            }
          : t
      )
    );
  }, []);

  // Tab sleeping simulation
  const handleTriggerTabSleeping = () => {
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTabId
          ? t
          : {
              ...t,
              isSleeping: true,
              savedMemoryMB: 280,
              memoryMB: 35,
            }
      )
    );
    setProcesses((prev) =>
      prev.map((p) =>
        p.type === 'renderer' && !p.name.includes('Alaghalab')
          ? { ...p, status: 'sleeping', memoryMB: 35, cpu: 0 }
          : p
      )
    );
  };

  // Download manager handlers
  const handleTogglePause = (id: string) => {
    setDownloads((prev) =>
      prev.map((d) => {
        if (d.id === id) {
          const isPaused = d.status === 'paused';
          return {
            ...d,
            status: isPaused ? 'resumed' : 'paused',
            speedBytesPerSec: isPaused ? 12.5 * 1024 * 1024 : 0,
          };
        }
        return d;
      })
    );
  };

  const handleCancelDownload = (id: string) => {
    setDownloads((prev) => prev.filter((d) => d.id !== id));
  };

  const handlePauseAll = () => {
    setDownloads((prev) =>
      prev.map((d) =>
        d.status === 'downloading' || d.status === 'resumed'
          ? { ...d, status: 'paused', speedBytesPerSec: 0 }
          : d
      )
    );
  };

  const handleResumeAll = () => {
    setDownloads((prev) =>
      prev.map((d) =>
        d.status === 'paused'
          ? { ...d, status: 'resumed', speedBytesPerSec: 10.5 * 1024 * 1024 }
          : d
      )
    );
  };

  const handleAddNewDownload = useCallback(
    (
      fileName: string,
      category: 'video' | 'image' | 'document',
      totalBytes: number,
      previewUrl?: string
    ) => {
      const newItem: DownloadItem = {
        id: `dl-${Date.now()}`,
        fileName,
        category,
        totalBytes,
        downloadedBytes: 0,
        speedBytesPerSec: 12.8 * 1024 * 1024,
        status: 'downloading',
        progress: 0,
        mimeType:
          category === 'video'
            ? 'video/mp4'
            : category === 'image'
            ? 'image/png'
            : 'application/pdf',
        fileSizeText: `0 MB / ${(totalBytes / (1024 * 1024)).toFixed(0)} MB`,
        dateAdded: 'الآن',
        timeRemainingSeconds: 35,
        previewUrl,
      };
      setDownloads((prev) => [newItem, ...prev]);
      setShowDownloads(true);
    },
    []
  );

  const handleSaveMediaDownload = useCallback(
    (url: string, fileName: string, category: 'video' | 'image' | 'document') => {
      const estBytes =
        category === 'video'
          ? 24 * 1024 * 1024
          : category === 'image'
          ? 2.4 * 1024 * 1024
          : 4.5 * 1024 * 1024;
      handleAddNewDownload(fileName, category, estBytes, url);
    },
    [handleAddNewDownload]
  );

  // AI Chat message sender (supports live Google Search grounding)
  const handleSendMessage = async (
    message: string,
    mode: 'chat' | 'translate' | 'summarize' | 'search'
  ) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: message,
      timestamp: new Date().toLocaleTimeString('ar-SA', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      mode,
    };
    setChatHistory((prev) => [...prev, userMsg]);

    try {
      const endpoint =
        mode === 'translate'
          ? '/api/ai/translate'
          : mode === 'summarize'
          ? '/api/ai/summarize'
          : '/api/ai/chat';

      const payload =
        mode === 'translate'
          ? { text: message, targetLang: 'en' }
          : mode === 'summarize'
          ? { content: message, title: activeTab.content.title }
          : { prompt: message, mode, useWebSearch: mode === 'search' };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر الاتصال بمحرك الذكاء الاصطناعي');
      }

      const replyText =
        data.reply ||
        data.summary ||
        data.translatedText ||
        'تم استلام الإجابة من محرك الذكاء الاصطناعي.';

      const aiMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: replyText,
        timestamp: new Date().toLocaleTimeString('ar-SA', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        mode,
        sources: Array.isArray(data.sources) ? data.sources : [],
      };
      setChatHistory((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      const errMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: err?.message || 'حدث خطأ أثناء معالجة الطلب عبر الخادم.',
        timestamp: new Date().toLocaleTimeString('ar-SA', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        mode,
      };
      setChatHistory((prev) => [...prev, errMsg]);
    }
  };

  const handleSummarizePage = (content: string, title: string) => {
    setShowAI(true);
    if (window.innerWidth < 1024) setCurrentView('ai');
    handleSendMessage(`قم بتلخيص هذه الوثيقة "${title}":\n${content}`, 'summarize');
  };

  const handleTranslatePage = (text: string) => {
    setShowAI(true);
    if (window.innerWidth < 1024) setCurrentView('ai');
    handleSendMessage(`ترجم النص التالي بدقة:\n${text.slice(0, 600)}`, 'translate');
  };

  const handleSelectView = (view: ActiveView) => {
    setCurrentView(view);
    setShowMobileMenu(false);
  };

  const mobileNavItems: Array<{ id: ActiveView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'الرئيسية', icon: LayoutDashboard },
    { id: 'search', label: 'بحث الويب', icon: Search },
    { id: 'downloads', label: 'التحميلات', icon: Download },
    { id: 'ai', label: 'المساعد', icon: Sparkles },
    { id: 'browser', label: 'تصفح', icon: Compass },
  ];

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#090d16] text-slate-100 font-['Cairo',sans-serif]">
      {/* 1. Top Browser Chrome: Tabs & Smart Search Omnibox */}
      <BrowserChrome
        tabs={tabs}
        activeTabId={activeTabId}
        onSelectTab={handleSelectTab}
        onCloseTab={handleCloseTab}
        onNewTab={handleNewTab}
        onNavigate={handleNavigate}
        isSplitView={isSplitView}
        onToggleSplitView={() => setIsSplitView(!isSplitView)}
        isReaderMode={isReaderMode}
        onToggleReaderMode={() => setIsReaderMode(!isReaderMode)}
        onOpenTaskManager={() => setShowTaskManager(true)}
        onOpenSecurityModal={() => setShowSecurityModal(true)}
        onToggleDownloads={() => setShowDownloads(!showDownloads)}
        onToggleAI={() => setShowAI(!showAI)}
        onToggleSettings={() => setShowSettingsModal(true)}
        onToggleMobileMenu={() => setShowMobileMenu((prev) => !prev)}
        onOpenSearchOverlay={() => setShowSearchOverlay(true)}
        showDownloads={showDownloads}
        showAI={showAI}
        activeDownloadsCount={activeDownloadsCount}
      />

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Desktop Left: Download Manager Column */}
        {showDownloads && (
          <div className="hidden lg:flex h-full">
            <DownloadManager
              downloads={downloads}
              onTogglePause={handleTogglePause}
              onCancelDownload={handleCancelDownload}
              onPauseAll={handlePauseAll}
              onResumeAll={handleResumeAll}
              onAddNewDownload={handleAddNewDownload}
              onWebSearch={handleWebSearch}
            />
          </div>
        )}

        {/* Desktop Middle-Left: AI Assistant Column */}
        {showAI && (
          <div className="hidden lg:flex h-full">
            <AIAssistant
              chatHistory={chatHistory}
              onSendMessage={handleSendMessage}
              currentTabContent={{
                title: activeTab.content.title,
                body: activeTab.content.body,
              }}
            />
          </div>
        )}

        {/* Center Main Content Area (Full width on mobile, flexible on desktop) */}
        <main className="flex-1 min-w-0 flex flex-col h-full overflow-hidden bg-[#0a0f1d] relative">
          {currentView === 'dashboard' ? (
            <ArchitectureView
              processes={processes}
              onTriggerTabSleeping={handleTriggerTabSleeping}
              onOpenSplitView={() => {
                setCurrentView('browser');
                setIsSplitView(true);
              }}
              onRunSecurityAudit={() => setShowSecurityModal(true)}
              onOpenTaskManager={() => setShowTaskManager(true)}
            />
          ) : currentView === 'search' ? (
            <WebSearchView
              initialQuery={activeSearchQuery}
              activeResult={activeSearchResult}
              isSearching={isSearching}
              onSearch={handleWebSearch}
              onOpenSourceInTab={handleOpenSourceInTab}
              onOpenUrlDirect={handleOpenUrlInBrowser}
              onSummarize={handleSummarizePage}
              onTranslate={handleTranslatePage}
              onSaveDownload={handleSaveMediaDownload}
              searchHistory={searchHistory}
              onClearHistory={() => setSearchHistory([])}
            />
          ) : currentView === 'downloads' ? (
            <div className="flex-1 flex justify-center overflow-hidden lg:p-4">
              <div className="w-full h-full lg:max-w-lg lg:rounded-2xl lg:overflow-hidden lg:border lg:border-slate-800">
                <DownloadManager
                  downloads={downloads}
                  onTogglePause={handleTogglePause}
                  onCancelDownload={handleCancelDownload}
                  onPauseAll={handlePauseAll}
                  onResumeAll={handleResumeAll}
                  onAddNewDownload={handleAddNewDownload}
                  onWebSearch={handleWebSearch}
                />
              </div>
            </div>
          ) : currentView === 'ai' ? (
            <div className="flex-1 flex justify-center overflow-hidden lg:p-4">
              <div className="w-full h-full lg:max-w-2xl lg:rounded-2xl lg:overflow-hidden lg:border lg:border-slate-800">
                <AIAssistant
                  chatHistory={chatHistory}
                  onSendMessage={handleSendMessage}
                  currentTabContent={{
                    title: activeTab.content.title,
                    body: activeTab.content.body,
                  }}
                />
              </div>
            </div>
          ) : (
            <WebCanvas
              activeTab={activeTab}
              secondTab={secondTab}
              isSplitView={isSplitView}
              isReaderMode={isReaderMode}
              onToggleReaderMode={() => setIsReaderMode(!isReaderMode)}
              onSummarize={handleSummarizePage}
              onTranslate={handleTranslatePage}
              onNavigateInTab={handleNavigateInTab}
              onTabMetaUpdate={handleTabMetaUpdate}
              onBackToSearch={activeSearchQuery ? () => setCurrentView('search') : undefined}
              onSaveDownload={handleSaveMediaDownload}
            />
          )}
        </main>

        {/* Desktop Right: Sidebar Navigation */}
        <div className="hidden lg:flex h-full">
          <Sidebar
            currentView={currentView}
            onSelectView={handleSelectView}
            activeDownloadsCount={activeDownloadsCount}
            totalSavedMemoryMB={totalSavedMemoryMB}
            cpuUsage={cpuUsage}
          />
        </div>

        {/* Mobile Drawer Sidebar */}
        {showMobileMenu && (
          <div className="lg:hidden fixed inset-0 z-50 flex justify-end">
            <div
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setShowMobileMenu(false)}
            />
            <div className="relative z-10 h-full shadow-2xl">
              <Sidebar
                currentView={currentView}
                onSelectView={handleSelectView}
                activeDownloadsCount={activeDownloadsCount}
                totalSavedMemoryMB={totalSavedMemoryMB}
                cpuUsage={cpuUsage}
                onCloseMobile={() => setShowMobileMenu(false)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden bg-[#0f172a] border-t border-slate-800/90 px-2 py-1.5 flex items-center justify-around shrink-0 select-none">
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelectView(item.id)}
              className={`relative flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-medium transition ${
                isActive ? 'text-sky-400 bg-sky-950/50' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
              {item.id === 'downloads' && activeDownloadsCount > 0 && (
                <span className="absolute top-0.5 left-1 bg-emerald-500 text-black text-[9px] font-bold px-1 rounded-full leading-tight">
                  {activeDownloadsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* 3. Bottom Status Bar */}
      <StatusBar
        totalSavedMemoryMB={totalSavedMemoryMB}
        gpuEnabled={gpuEnabled}
      />

      {/* 4. Modals */}
      <ProcessManagerModal
        isOpen={showTaskManager}
        onClose={() => setShowTaskManager(false)}
        processes={processes}
        onKillProcess={(id) =>
          setProcesses((prev) => prev.filter((p) => p.id !== id))
        }
        onToggleSleepProcess={(id) =>
          setProcesses((prev) =>
            prev.map((p) =>
              p.id === id
                ? {
                    ...p,
                    status: p.status === 'sleeping' ? 'active' : 'sleeping',
                    memoryMB: p.status === 'sleeping' ? 140 : 35,
                  }
                : p
            )
          )
        }
      />

      <SecurityInspectorModal
        isOpen={showSecurityModal}
        onClose={() => setShowSecurityModal(false)}
        activeUrl={activeTab.url}
      />

      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        gpuEnabled={gpuEnabled}
        onToggleGpu={() => setGpuEnabled(!gpuEnabled)}
      />

      <SearchOverlay
        isOpen={showSearchOverlay}
        onClose={() => setShowSearchOverlay(false)}
        initialValue={activeTab.tabType === 'search' ? activeTab.searchQuery || '' : ''}
        activeTabTitle={activeTab.title}
        activeTabUrl={activeTab.url}
        searchHistory={searchHistory}
        onSubmitSearch={handleNavigate}
        onRemoveHistoryItem={(q) =>
          setSearchHistory((prev) => prev.filter((item) => item !== q))
        }
        onClearHistory={() => setSearchHistory([])}
      />
    </div>
  );
}
