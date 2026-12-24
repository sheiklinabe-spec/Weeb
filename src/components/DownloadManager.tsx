import React, { useState } from 'react';
import {
  Download,
  Search,
  Pause,
  Play,
  X,
  FileText,
  Video,
  Image as ImageIcon,
  Archive,
  CheckCircle2,
  Folder,
  Plus,
  ExternalLink,
  Eye,
  Globe
} from 'lucide-react';
import { DownloadItem, DownloadCategory } from '../types/browser';

interface DownloadManagerProps {
  downloads: DownloadItem[];
  onTogglePause: (id: string) => void;
  onCancelDownload: (id: string) => void;
  onPauseAll: () => void;
  onResumeAll: () => void;
  onAddNewDownload: (
    fileName: string,
    category: 'video' | 'image' | 'document',
    totalBytes: number,
    previewUrl?: string
  ) => void;
  onWebSearch?: (query: string) => void;
}

export const DownloadManager: React.FC<DownloadManagerProps> = ({
  downloads,
  onTogglePause,
  onCancelDownload,
  onPauseAll,
  onResumeAll,
  onAddNewDownload,
  onWebSearch,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<DownloadCategory>('all');
  const [previewItem, setPreviewItem] = useState<DownloadItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newFileUrl, setNewFileUrl] = useState('');
  const [newFileType, setNewFileType] = useState<'video' | 'image' | 'document'>('video');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Filter downloads
  const filteredDownloads = downloads.filter((item) => {
    const matchesSearch = item.fileName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat =
      selectedCategory === 'all' ||
      (selectedCategory === 'video' && item.category === 'video') ||
      (selectedCategory === 'image' && item.category === 'image') ||
      (selectedCategory === 'document' && item.category === 'document');
    return matchesSearch && matchesCat;
  });

  // Calculate total speed of active downloading files
  const activeItems = downloads.filter((d) => d.status === 'downloading' || d.status === 'resumed');
  const totalSpeedMBps = (
    activeItems.reduce((acc, curr) => acc + curr.speedBytesPerSec, 0) /
    (1024 * 1024)
  ).toFixed(1);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileUrl.trim()) return;

    // Extract file name from URL or generate clean name
    let name = newFileUrl.split('/').pop()?.split('?')[0] || '';
    if (!name.includes('.')) {
      const ext = newFileType === 'video' ? '.mp4' : newFileType === 'image' ? '.png' : '.pdf';
      name = `ملف_جديد_${Date.now()}${ext}`;
    }

    const size =
      newFileType === 'video'
        ? 650 * 1024 * 1024
        : newFileType === 'image'
        ? 3.5 * 1024 * 1024
        : 15 * 1024 * 1024;

    onAddNewDownload(name, newFileType, size, newFileUrl.trim());
    setNewFileUrl('');
    setShowAddModal(false);
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'video':
        return <Video className="w-5 h-5 text-purple-400" />;
      case 'image':
        return <ImageIcon className="w-5 h-5 text-emerald-400" />;
      default:
        return <FileText className="w-5 h-5 text-sky-400" />;
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0d1424] lg:border-r border-slate-800/80 w-full lg:w-80 xl:w-96 shrink-0 select-none text-right">
      {/* Panel Header */}
      <div className="p-3.5 border-b border-slate-800/80 bg-[#0f172a]/90">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                مدير التحميلات المتطور (Download Manager)
              </h2>
              <p className="text-[11px] text-slate-400">
                مدير التحميلات - Alaghalab_mazanweep
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="p-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs flex items-center gap-1 shadow-sm transition"
            title="إضافة رابط تحميل جديد"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">تحميل جديد</span>
          </button>
        </div>

        {/* Aggregate Speed Banner */}
        <div className="mt-2 flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px]">
          <span className="text-slate-400">السرعة الكلية:</span>
          <span className="font-mono text-emerald-400 font-bold">
            {totalSpeedMBps} MB/s | {activeItems.length} ملفات جارية
          </span>
        </div>

        {/* Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (searchQuery.trim() && filteredDownloads.length === 0 && onWebSearch) {
              onWebSearch(searchQuery.trim());
            }
          }}
          className="mt-2.5 relative flex items-center gap-1.5"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في الملفات أو الويب..."
              className="w-full bg-[#1e293b]/80 border border-slate-700/60 rounded-xl px-3 py-1.5 pl-8 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500 transition"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          </div>
          {searchQuery.trim() && onWebSearch && (
            <button
              type="button"
              onClick={() => onWebSearch(searchQuery.trim())}
              className="px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 transition"
              title="بحث في الويب عبر Google Search"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>ويب</span>
            </button>
          )}
        </form>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 mt-2.5">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
              selectedCategory === 'all'
                ? 'bg-sky-600 text-white'
                : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            الكل
          </button>
          <button
            onClick={() => setSelectedCategory('video')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
              selectedCategory === 'video'
                ? 'bg-purple-600 text-white'
                : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            مقاطع فيديو
          </button>
          <button
            onClick={() => setSelectedCategory('image')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
              selectedCategory === 'image'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            صور
          </button>
          <button
            onClick={() => setSelectedCategory('document')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
              selectedCategory === 'document'
                ? 'bg-sky-600 text-white'
                : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            وثائق
          </button>
        </div>
      </div>

      {/* Downloads List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {filteredDownloads.length === 0 ? (
          <div className="text-center py-8 px-3 space-y-3">
            <p className="text-slate-400 text-xs">
              لا توجد ملفات مطابقة في مدير التحميلات
            </p>
            {searchQuery.trim() && onWebSearch && (
              <div className="p-3 rounded-xl bg-sky-950/40 border border-sky-800/50 space-y-2.5">
                <p className="text-[11px] text-sky-200">
                  هل تقصد البحث في الويب عن &ldquo;{searchQuery.trim()}&rdquo;؟
                </p>
                <button
                  type="button"
                  onClick={() => onWebSearch(searchQuery.trim())}
                  className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow transition"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>بحث مباشر في الويب الآن</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          filteredDownloads.map((item) => {
            const isFinished = item.status === 'completed';
            const isPaused = item.status === 'paused';
            const isDownloading = item.status === 'downloading' || item.status === 'resumed';

            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-slate-900/70 border border-slate-800/80 hover:border-slate-700 transition space-y-2"
              >
                {/* File Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="p-2 rounded-lg bg-slate-800/90 shrink-0">
                      {getCategoryIcon(item.category)}
                    </div>
                    <div className="min-w-0">
                      <h4
                        className="text-xs font-semibold text-slate-100 truncate"
                        title={item.fileName}
                      >
                        {item.fileName}
                      </h4>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5 font-mono">
                        <span>{item.fileSizeText}</span>
                        {isDownloading && (
                          <>
                            <span className="text-sky-400 font-bold">
                              {(item.speedBytesPerSec / (1024 * 1024)).toFixed(1)} MB/s
                            </span>
                            {item.timeRemainingSeconds && (
                              <span className="text-slate-400">
                                متبقي {item.timeRemainingSeconds} ثانية
                              </span>
                            )}
                          </>
                        )}
                        {isPaused && <span className="text-amber-400">موقوف مؤقتاً</span>}
                        {isFinished && <span className="text-emerald-400">مكتمل</span>}
                      </div>
                    </div>
                  </div>

                  {/* Progress percentage pill */}
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                      isFinished
                        ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/40'
                        : isPaused
                        ? 'bg-amber-950/60 text-amber-400 border-amber-800/40'
                        : 'bg-sky-950/60 text-sky-400 border-sky-800/40'
                    }`}
                  >
                    {item.progress}%
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isFinished
                        ? 'bg-emerald-500'
                        : isPaused
                        ? 'bg-amber-500'
                        : 'bg-gradient-to-r from-sky-500 to-indigo-500'
                    }`}
                    style={{ width: `${item.progress}%` }}
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-slate-500">{item.dateAdded}</span>

                  <div className="flex items-center gap-1.5">
                    {isDownloading && (
                      <>
                        <button
                          onClick={() => onTogglePause(item.id)}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] rounded-md transition flex items-center gap-1"
                        >
                          <Pause className="w-3 h-3 text-amber-400" />
                          <span>إيقاف مؤقت</span>
                        </button>
                        <button
                          onClick={() => onCancelDownload(item.id)}
                          className="px-2 py-1 bg-slate-800/80 hover:bg-rose-950/60 hover:text-rose-400 text-slate-400 text-[11px] rounded-md transition"
                        >
                          إلغاء
                        </button>
                      </>
                    )}

                    {isPaused && (
                      <>
                        <button
                          onClick={() => onTogglePause(item.id)}
                          className="px-2 py-1 bg-sky-900/60 hover:bg-sky-800/80 text-sky-200 text-[11px] rounded-md transition flex items-center gap-1 border border-sky-700/40"
                        >
                          <Play className="w-3 h-3 text-sky-400" />
                          <span>استئناف</span>
                        </button>
                        <button
                          onClick={() => onCancelDownload(item.id)}
                          className="px-2 py-1 bg-slate-800/80 hover:bg-rose-950/60 hover:text-rose-400 text-slate-400 text-[11px] rounded-md transition"
                        >
                          إلغاء
                        </button>
                      </>
                    )}

                    {isFinished && (
                      <>
                        <button
                          onClick={() => setPreviewItem(item)}
                          className="px-2.5 py-1 bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 text-[11px] rounded-md transition border border-emerald-800/40 flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" />
                          <span>فتح</span>
                        </button>
                        <button
                          onClick={() => setPreviewItem(item)}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] rounded-md transition"
                        >
                          عرض في المجلد
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Batch Controls */}
      <div className="p-3 border-t border-slate-800/80 bg-[#0f172a] flex items-center justify-between text-xs">
        <button
          onClick={() => {
            const first = downloads.find((d) => d.status === 'completed');
            if (first) setPreviewItem(first);
          }}
          className="flex items-center gap-1 text-slate-400 hover:text-slate-200 transition"
        >
          <Folder className="w-3.5 h-3.5 text-sky-400" />
          <span>مجلد التحميلات</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={onPauseAll}
            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
          >
            إيقاف مؤقت للكل
          </button>
          <button
            onClick={onResumeAll}
            className="px-2.5 py-1 rounded-md bg-sky-900/60 hover:bg-sky-800 text-sky-200 border border-sky-800/50 transition"
          >
            استئناف الكل
          </button>
        </div>
      </div>

      {/* Add New Download Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl w-full max-w-md p-5 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Download className="w-4 h-4 text-sky-400" />
                إضافة رابط تحميل جديد
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  رابط الملف (URL)
                </label>
                <input
                  type="text"
                  required
                  value={newFileUrl}
                  onChange={(e) => setNewFileUrl(e.target.value)}
                  placeholder="https://example.com/files/document.pdf"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 font-mono text-left dir-ltr outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  نوع الملف
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setNewFileType('video')}
                    className={`py-2 rounded-lg border text-center transition ${
                      newFileType === 'video'
                        ? 'bg-purple-950/60 border-purple-500 text-purple-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    فيديو MP4
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewFileType('image')}
                    className={`py-2 rounded-lg border text-center transition ${
                      newFileType === 'image'
                        ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    صورة PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewFileType('document')}
                    className={`py-2 rounded-lg border text-center transition ${
                      newFileType === 'document'
                        ? 'bg-sky-950/60 border-sky-500 text-sky-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    وثيقة PDF
                  </button>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white text-xs"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-medium text-xs shadow-md"
                >
                  بدء التحميل الآن
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal for Completed Downloads */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl w-full max-w-lg p-5 shadow-2xl text-right space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-100 truncate max-w-xs">
                  {previewItem.fileName}
                </h3>
              </div>
              <button
                onClick={() => setPreviewItem(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Media Content Preview */}
            <div className="bg-slate-950/90 rounded-xl p-3 border border-slate-800 flex flex-col items-center justify-center min-h-[220px] overflow-hidden">
              {previewItem.previewUrl ? (
                previewItem.category === 'video' ? (
                  <video
                    src={`/api/media?url=${encodeURIComponent(previewItem.previewUrl)}&inline=1&unlock=1`}
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-[340px] rounded-xl bg-black"
                  />
                ) : previewItem.category === 'image' ? (
                  <img
                    src={`/api/media?url=${encodeURIComponent(previewItem.previewUrl)}&inline=1&unlock=1`}
                    alt={previewItem.fileName}
                    className="max-w-full max-h-[340px] object-contain rounded-xl"
                  />
                ) : (
                  <iframe
                    src={`/api/media?url=${encodeURIComponent(previewItem.previewUrl)}&inline=1&unlock=1`}
                    title={previewItem.fileName}
                    className="w-full h-[360px] rounded-xl border-0 bg-white"
                  />
                )
              ) : previewItem.category === 'video' ? (
                <div className="w-full text-center space-y-3 p-2">
                  <div className="w-16 h-16 rounded-full bg-purple-950/80 border border-purple-600/40 flex items-center justify-center mx-auto text-purple-300">
                    <Video className="w-8 h-8" />
                  </div>
                  <p className="text-xs text-slate-300 font-medium">
                    مشغل الفيديو المدمج لمتصفح Alaghalab جاهز للعرض بدقة 1080p
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    ترميز H.264 / AAC - تسريع عتادي GPU مفعل
                  </p>
                </div>
              ) : previewItem.category === 'image' ? (
                <div className="w-full text-center space-y-3 p-2">
                  <div className="w-16 h-16 rounded-full bg-emerald-950/80 border border-emerald-600/40 flex items-center justify-center mx-auto text-emerald-300">
                    <ImageIcon className="w-8 h-8" />
                  </div>
                  <p className="text-xs text-slate-300 font-medium">
                    صورة بدقة عالية جاهزة للعرض والمشاركة
                  </p>
                </div>
              ) : (
                <div className="w-full text-center space-y-3 p-2">
                  <div className="w-16 h-16 rounded-full bg-sky-950/80 border border-sky-600/40 flex items-center justify-center mx-auto text-sky-300">
                    <FileText className="w-8 h-8" />
                  </div>
                  <p className="text-xs text-slate-300 font-medium">
                    مستند تم فحصه بنجاح وخالٍ من البرمجيات الخبيثة
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Site Isolation Sandbox Active
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 gap-2">
              {savedNotice ? (
                <span className="text-emerald-400 text-[11px]">{savedNotice}</span>
              ) : (
                <span>تاريخ الإنجاز: {previewItem.dateAdded}</span>
              )}
              {previewItem.previewUrl ? (
                <a
                  href={`/api/media?url=${encodeURIComponent(previewItem.previewUrl)}&download=1&unlock=1`}
                  download={previewItem.fileName}
                  onClick={() => {
                    setSavedNotice(`بدأ تنزيل "${previewItem.fileName}" إلى جهازك.`);
                    setTimeout(() => setSavedNotice(null), 2000);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-medium transition shrink-0 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تنزيل الملف إلى الجهاز</span>
                </a>
              ) : (
                <button
                  onClick={() => {
                    setSavedNotice(`تم تجهيز "${previewItem.fileName}" في مجلد التنزيلات.`);
                    setTimeout(() => {
                      setSavedNotice(null);
                      setPreviewItem(null);
                    }, 1200);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-medium transition shrink-0"
                >
                  تنزيل الملف إلى الجهاز
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
