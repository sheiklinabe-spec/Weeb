export type SiteCategory = 'adult' | 'video' | 'media_stock' | 'file' | 'search' | 'web';

export interface SiteClassification {
  category: SiteCategory;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  requiresNotice: boolean;
  badgeTone: 'rose' | 'purple' | 'amber' | 'cyan' | 'emerald' | 'slate';
}

const SEARCH_ENGINE_HOSTS = [
  'bing.com',
  'www.bing.com',
  'google.com',
  'www.google.com',
  'yandex.com',
  'yandex.ru',
  'duckduckgo.com',
  'lite.duckduckgo.com',
  'html.duckduckgo.com',
  'search.brave.com',
  'brave.com',
  'wikipedia.org',
  'ar.wikipedia.org',
  'en.wikipedia.org',
];

export function classifySiteUrl(url: string, title = ''): SiteClassification {
  const combined = `${url} ${title}`.toLowerCase();
  let hostname = '';
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    hostname = '';
  }

  if (
    /(stripchat|stchat|pornhub|xvideos|xhamster|chaturbate|redtube|youporn|xnxx|brazzers|onlyfans|cam4|bongacams|livejasmin|explicit\.bing|nsfw|18\+|xxx|porn)/i.test(
      combined
    )
  ) {
    return {
      category: 'adult',
      labelAr: 'موقع محتوى غير مفلتر (+18)',
      labelEn: 'Unfiltered Content (+18)',
      descAr:
        'تنبيه: هذا الموقع يحتوي على محتوى مرئي أو بث مباشر غير مفلتر للبالغين. يتطلب موافقتك اليدوية للعرض والاستعراض الحر.',
      descEn:
        'Notice: This site contains unfiltered adult media or live streams. Confirm manually to browse unrestricted.',
      requiresNotice: true,
      badgeTone: 'rose',
    };
  }

  if (
    hostname &&
    SEARCH_ENGINE_HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`)) &&
    !hostname.includes('explicit')
  ) {
    return {
      category: 'search',
      labelAr: 'محرك بحث ومعرفة',
      labelEn: 'Search & Knowledge Engine',
      descAr: 'بوابة محرك بحث أو موسوعة معرفية مفتوحة للعرض المباشر.',
      descEn: 'Open search engine or knowledge portal ready for direct browsing.',
      requiresNotice: false,
      badgeTone: 'emerald',
    };
  }

  if (
    /\.(mp4|webm|mov|m4v|mkv)(\?|$)/i.test(url) ||
    /(youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|dailymotion\.com|twitch\.tv|rumble\.com)/i.test(hostname)
  ) {
    return {
      category: 'video',
      labelAr: 'منصة فيديو وبث مرئي',
      labelEn: 'Video & Streaming Platform',
      descAr:
        'تنبيه: هذه الوجهة عبارة عن مقطع أو منصة فيديو وبث مرئي. وافق يدوياً لفتحه في وضع الويب بدون قيود.',
      descEn:
        'Notice: This destination is a video file or streaming platform. Approve manually to view unrestricted.',
      requiresNotice: true,
      badgeTone: 'purple',
    };
  }

  if (
    /\.(png|jpe?g|webp|gif|svg|avif)(\?|$)/i.test(url) ||
    /(dreamstime\.com|shutterstock\.com|gettyimages\.com|istockphoto\.com|pinterest\.com|unsplash\.com|pexels\.com|deviantart\.com|flickr\.com)/i.test(
      hostname
    )
  ) {
    return {
      category: 'media_stock',
      labelAr: 'معرض صور ووسائط مرئية',
      labelEn: 'Image & Visual Media Gallery',
      descAr:
        'تنبيه: هذه الصفحة عبارة عن معرض صور أو وسائط مرئية. سيتم فتحها أو تجاوز التحقق تلقائياً لعرض الصور بجودة عالية.',
      descEn:
        'Notice: This destination is an image or visual media gallery. Approve to load images and bypass verification challenges.',
      requiresNotice: true,
      badgeTone: 'amber',
    };
  }

  if (
    /\.(pdf|apk|zip|rar|7z|docx?|xlsx?|pptx?|exe|dmg)(\?|$)/i.test(url) ||
    /download[-_]?apk|\/download\b/i.test(combined)
  ) {
    return {
      category: 'file',
      labelAr: 'ملف أو تطبيق للتنزيل',
      labelEn: 'Downloadable File / Package',
      descAr:
        'تنبيه: يوجّه هذا الرابط إلى صفحة تنزيل ملف أو تطبيق أو مستند. راجع النطاق ثم وافق للعرض أو التنزيل.',
      descEn:
        'Notice: This URL leads to a downloadable file, package, or document page. Approve to view or download.',
      requiresNotice: true,
      badgeTone: 'cyan',
    };
  }

  return {
    category: 'web',
    labelAr: 'موقع ويب خارجي',
    labelEn: 'External Website',
    descAr:
      'تنبيه: أنت على وشك استعراض موقع ويب خارجي مباشر عبر بوابة Alaghalab. وافق يدوياً لفتحه في وضع الويب بدون قيود.',
    descEn:
      'Notice: You are about to view an external website via the Alaghalab gateway. Approve manually to browse unrestricted.',
    requiresNotice: true,
    badgeTone: 'slate',
  };
}
