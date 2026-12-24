import { BrowserProcess, BrowserTab, DownloadItem, ChatMessage } from '../types/browser';

export const INITIAL_PROCESSES: BrowserProcess[] = [
  {
    id: 'proc-browser',
    pid: 1042,
    name: 'Browser Process',
    nameAr: 'عملية المتصفح الرئيسية (Browser Process)',
    type: 'browser',
    cpu: 2.3,
    memoryMB: 184,
    sandboxed: false,
    status: 'active',
  },
  {
    id: 'proc-network',
    pid: 1120,
    name: 'Network Process',
    nameAr: 'عملية الشبكة وإدارة التدفقات (Network Process)',
    type: 'network',
    cpu: 0.9,
    memoryMB: 96,
    sandboxed: true,
    status: 'active',
  },
  {
    id: 'proc-gpu',
    pid: 1195,
    name: 'GPU Process',
    nameAr: 'عملية معالجة الرسوميات (GPU Process)',
    type: 'gpu',
    cpu: 3.5,
    memoryMB: 265,
    sandboxed: true,
    status: 'active',
  },
  {
    id: 'proc-tab-1',
    pid: 2041,
    name: 'Renderer: Alaghalab_mazanweep',
    nameAr: 'عملية التصيير المعزولة (Alaghalab Dashboard)',
    type: 'renderer',
    cpu: 1.4,
    memoryMB: 142,
    sandboxed: true,
    status: 'active',
    origin: 'https://alaghalab.internal',
  },
  {
    id: 'proc-tab-2',
    pid: 2210,
    name: 'Renderer: Site Isolation Specs',
    nameAr: 'عملية التصيير المعزولة (Security Spec)',
    type: 'renderer',
    cpu: 0.0,
    memoryMB: 38,
    sandboxed: true,
    status: 'sleeping',
    origin: 'https://security.chromium.org',
  },
  {
    id: 'proc-tab-3',
    pid: 2380,
    name: 'Renderer: WebGPU & Wasm Lab',
    nameAr: 'عملية التصيير المعزولة (WebGPU Lab)',
    type: 'renderer',
    cpu: 0.0,
    memoryMB: 42,
    sandboxed: true,
    status: 'sleeping',
    origin: 'https://gpuweb.github.io',
  },
];

export const INITIAL_DOWNLOADS: DownloadItem[] = [
  {
    id: 'dl-1',
    fileName: 'محاضرة_الذكاء_الاصطناعي_المتقدم.mp4',
    category: 'video',
    totalBytes: 1181116006, // 1.1 GB
    downloadedBytes: 874025844, // ~812 MB
    speedBytesPerSec: 15204352, // 14.5 MB/s
    status: 'downloading',
    progress: 74,
    mimeType: 'video/mp4',
    fileSizeText: '812 MB / 1.1 GB',
    dateAdded: 'اليوم، 11:20 ص',
    timeRemainingSeconds: 21,
    previewUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
  },
  {
    id: 'dl-2',
    fileName: 'حزمة_رسوميات_WebGPU_والتصيير.zip',
    category: 'document',
    totalBytes: 419430400, // 400 MB
    downloadedBytes: 201326592, // 192 MB
    speedBytesPerSec: 5452595, // 5.2 MB/s
    status: 'resumed',
    progress: 48,
    mimeType: 'application/zip',
    fileSizeText: '192 MB / 400 MB',
    dateAdded: 'اليوم، 11:15 ص',
    timeRemainingSeconds: 40,
  },
  {
    id: 'dl-3',
    fileName: 'تقرير_بنية_المتصفح_الحديث.pdf',
    category: 'document',
    totalBytes: 4404019, // 4.2 MB
    downloadedBytes: 4404019,
    speedBytesPerSec: 0,
    status: 'completed',
    progress: 100,
    mimeType: 'application/pdf',
    fileSizeText: 'مكتمل - 4.2 MB',
    dateAdded: 'اليوم، 10:45 ص',
  },
  {
    id: 'dl-4',
    fileName: 'صورة_توضيحية_العمليات.png',
    category: 'image',
    totalBytes: 2936012, // 2.8 MB
    downloadedBytes: 2936012,
    speedBytesPerSec: 0,
    status: 'completed',
    progress: 100,
    mimeType: 'image/png',
    fileSizeText: 'مكتمل - 2.8 MB',
    dateAdded: 'أمس، 09:30 م',
  },
];

export const INITIAL_TABS: BrowserTab[] = [
  {
    id: 'tab-1',
    title: 'Alaghalab_mazanweep | متصفح ويب تقدمي',
    url: 'https://alaghalab.internal/dashboard',
    pinned: true,
    isSleeping: false,
    savedMemoryMB: 0,
    memoryMB: 142,
    processId: 'proc-tab-1',
    isSecure: true,
    readerModeAvailable: false,
    content: {
      title: 'متصفح Alaghalab_mazanweep - بيئة الويب الحديثة',
      description: 'الخصائص المعمارية والوظيفية لمتصفح الويب الحديث متعدد العمليات',
      body: `يمثل متصفح الويب الحديث بيئة تشغيل متكاملة تعتمد على بنية متعددة العمليات (Multi-Process Architecture) لتحقيق العزل الأمني، وترشيد استهلاك موارد النظام، وتوفير آليات مدمجة لحماية الخصوصية.`,
      readingTime: '5 دقائق',
    },
  },
  {
    id: 'tab-2',
    title: 'عزل المواقع والأمن السيبراني (Site Isolation)',
    url: 'https://security.chromium.org/site-isolation-guide',
    pinned: false,
    isSleeping: true,
    savedMemoryMB: 220,
    memoryMB: 38,
    processId: 'proc-tab-2',
    isSecure: true,
    readerModeAvailable: true,
    content: {
      title: 'دليل عزل المواقع (Site Isolation Architecture)',
      description: 'كيف يمنع المتصفح تسريب الذاكرة بين النطاقات المختلفة؟',
      body: `عزل المواقع (Site Isolation) هو حاجز أمني في المتصفحات الحديثة يُلزم كل موقع ويب ومحتوى مضمن بالعمل في عملية تصيير منفصلة عن باقي المواقع. هذا يمنع الهجمات الجانبية مثل Spectre من استخراج كلمات المرور وبيانات الجلسات حتى لو كان الموقع مخترقاً.`,
      readingTime: '7 دقائق',
      author: 'قسم أمن محركات الويب',
      date: '2026',
    },
  },
  {
    id: 'tab-3',
    title: 'توثيق WebAssembly و WebGPU للمتصفحات',
    url: 'https://gpuweb.github.io/specs/webgpu-architecture',
    pinned: false,
    isSleeping: true,
    savedMemoryMB: 310,
    memoryMB: 42,
    processId: 'proc-tab-3',
    isSecure: true,
    readerModeAvailable: true,
    content: {
      title: 'الرسوميات والحوسبة عالية الأداء عبر WebGPU',
      description: 'معيار الجيل الجديد للوصول المباشر إلى بطاقة الرسوميات داخل الويب',
      body: `يوفر WebGPU واجهة برمجية منخفضة المستوى تسمح لمطوري الويب بتنفيذ مهام الحوسبة المتوازية وتدريب نماذج الذكاء الاصطناعي وتصيير المشاهد ثلاثية الأبعاد بسرعة تقارب التطبيقات الأصلية، دون استهلاك مفرط للمعالج الرئيسي.`,
      readingTime: '9 دقائق',
      author: 'فريق معايير W3C',
      date: '2026',
    },
  },
];

export const INITIAL_CHAT: ChatMessage[] = [
  {
    id: 'msg-1',
    role: 'user',
    content: 'لخص لي مفهوم عزل المواقع (Site Isolation) في المتصفح الحديث؟',
    timestamp: '11:25 ص',
    mode: 'chat',
  },
  {
    id: 'msg-2',
    role: 'assistant',
    content: `عزل المواقع (Site Isolation): هو آلية أمنية متطورة تُسند كل نطاق أصلي (Origin) إلى عملية نظام مستقلة ومعزولة كلياً داخل بيئة محصورة (Sandbox).

مزايا العزل:
• يمنع النطاقات غير الموثوقة أو الضارة من قراءة ذاكرة المواقع الأخرى.
• حماية قاطعة من هجمات التنفيذ التخميني (مثل Spectre و Meltdown).
• حماية تامة لملفات تعريف الارتباط الحساسة والرموز الأمنية (Auth Tokens).`,
    timestamp: '11:25 ص',
    mode: 'chat',
  },
];
