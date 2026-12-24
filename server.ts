import express from 'express';
import http from 'http';
import https from 'https';
import zlib from 'zlib';
import dns from 'dns/promises';
import net from 'net';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Middleware for parsing JSON with generous limit for audio payloads
app.use(express.json({ limit: '25mb' }));

// Shared Gemini clients
let geminiCooldownUntil = 0;

// Bounded in-memory LRU caches for ultra-fast browsing, search, and media display
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class BoundedTtlCache<T> {
  private map = new Map<string, CacheEntry<T>>();
  constructor(private maxEntries: number) {}

  get(key: string): T | null {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return null;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.map.has(key)) this.map.delete(key);
    while (this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
      else break;
    }
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

const browseHtmlCache = new BoundedTtlCache<{ html: string; finalUrl: string; status: number }>(60);
const mediaAssetCache = new BoundedTtlCache<{ buf: Buffer; contentType: string }>(120);
const serpResponseCache = new BoundedTtlCache<Record<string, any>>(80);
const translationCache = new BoundedTtlCache<string>(500);

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

const getAudioGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

type ConnectionRouteId = 'auto' | 'ipv4' | 'ipv6' | 'firefox' | 'safari';

const serverEgressIps: { ipv4: string | null; ipv6: string | null; updatedAt: number } = {
  ipv4: null,
  ipv6: null,
  updatedAt: 0,
};

async function refreshServerEgressIps(): Promise<{ ipv4: string | null; ipv6: string | null }> {
  if (serverEgressIps.updatedAt && Date.now() - serverEgressIps.updatedAt < 300_000) {
    return { ipv4: serverEgressIps.ipv4, ipv6: serverEgressIps.ipv6 };
  }
  const probe = (host: string, family: 4 | 6) =>
    new Promise<string | null>((resolve) => {
      const req = https.request({ hostname: host, path: '/', family, timeout: 3000 }, (r) => {
        let out = '';
        r.on('data', (c) => (out += c));
        r.on('end', () => resolve(out.trim() || null));
      });
      req.on('error', () => resolve(null));
      req.on('timeout', () => {
        req.destroy();
        resolve(null);
      });
      req.end();
    });
  const [v4, v6] = await Promise.all([probe('api4.ipify.org', 4), probe('api6.ipify.org', 6)]);
  if (v4) serverEgressIps.ipv4 = v4;
  if (v6) serverEgressIps.ipv6 = v6;
  serverEgressIps.updatedAt = Date.now();
  return { ipv4: serverEgressIps.ipv4, ipv6: serverEgressIps.ipv6 };
}

void refreshServerEgressIps();

// Health check & Multi-IP Network Routes inspection endpoints
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.get('/api/network-routes', async (req, res) => {
  const ips = await refreshServerEgressIps();
  res.json({
    ips,
    routes: [
      { id: 'auto', labelAr: 'تلقائي (تبديل متعدد IPv4/IPv6)', labelEn: 'Auto Multi-IP Pool' },
      { id: 'ipv4', labelAr: `IPv4 مباشر${ips.ipv4 ? ` (${ips.ipv4})` : ''}`, labelEn: `Direct IPv4${ips.ipv4 ? ` (${ips.ipv4})` : ''}` },
      { id: 'ipv6', labelAr: `IPv6 مباشر${ips.ipv6 ? ` (${ips.ipv6.slice(0, 18)}…)` : ''}`, labelEn: `Direct IPv6` },
      { id: 'firefox', labelAr: 'مسار Firefox + IPv4', labelEn: 'Firefox Gecko + IPv4' },
      { id: 'safari', labelAr: 'مسار Safari + IPv4', labelEn: 'Safari macOS + IPv4' },
    ],
  });
});

// Real-time Google Search Autocomplete suggestions endpoint
app.get('/api/search/suggest', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    return res.json({ query: '', suggestions: [] });
  }

  try {
    const hasArabic = /[\u0600-\u06FF]/.test(q);
    const hl = hasArabic ? 'ar' : 'en';
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=${hl}&q=${encodeURIComponent(q)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);

    if (!response.ok) {
      return res.json({ query: q, suggestions: [] });
    }

    const data = await response.json();
    const suggestions = Array.isArray(data?.[1])
      ? data[1].filter((item: unknown) => typeof item === 'string').slice(0, 8)
      : [];

    res.json({ query: q, suggestions });
  } catch {
    res.json({ query: q, suggestions: [] });
  }
});

// Visual Search endpoint: identify an uploaded image with Gemini and return a search query
app.post('/api/ai/vision-search', async (req, res) => {
  try {
    const { imageData, mimeType } = req.body;
    if (!imageData || typeof imageData !== 'string') {
      return res.status(400).json({ error: 'لم يتم استلام صورة صالحة' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ error: 'مفتاح Gemini API غير مهيأ' });
    }

    const base64Data = imageData.includes(',') ? imageData.split(',')[1] : imageData;
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: mimeType || 'image/jpeg',
          data: base64Data,
        },
        {
          type: 'text',
          text: 'حدد العنصر أو الموضوع الرئيسي في هذه الصورة وأعطني عبارة بحث قصيرة ودقيقة (من 2 إلى 6 كلمات فقط باللغة العربية أو الإنجليزية حسب الأوضح) للبحث عنها في الويب. أعد عبارة البحث فقط بدون أي مقدمات أو علامات اقتباس.',
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const detectedQuery = (interaction.output_text || '').trim().replace(/^["«']|["»']$/g, '');
    if (!detectedQuery) {
      return res.status(422).json({ error: 'تعذر التعرف على موضوع الصورة' });
    }

    res.json({ query: detectedQuery });
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/ai/vision-search] status=${info.status} ${info.message}`);
    res.status(info.status).json({ error: info.message || 'تعذر تحليل الصورة للبحث' });
  }
});

// Escape HTML entities safely for server-rendered fallback pages
function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Check whether an IPv4 or IPv6 address is private, loopback, link-local, or reserved
function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

// Strict SSRF validation for external HTTP(S) URLs
async function validateExternalUrl(rawUrl: string): Promise<URL | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    return null;
  }

  if (net.isIP(host)) {
    return isPrivateIp(host) ? null : parsed;
  }

  try {
    const addresses = await dns.lookup(host, { all: true });
    if (!addresses.length) return null;
    if (addresses.some((entry) => isPrivateIp(entry.address))) return null;
  } catch {
    return null;
  }

  return parsed;
}

// Choose appropriate User-Agent across multi-browser & multi-route profiles
function getUpstreamUserAgent(
  hostname: string,
  viewMode: 'desktop' | 'mobile' = 'desktop',
  profile: 'chrome' | 'firefox' | 'safari' = 'chrome'
): string {
  if (hostname.endsWith('wikipedia.org') || hostname.endsWith('wikimedia.org')) {
    return 'AlaghalabBrowser/1.0 (+https://alaghalab.internal; contact@alaghalab.internal)';
  }
  if (profile === 'firefox') {
    return viewMode === 'mobile'
      ? 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0'
      : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
  }
  if (profile === 'safari') {
    return viewMode === 'mobile'
      ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
      : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
  }
  if (viewMode === 'mobile') {
    return 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  }
  return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
}

// Enforce real SafeSearch=OFF query parameters on search engines when safeSearchOff / unlock is active
function applySafeSearchOffToUrl(rawUrl: string, safeSearchOff: boolean): string {
  if (!safeSearchOff) return rawUrl;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (host.endsWith('bing.com') && (u.pathname.startsWith('/search') || u.pathname.startsWith('/images') || u.pathname.startsWith('/videos') || u.pathname === '/')) {
      u.searchParams.set('adlt', 'off');
      return u.toString();
    }
    if (host.endsWith('duckduckgo.com')) {
      u.searchParams.set('kp', '-2');
      return u.toString();
    }
    if (host.endsWith('google.com') && u.pathname.startsWith('/search')) {
      u.searchParams.set('safe', 'off');
      return u.toString();
    }
    if (host.endsWith('yandex.com') || host.endsWith('yandex.ru')) {
      u.searchParams.set('fyandex', '0');
      return u.toString();
    }
  } catch {
    // ignore
  }
  return rawUrl;
}

function buildUnrestrictedCookies(hostname: string, safeSearchOff: boolean): string | undefined {
  if (!safeSearchOff) return undefined;
  const h = hostname.toLowerCase();
  if (h.endsWith('bing.com')) {
    return 'SRCHHPGUSR=ADLT=OFF&NRSLT=20; _SS=SID=1; SRCHUSR=DOB=20250101';
  }
  if (h.endsWith('duckduckgo.com')) {
    return 'kp=-2';
  }
  if (h.endsWith('brave.com')) {
    return 'safesearch=off; useLocation=false';
  }
  if (h.endsWith('yandex.com') || h.endsWith('yandex.ru')) {
    return 'yp=1999999999.sp.aflt%3A1';
  }
  if (h.endsWith('youtube.com')) {
    return 'PREF=f2=8000000&hl=ar';
  }
  return undefined;
}

interface NodeHttpResponse {
  status: number;
  ok: boolean;
  headers: { get: (name: string) => string | null };
  arrayBuffer: () => Promise<ArrayBuffer>;
}

// Low-level multi-IP (IPv4 / IPv6) HTTP(S) client supporting real address-family selection and gzip/br/deflate decoding
function nodeHttpFetch(
  targetUrl: string,
  opts: { headers: Record<string, string>; family?: 4 | 6; timeoutMs: number }
): Promise<NodeHttpResponse> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const mod = parsed.protocol === 'http:' ? http : https;
    const reqOpts: https.RequestOptions = {
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'http:' ? 80 : 443),
      path: `${parsed.pathname}${parsed.search}`,
      method: 'GET',
      headers: {
        ...opts.headers,
        'Accept-Encoding': 'gzip, deflate, br',
      },
      family: opts.family,
      timeout: opts.timeoutMs,
    };

    const req = mod.request(reqOpts, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => {
        const rawBuf = Buffer.concat(chunks);
        const enc = String(res.headers['content-encoding'] || '').toLowerCase();
        const finish = (decoded: Buffer) => {
          const status = res.statusCode || 500;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            headers: {
              get: (name: string) => {
                const v = res.headers[name.toLowerCase()];
                if (Array.isArray(v)) return v[0] ?? null;
                return typeof v === 'string' ? v : null;
              },
            },
            arrayBuffer: async () =>
              decoded.buffer.slice(decoded.byteOffset, decoded.byteOffset + decoded.byteLength) as ArrayBuffer,
          });
        };

        try {
          if (enc.includes('br')) {
            zlib.brotliDecompress(rawBuf, (err, d) => finish(err ? rawBuf : d));
          } else if (enc.includes('gzip')) {
            zlib.gunzip(rawBuf, (err, d) => finish(err ? rawBuf : d));
          } else if (enc.includes('deflate')) {
            zlib.inflate(rawBuf, (err, d) => finish(err ? rawBuf : d));
          } else {
            finish(rawBuf);
          }
        } catch {
          finish(rawBuf);
        }
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('Upstream request timeout'));
    });
    req.on('error', (err) => reject(err));
    req.end();
  });
}

// Unwrap known search-engine click-tracking redirects (e.g. Bing /ck/a?!&u=a1<base64url> or news apiclick)
function unwrapKnownRedirectUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();

    // Bing click tracker: https://www.bing.com/ck/a?!&...&u=a1<base64url>
    if (host.endsWith('bing.com') && parsed.pathname.startsWith('/ck/a')) {
      const u = parsed.searchParams.get('u');
      if (u && u.length > 2) {
        const b64Part = u.startsWith('a1') ? u.slice(2) : u;
        const normalized = b64Part.replace(/-/g, '+').replace(/_/g, '/');
        const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
        const decoded = Buffer.from(padded, 'base64').toString('utf8').trim();
        if (decoded.startsWith('http://') || decoded.startsWith('https://')) {
          return decoded;
        }
        if (decoded.startsWith('/')) {
          return new URL(decoded, 'https://www.bing.com').toString();
        }
      }
    }

    // Bing News apiclick redirect: https://www.bing.com/news/apiclick.aspx?...&url=<encoded>
    if (host.endsWith('bing.com') && parsed.pathname.includes('apiclick')) {
      const target = parsed.searchParams.get('url');
      if (target && /^https?:\/\//i.test(target)) {
        return target;
      }
    }

    // Unwrap accidental nested/corrupted /api/browse?url=... paths (e.g. from <base href> resolution)
    if (parsed.pathname === '/api/browse' && parsed.searchParams.get('url')) {
      const inner = parsed.searchParams.get('url')!;
      if (/^https?:\/\//i.test(inner)) {
        return unwrapKnownRedirectUrl(inner);
      }
    }

    // Google outbound redirect: https://www.google.com/url?q=<encoded>
    if (host.endsWith('google.com') && parsed.pathname === '/url') {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (target && /^https?:\/\//i.test(target)) {
        return target;
      }
    }
  } catch {
    // ignore malformed URL
  }
  return rawUrl;
}

// Safely extract a redirect URL from Bing/JS interstitial redirect HTML pages
function extractInterstitialRedirectUrl(html: string, currentUrl: string): string | null {
  // 1. Bing /ck/a interstitial JS redirect: var u = "https://...";
  try {
    const u = new URL(currentUrl);
    if (u.hostname.toLowerCase().endsWith('bing.com') && u.pathname.startsWith('/ck/a')) {
      const m = html.match(/var\s+u\s*=\s*["'](https?:\/\/[^"']+)["']/i);
      if (m?.[1]) return decodeHtmlEntities(m[1]);
    }
  } catch {
    // ignore
  }

  // 2. Tiny HTML pages whose sole purpose is a <meta http-equiv="refresh" content="0;url=...">
  if (html.length < 15000) {
    const refreshMatch = html.match(
      /<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["'][^"']*url\s*=\s*([^"'\s>]+)/i
    ) || html.match(
      /<meta[^>]+content=["'][^"']*url\s*=\s*([^"'\s>]+)[^>]*http-equiv=["']?refresh["']?/i
    );
    if (refreshMatch?.[1]) {
      const target = decodeHtmlEntities(refreshMatch[1]);
      if (/^https?:\/\//i.test(target)) return target;
    }
  }

  return null;
}

// Decode HTML buffer respecting Content-Type or <meta charset> (fixes garbled windows-1256 Arabic pages!)
async function decodeResponseHtml(response: { headers: { get: (n: string) => string | null }; arrayBuffer: () => Promise<ArrayBuffer> }): Promise<string> {
  const buf = await response.arrayBuffer();
  const contentType = response.headers.get('content-type') || '';
  const headerCharset = contentType.match(/charset=([^\s;]+)/i)?.[1]?.replace(/["']/g, '');
  let charset = headerCharset || '';

  if (!charset) {
    const peek = new TextDecoder('latin1').decode(buf.slice(0, 2048));
    charset =
      peek.match(/<meta[^>]+charset=["']?\s*([a-zA-Z0-9_-]+)/i)?.[1] ||
      peek.match(/content=["'][^"']*charset=([a-zA-Z0-9_-]+)/i)?.[1] ||
      'utf-8';
  }

  try {
    return new TextDecoder(charset.toLowerCase()).decode(buf);
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(buf);
  }
}

function getAcceptLanguageHeader(lang?: string): string {
  if (lang === 'en') return 'en-US,en;q=0.9,ar;q=0.5';
  if (lang === 'ar') return 'ar-SA,ar;q=0.95,en-US;q=0.7,en;q=0.6';
  return 'ar-SA,ar;q=0.9,en-US;q=0.8,en;q=0.7';
}

function detectTextDirection(text: string): 'rtl' | 'ltr' {
  const arCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const enCount = (text.match(/[A-Za-z]/g) || []).length;
  return arCount > enCount * 0.4 && arCount > 5 ? 'rtl' : 'ltr';
}

// Detect anti-bot JS verification challenges, search engine CAPTCHAs (/sorry/, showcaptchafast), or Cloudflare interstitials
function isAntiBotChallengeHtml(status: number, html: string, finalUrl = ''): boolean {
  const lowerUrl = finalUrl.toLowerCase();
  if (/google\.[^/]+\/sorry\//i.test(lowerUrl) || /yandex\.[^/]+\/showcaptcha/i.test(lowerUrl)) {
    return true;
  }
  if (/g-recaptcha|unusual traffic from your computer|حركة مرور غير معتادة|showcaptchafast|smartcaptcha/i.test(html)) {
    return true;
  }
  if (/duckduckgo\.com/i.test(lowerUrl) && (status === 202 || /anomaly\.js|If this error persists/i.test(html))) {
    return true;
  }
  const isBlockedCode = status === 403 || status === 406 || status === 429 || status === 202 || status === 451 || status === 503;
  const trimmed = html.trim();
  if (isBlockedCode && trimmed.length < 22000) {
    if (
      /Just a moment|cf-browser-verification|Checking your browser|is loading \.\.\.|Enable JavaScript and cookies|Attention Required|Access Denied|px-captcha|PerimeterX|challenge-platform|Verify you are human/i.test(
        trimmed
      ) ||
      trimmed.length < 600
    ) {
      return true;
    }
  }
  if (
    trimmed.length < 15000 &&
    /<title[^>]*>\s*(Just a moment|Attention Required|Access Denied|Dreamstime is loading|Please Wait|Cloudflare|Verification)/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return isBlockedCode && trimmed.length < 400;
}

// Safely follow redirects up to 5 hops with SSRF validation, SafeSearch OFF cookies, and real multi-IP (IPv4/IPv6) + multi-browser rotation
async function safeFetchExternal(
  startUrl: string,
  timeoutMs = 10000,
  lang: string = 'auto',
  viewMode: 'desktop' | 'mobile' = 'desktop',
  options?: { safeSearchOff?: boolean; route?: ConnectionRouteId }
): Promise<{ response: NodeHttpResponse; finalUrl: string }> {
  const safeSearchOff = options?.safeSearchOff !== false;
  const route: ConnectionRouteId = options?.route || 'auto';
  let currentUrl = applySafeSearchOffToUrl(unwrapKnownRedirectUrl(startUrl), safeSearchOff);
  const acceptLang = getAcceptLanguageHeader(lang);

  const attemptProfiles: Array<{ family?: 4 | 6; profile: 'chrome' | 'firefox' | 'safari'; mode: 'desktop' | 'mobile' }> =
    route === 'ipv4'
      ? [
          { family: 4, profile: 'chrome', mode: viewMode },
          { family: 4, profile: 'firefox', mode: viewMode },
        ]
      : route === 'ipv6'
      ? [
          { family: 6, profile: 'chrome', mode: viewMode },
          { family: 4, profile: 'chrome', mode: viewMode },
        ]
      : route === 'firefox'
      ? [
          { family: 4, profile: 'firefox', mode: viewMode },
          { family: 6, profile: 'firefox', mode: viewMode },
        ]
      : route === 'safari'
      ? [
          { family: 4, profile: 'safari', mode: viewMode },
          { family: 6, profile: 'safari', mode: viewMode },
        ]
      : [
          { family: 4, profile: 'chrome', mode: viewMode },
          { family: 6, profile: 'chrome', mode: viewMode === 'desktop' ? 'mobile' : 'desktop' },
          { family: 4, profile: 'firefox', mode: viewMode },
          { family: 4, profile: 'safari', mode: viewMode },
        ];

  for (let hop = 0; hop < 5; hop++) {
    currentUrl = applySafeSearchOffToUrl(unwrapKnownRedirectUrl(currentUrl), safeSearchOff);
    const validated = await validateExternalUrl(currentUrl);
    if (!validated) {
      throw new Error('تم حظر هذا العنوان لأسباب أمنية (نطاق محلي أو غير مسموح به)');
    }

    const doFetch = async (attempt: {
      family?: 4 | 6;
      profile: 'chrome' | 'firefox' | 'safari';
      mode: 'desktop' | 'mobile';
    }): Promise<NodeHttpResponse> => {
      const ua = getUpstreamUserAgent(validated.hostname, attempt.mode, attempt.profile);
      const headers: Record<string, string> = {
        'User-Agent': ua,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': acceptLang,
        'Upgrade-Insecure-Requests': '1',
        'Cache-Control': 'no-cache',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-User': '?1',
      };
      const cookieHeader = buildUnrestrictedCookies(validated.hostname, safeSearchOff);
      if (cookieHeader) {
        headers.Cookie = cookieHeader;
      }
      return await nodeHttpFetch(validated.toString(), {
        headers,
        family: attempt.family,
        timeoutMs,
      });
    };

    let response = await doFetch(attemptProfiles[0]);
    const isWiki = validated.hostname.endsWith('wikipedia.org') || validated.hostname.endsWith('wikimedia.org');

    const needsRotate = (r: NodeHttpResponse) => {
      if (r.status === 403 || r.status === 406 || r.status === 429 || r.status === 202 || r.status === 503) return true;
      const loc = r.headers.get('location') || '';
      if (/google\.[^/]+\/sorry\/|yandex\.[^/]+\/showcaptcha/i.test(loc)) return true;
      return false;
    };

    if (!isWiki && needsRotate(response)) {
      for (let idx = 1; idx < attemptProfiles.length; idx++) {
        try {
          const alt = await doFetch(attemptProfiles[idx]);
          if (alt.ok || (!needsRotate(alt) && alt.status >= 300 && alt.status < 400)) {
            response = alt;
            break;
          }
        } catch {
          // try next IP / profile in pool
        }
      }
    }

    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      const resolvedLoc = new URL(location, validated.toString()).toString();
      // If search engine redirects straight to CAPTCHA (/sorry/ or showcaptchafast), return so gateway renders live fallback immediately
      if (/google\.[^/]+\/sorry\/|yandex\.[^/]+\/showcaptcha/i.test(resolvedLoc)) {
        return { response, finalUrl: resolvedLoc };
      }
      currentUrl = applySafeSearchOffToUrl(unwrapKnownRedirectUrl(resolvedLoc), safeSearchOff);
      continue;
    }

    return { response, finalUrl: validated.toString() };
  }
  throw new Error('تم تجاوز الحد الأقصى لعمليات إعادة التوجيه');
}

// Inject <base href>, fast preconnects, broken-image proxy fallback, live Arabic DOM translator, desktop fit-zoom, and navigation bridge
function rewriteHtmlForGateway(
  html: string,
  finalUrl: string,
  unlock = false,
  viewMode: 'desktop' | 'mobile' = 'desktop',
  autoTranslateAr = false,
  safeSearchOff = true,
  route: ConnectionRouteId = 'auto'
): string {
  const safeBase = escapeHtml(finalUrl);
  let originHint = '';
  try {
    originHint = new URL(finalUrl).origin;
  } catch {
    originHint = '';
  }
  const gatewaySuffix = `${unlock ? '&unlock=1' : ''}&view=${viewMode}${autoTranslateAr ? '&translate=ar' : ''}${
    safeSearchOff ? '&safesearch=off' : '&safesearch=on'
  }${route !== 'auto' ? `&route=${encodeURIComponent(route)}` : ''}`;
  const mediaSuffix = unlock ? '&unlock=1' : '';
  const bridgeScript = `
<script>
(function() {
  var BASE_URL = ${JSON.stringify(finalUrl)};
  var PROXY_ORIGIN = window.location.origin;
  var GATEWAY_QS = ${JSON.stringify(gatewaySuffix)};
  var MEDIA_QS = ${JSON.stringify(mediaSuffix)};
  var VIEW_MODE = ${JSON.stringify(viewMode)};
  var SAFE_SEARCH_OFF = ${JSON.stringify(safeSearchOff)};
  var TRANSLATE_ACTIVE = ${JSON.stringify(autoTranslateAr)};
  var ARABIC_RE = /[\\u0600-\\u06FF]/;
  var ORIG_TEXT_MAP = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var ORIG_HTML_DIR = document.documentElement ? document.documentElement.getAttribute('dir') : null;
  var ORIG_HTML_LANG = document.documentElement ? document.documentElement.getAttribute('lang') : null;
  var TRANSLATING = false;

  function unwrapUrl(raw) {
    try {
      var p = new URL(raw, BASE_URL);
      var h = p.hostname.toLowerCase();
      if (h.endsWith('bing.com') && p.pathname.indexOf('/ck/a') === 0) {
        var u = p.searchParams.get('u');
        if (u && u.length > 2) {
          var b = u.indexOf('a1') === 0 ? u.slice(2) : u;
          b = b.replace(/-/g, '+').replace(/_/g, '/');
          while (b.length % 4) b += '=';
          var dec = atob(b);
          if (/^https?:\\/\\//i.test(dec)) return dec;
          if (dec.charAt(0) === '/') return new URL(dec, 'https://www.bing.com').toString();
        }
      }
      if (h.endsWith('bing.com') && p.pathname.indexOf('apiclick') !== -1) {
        var t = p.searchParams.get('url');
        if (t && /^https?:\\/\\//i.test(t)) return t;
      }
      if ((p.pathname === '/api/browse' || p.pathname === '/api/media') && p.searchParams.get('url')) {
        var nested = p.searchParams.get('url');
        if (/^https?:\\/\\//i.test(nested)) return unwrapUrl(nested);
      }
      if (h.endsWith('google.com') && p.pathname === '/url') {
        var g = p.searchParams.get('q') || p.searchParams.get('url');
        if (g && /^https?:\\/\\//i.test(g)) return g;
      }
      return p.toString();
    } catch (e) {
      return null;
    }
  }

  function toProxyUrl(absUrl) {
    return PROXY_ORIGIN + '/api/browse?url=' + encodeURIComponent(absUrl) + GATEWAY_QS + (TRANSLATE_ACTIVE && GATEWAY_QS.indexOf('translate=ar') === -1 ? '&translate=ar' : '');
  }

  function toMediaProxyUrl(absUrl) {
    return PROXY_ORIGIN + '/api/media?url=' + encodeURIComponent(absUrl) + MEDIA_QS;
  }

  function isAlreadyProxied(rawUrl) {
    try {
      var u = new URL(rawUrl, window.location.href);
      return u.origin === PROXY_ORIGIN && u.pathname.indexOf('/api/') === 0;
    } catch (e) {
      return false;
    }
  }

  function proxyMediaElementOnce(el) {
    if (!el || el.getAttribute('data-alaghalab-retried') === '1') return;
    var rawSrc = el.getAttribute('src') || el.currentSrc || '';
    if (!rawSrc || rawSrc.indexOf('data:') === 0 || rawSrc.indexOf('blob:') === 0 || isAlreadyProxied(rawSrc)) return;
    var abs = unwrapUrl(rawSrc);
    if (!abs || !/^https?:\\/\\//i.test(abs)) return;
    el.setAttribute('data-alaghalab-retried', '1');
    el.setAttribute('src', toMediaProxyUrl(abs));
  }

  // Live DOM Instant Arabic Translator (zero-reload toggle + SPA MutationObserver support)
  function restoreOriginalDomText() {
    if (!ORIG_TEXT_MAP || !document.body) return;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = w.nextNode())) {
      if (ORIG_TEXT_MAP.has(node)) {
        node.nodeValue = ORIG_TEXT_MAP.get(node);
      }
    }
    var els = document.querySelectorAll('[data-alaghalab-orig-placeholder],[data-alaghalab-orig-title]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.hasAttribute('data-alaghalab-orig-placeholder')) {
        el.setAttribute('placeholder', el.getAttribute('data-alaghalab-orig-placeholder'));
      }
      if (el.hasAttribute('data-alaghalab-orig-title')) {
        el.setAttribute('title', el.getAttribute('data-alaghalab-orig-title'));
      }
    }
    if (document.documentElement) {
      if (ORIG_HTML_DIR) document.documentElement.setAttribute('dir', ORIG_HTML_DIR);
      else document.documentElement.removeAttribute('dir');
      if (ORIG_HTML_LANG) document.documentElement.setAttribute('lang', ORIG_HTML_LANG);
    }
  }

  function translateLivePageToArabic() {
    if (!TRANSLATE_ACTIVE || TRANSLATING || !document.body) return;
    TRANSLATING = true;
    var targets = [];
    var uniqueTexts = [];
    var textIndex = Object.create(null);

    function addTarget(setter, str) {
      var clean = (str || '').replace(/\\s+/g, ' ').trim();
      if (!clean || clean.length < 2 || clean.length > 500) return;
      if (!/[A-Za-z]{2,}/.test(clean)) return;
      if (ARABIC_RE.test(clean) && !/[A-Za-z]{4,}/.test(clean)) return;
      if (/^(https?:\\/\\/|www\\.|\\d+[.,\\d]*$)/.test(clean)) return;
      if (textIndex[clean] === undefined) {
        if (uniqueTexts.length >= 45) return;
        textIndex[clean] = uniqueTexts.length;
        uniqueTexts.push(clean);
      }
      targets.push({ setter: setter, key: clean });
    }

    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = w.nextNode())) {
      var p = node.parentElement;
      if (!p) continue;
      var tag = p.tagName ? p.tagName.toUpperCase() : '';
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'CODE' || tag === 'PRE') continue;
      if (p.getAttribute('data-alaghalab-tr') === '1') continue;
      var origVal = node.nodeValue || '';
      if (ORIG_TEXT_MAP && !ORIG_TEXT_MAP.has(node)) ORIG_TEXT_MAP.set(node, origVal);
      (function(n, parentEl) {
        addTarget(function(tr) {
          n.nodeValue = tr;
          parentEl.setAttribute('data-alaghalab-tr', '1');
        }, origVal);
      })(node, p);
    }

    var attrEls = document.querySelectorAll('input[placeholder],textarea[placeholder],[title]');
    for (var i = 0; i < attrEls.length; i++) {
      var el = attrEls[i];
      var ph = el.getAttribute('placeholder');
      if (ph && el.getAttribute('data-alaghalab-tr-ph') !== '1') {
        if (!el.hasAttribute('data-alaghalab-orig-placeholder')) el.setAttribute('data-alaghalab-orig-placeholder', ph);
        (function(eEl) {
          addTarget(function(tr) {
            eEl.setAttribute('placeholder', tr);
            eEl.setAttribute('data-alaghalab-tr-ph', '1');
          }, ph);
        })(el);
      }
    }

    if (!uniqueTexts.length) {
      TRANSLATING = false;
      return;
    }

    fetch(PROXY_ORIGIN + '/api/translate/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: uniqueTexts, targetLang: 'ar' })
    })
      .then(function(r) { return r.json(); })
      .then(function(data) {
        if (!TRANSLATE_ACTIVE || !Array.isArray(data && data.translations)) return;
        for (var j = 0; j < targets.length; j++) {
          var idx = textIndex[targets[j].key];
          var translated = data.translations[idx];
          if (translated && typeof translated === 'string') {
            targets[j].setter(translated);
          }
        }
        if (document.documentElement) {
          document.documentElement.setAttribute('lang', 'ar');
        }
      })
      .catch(function() {})
      .finally(function() { TRANSLATING = false; });
  }

  window.addEventListener('message', function(ev) {
    var d = ev && ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'alaghalab-translate-page') {
      TRANSLATE_ACTIVE = Boolean(d.active);
      if (TRANSLATE_ACTIVE) {
        var marked = document.querySelectorAll('[data-alaghalab-tr],[data-alaghalab-tr-ph]');
        for (var i = 0; i < marked.length; i++) {
          marked[i].removeAttribute('data-alaghalab-tr');
          marked[i].removeAttribute('data-alaghalab-tr-ph');
        }
        translateLivePageToArabic();
      } else {
        restoreOriginalDomText();
      }
    }
  });

  // Transparently rescue hotlink/ISP/CORS-blocked images & videos inside proxied websites
  document.addEventListener('error', function(e) {
    var target = e.target;
    if (!target || !target.tagName) return;
    var tag = target.tagName.toUpperCase();
    if (tag === 'IMG' || tag === 'VIDEO' || tag === 'AUDIO' || tag === 'SOURCE') {
      proxyMediaElementOnce(target);
      if (tag === 'SOURCE' && target.parentElement && target.parentElement.load) {
        try { target.parentElement.load(); } catch (err) {}
      }
    }
  }, true);

  function navigateInsideGateway(rawUrl, useReplace) {
    if (!rawUrl) return;
    if (isAlreadyProxied(rawUrl)) {
      if (useReplace) window.location.replace(rawUrl);
      else window.location.assign(rawUrl);
      return;
    }
    var abs = unwrapUrl(rawUrl);
    if (!abs || !/^https?:\\/\\//i.test(abs)) return;
    try {
      window.parent.postMessage({ type: 'alaghalab-navigate', url: abs, title: document.title || '' }, '*');
    } catch (e) {}
    var proxied = toProxyUrl(abs);
    if (useReplace) {
      window.location.replace(proxied);
    } else {
      window.location.assign(proxied);
    }
  }

  // Override window.open so popups open inside the gateway window instead of breaking out
  try {
    window.open = function(u) {
      if (typeof u === 'string' && u) navigateInsideGateway(u, false);
      return null;
    };
  } catch (e) {}

  // Neutralize history.pushState/replaceState cross-origin SecurityError caused by <base href>
  try {
    var origPush = history.pushState.bind(history);
    var origReplace = history.replaceState.bind(history);
    history.pushState = function(state, title, url) {
      try { return origPush(state, title, url ? undefined : url); } catch (e) {}
    };
    history.replaceState = function(state, title, url) {
      try { return origReplace(state, title, url ? undefined : url); } catch (e) {}
    };
  } catch (e) {}

  // Intercept Chromium Navigation API (catches location.href/assign/replace/script redirects!)
  try {
    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('navigate', function(e) {
        if (!e.destination || !e.destination.url) return;
        if (!e.cancelable || e.hashChange || e.downloadRequest) return;
        var dest = e.destination.url;
        if (isAlreadyProxied(dest)) return;
        if (/^https?:\\/\\//i.test(dest)) {
          e.preventDefault();
          navigateInsideGateway(dest, e.navigationType === 'replace');
        }
      });
    }
  } catch (e) {}

  // Fit wide desktop sites cleanly inside mobile iframes so edges aren't cropped
  function fitDesktopViewportIfNeeded() {
    if (VIEW_MODE !== 'desktop' || !document.documentElement) return;
    try {
      var vw = window.innerWidth || 0;
      if (vw > 0 && vw < 720) {
        document.documentElement.style.zoom = '';
        var sw = document.documentElement.scrollWidth || 0;
        if (sw > vw + 24) {
          var ratio = Math.max(0.45, Math.min(1, vw / Math.min(1120, sw)));
          document.documentElement.style.zoom = ratio.toFixed(3);
        }
      }
    } catch (e) {}
  }

  // Notify parent of resolved page title, promote lazy images, fit desktop width, & attach live SPA translator
  window.addEventListener('DOMContentLoaded', function() {
    try {
      var imgs = document.querySelectorAll('img[data-src], img[data-lazy-src], img[data-original]');
      for (var i = 0; i < imgs.length; i++) {
        var img = imgs[i];
        var cur = img.getAttribute('src') || '';
        if (!cur || cur.indexOf('data:image/') === 0 || cur.indexOf('blank') !== -1) {
          var next = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original');
          if (next) img.setAttribute('src', next);
        }
      }
      fitDesktopViewportIfNeeded();
      setTimeout(fitDesktopViewportIfNeeded, 650);
      if (TRANSLATE_ACTIVE) {
        setTimeout(translateLivePageToArabic, 180);
      }
      if (typeof MutationObserver !== 'undefined' && document.body) {
        var moTimer = null;
        var mo = new MutationObserver(function() {
          if (!TRANSLATE_ACTIVE) return;
          if (moTimer) clearTimeout(moTimer);
          moTimer = setTimeout(translateLivePageToArabic, 450);
        });
        mo.observe(document.body, { childList: true, subtree: true });
      }
      window.parent.postMessage({ type: 'alaghalab-loaded', url: BASE_URL, title: document.title || '' }, '*');
    } catch (e) {}
  });
  window.addEventListener('resize', fitDesktopViewportIfNeeded);

  // Intercept ALL anchor clicks to keep navigation inside the web engine window
  document.addEventListener('click', function(e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#' || /^javascript:/i.test(href) || /^mailto:/i.test(href) || /^tel:/i.test(href)) return;
    var abs = unwrapUrl(href);
    if (abs && /^https?:\\/\\//i.test(abs)) {
      e.preventDefault();
      e.stopPropagation();
      navigateInsideGateway(abs, false);
    }
  }, true);

  // Intercept GET forms (e.g., search boxes inside Bing/Google/Yandex/Wikipedia) & keep SafeSearch=OFF
  document.addEventListener('submit', function(e) {
    var form = e.target;
    if (!form || form.tagName !== 'FORM') return;
    var method = (form.getAttribute('method') || 'get').toLowerCase();
    if (method !== 'get') return;
    var action = form.getAttribute('action') || BASE_URL;
    var target = unwrapUrl(action);
    if (!target || !/^https?:\\/\\//i.test(target)) return;
    try {
      var u = new URL(target);
      var fd = new FormData(form);
      fd.forEach(function(val, key) {
        if (typeof val === 'string') u.searchParams.append(key, val);
      });
      if (SAFE_SEARCH_OFF) {
        var h = u.hostname.toLowerCase();
        if (h.indexOf('bing.com') !== -1) u.searchParams.set('adlt', 'off');
        else if (h.indexOf('duckduckgo.com') !== -1) u.searchParams.set('kp', '-2');
        else if (h.indexOf('google.com') !== -1) u.searchParams.set('safe', 'off');
        else if (h.indexOf('yandex.') !== -1) u.searchParams.set('fyandex', '0');
      }
      e.preventDefault();
      e.stopPropagation();
      navigateInsideGateway(u.toString(), false);
    } catch (err) {}
  }, true);
})();
</script>`;

  // Strip ALL framing-restriction & auto-refresh meta tags
  let cleaned = html
    .replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '')
    .replace(/<meta[^>]+http-equiv=["']?X-Frame-Options["']?[^>]*>/gi, '')
    .replace(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*>/gi, '')
    .replace(/<meta[^>]+name=["']?referrer["']?[^>]*>/gi, '')
    .replace(/<base\b[^>]*>/gi, '')
    .replace(/target=(["'])?_(top|parent|blank)\1?/gi, 'target="_self"');

  if (viewMode === 'desktop') {
    cleaned = cleaned.replace(/<meta[^>]+name=["']?viewport["']?[^>]*>/gi, '');
  }

  // Unwrap Bing /ck/a click-tracker href attributes right in the HTML
  cleaned = cleaned.replace(
    /href=(["'])(https?:\/\/www\.bing\.com\/ck\/a\?[^"']+)\1/gi,
    (full, quote, rawHref) => {
      const decoded = unwrapKnownRedirectUrl(decodeHtmlEntities(rawHref));
      return decoded !== rawHref ? `href=${quote}${escapeHtml(decoded)}${quote}` : full;
    }
  );

  // Inject viewport (full desktop web mode vs mobile responsive) + fast preconnects
  const viewportTag =
    viewMode === 'desktop'
      ? '<meta name="viewport" content="width=1100,initial-scale=0.38,maximum-scale=4,user-scalable=yes">'
      : /<meta[^>]+name=["']?viewport["']?/i.test(cleaned)
      ? ''
      : '<meta name="viewport" content="width=device-width,initial-scale=1">';
  const preconnectTag = originHint
    ? `<link rel="dns-prefetch" href="${escapeHtml(originHint)}"><link rel="preconnect" href="${escapeHtml(originHint)}" crossorigin>`
    : '';

  const topInjection = `<meta charset="UTF-8">${viewportTag}${preconnectTag}<base href="${safeBase}" target="_self">${bridgeScript}`;
  if (/<head[^>]*>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<head([^>]*)>/i, `<head$1>${topInjection}`);
  } else {
    cleaned = `<head>${topInjection}</head>${cleaned}`;
  }

  return cleaned;
}

// Rich embedded HTML viewer when a browsed URL points directly to a video, image, audio, PDF, or text document
function renderDirectMediaOrDocViewer(finalUrl: string, contentType: string, lang: string, unlock: boolean): string | null {
  const lowerCt = contentType.toLowerCase();
  const isEn = lang === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const unlockQs = unlock ? '&unlock=1' : '';
  const mediaInlineUrl = `/api/media?url=${encodeURIComponent(finalUrl)}&inline=1${unlockQs}`;
  const mediaDownloadUrl = `/api/media?url=${encodeURIComponent(finalUrl)}&download=1${unlockQs}`;
  const safeUrl = escapeHtml(finalUrl);
  const titleName = escapeHtml(finalUrl.split('/').pop()?.split('?')[0] || finalUrl);

  let bodyMarkup = '';
  if (lowerCt.startsWith('image/')) {
    bodyMarkup = `<div class="stage"><img src="${mediaInlineUrl}" alt="${titleName}" style="max-width:100%;max-height:82vh;object-fit:contain;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.45)" /></div>`;
  } else if (lowerCt.startsWith('video/')) {
    bodyMarkup = `<div class="stage"><video src="${mediaInlineUrl}" controls autoplay playsinline style="width:100%;max-width:960px;max-height:80vh;border-radius:14px;background:#000"></video></div>`;
  } else if (lowerCt.startsWith('audio/')) {
    bodyMarkup = `<div class="stage"><div class="audio-box"><div style="font-size:15px;font-weight:700;margin-bottom:14px">${titleName}</div><audio src="${mediaInlineUrl}" controls autoplay style="width:100%"></audio></div></div>`;
  } else if (lowerCt.includes('application/pdf') || /\.pdf(\?|$)/i.test(finalUrl)) {
    bodyMarkup = `<iframe src="${mediaInlineUrl}" style="width:100%;height:calc(100vh - 54px);border:0;background:#fff"></iframe>`;
  } else {
    return null;
  }

  return `<!doctype html>
<html lang="${isEn ? 'en' : 'ar'}" dir="${dir}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${titleName}</title>
<style>
  body{margin:0;background:#090d16;color:#f1f5f9;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;flex-direction:column;min-height:100vh}
  .bar{height:54px;padding:0 14px;background:#0f172a;border-bottom:1px solid #1e293b;display:flex;align-items:center;justify-content:space-between;gap:10px}
  .name{font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .actions{display:flex;gap:8px;shrink:0}
  a.btn{text-decoration:none;padding:7px 14px;border-radius:10px;font-size:12px;font-weight:700;background:#0284c7;color:#fff}
  a.btn.sec{background:#1e293b;color:#e2e8f0}
  .stage{flex:1;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
  .audio-box{width:100%;max-width:480px;background:#0f172a;border:1px solid #1e293b;border-radius:18px;padding:24px;text-align:center}
</style>
</head>
<body>
  <div class="bar">
    <div class="name" dir="ltr">${titleName}</div>
    <div class="actions">
      <a class="btn" href="${mediaDownloadUrl}">${isEn ? 'Download File' : 'تنزيل الملف'}</a>
      <a class="btn sec" href="${safeUrl}" target="_blank" rel="noopener noreferrer">${isEn ? 'Original' : 'الأصلي'}</a>
    </div>
  </div>
  ${bodyMarkup}
</body>
</html>`;
}

function classifyGatewaySiteLabel(targetUrl: string): string {
  const lower = targetUrl.toLowerCase();
  if (/stripchat|stchat|pornhub|xvideos|xhamster|chaturbate|redtube|youporn|xnxx|brazzers|onlyfans|cam4|bongacams|livejasmin|explicit/.test(lower)) {
    return 'محتوى غير مفلتر / للبالغين (+18)';
  }
  if (/\.(mp4|webm|mov|m4v|mkv)(\?|$)|youtube\.|youtu\.be|vimeo\.|tiktok\.|dailymotion\./.test(lower)) {
    return 'منصة فيديو وبث مرئي';
  }
  if (/\.(png|jpe?g|webp|gif|svg|avif)(\?|$)|dreamstime\.|shutterstock\.|gettyimages\.|istockphoto\.|pinterest\.|unsplash\.|pexels\./.test(lower)) {
    return 'معرض صور ووسائط مرئية';
  }
  if (/\.(pdf|apk|zip|rar|docx?|xlsx?|pptx?)(\?|$)|download-apk/.test(lower)) {
    return 'ملف أو تطبيق للتنزيل';
  }
  return 'موقع ويب عام';
}

function buildSlugQueryFromUrl(targetUrl: string): string {
  try {
    const u = new URL(targetUrl);
    const hostWords = u.hostname.replace(/^www\./, '').replace(/\.(com|net|org|io|co|uk|tv|me)$/i, '');
    const pathWords = decodeURIComponent(u.pathname)
      .replace(/[-_/+]+/g, ' ')
      .replace(/\b(image\d+|html?|php|aspx|zh|ar|en)\b/gi, ' ')
      .replace(/\d{6,}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return `${hostWords} ${pathWords}`.trim().slice(0, 120);
  } catch {
    return targetUrl.slice(0, 80);
  }
}

function extractQueryFromGatewayUrl(rawUrl: string, depth = 0): { query: string; domain: string; isSearchEngine: boolean } {
  if (depth > 3) return { query: '', domain: rawUrl, isSearchEngine: false };
  try {
    const u = new URL(rawUrl);
    const domain = u.hostname.replace(/^www\./, '');
    // Unwrap Google /sorry/index?continue=... or Yandex ?retpath=...
    if (/\/sorry\//i.test(u.pathname) || /\/showcaptcha/i.test(u.pathname)) {
      const inner = u.searchParams.get('continue') || u.searchParams.get('retpath') || u.searchParams.get('u');
      if (inner && /^https?:\/\//i.test(inner)) {
        return extractQueryFromGatewayUrl(inner, depth + 1);
      }
      if (inner && /^[a-zA-Z0-9_-]+/.test(inner) && /retpath/i.test(rawUrl)) {
        try {
          const decoded = Buffer.from(inner.split(',')[0], 'base64').toString('utf8');
          if (/^https?:\/\//i.test(decoded)) return extractQueryFromGatewayUrl(decoded, depth + 1);
        } catch {
          // ignore
        }
      }
    }
    const q =
      u.searchParams.get('q') ||
      u.searchParams.get('p') ||
      u.searchParams.get('text') ||
      u.searchParams.get('search') ||
      '';
    const isSearchEngine = Boolean(q) && /google\.|bing\.|brave\.|duckduckgo\.|yandex\./i.test(domain);
    return { query: q, domain, isSearchEngine };
  } catch {
    return { query: '', domain: rawUrl, isSearchEngine: false };
  }
}

// Clean Arabic/English multi-IP unrestricted gateway renderer for blocked/CAPTCHA search engines & 403/Cloudflare sites
async function renderGatewayFallbackHtml(
  targetUrl: string,
  statusCode: number,
  originalUrl?: string,
  unlock = false,
  lang = 'auto',
  viewMode: 'desktop' | 'mobile' = 'desktop',
  autoTranslateAr = false,
  safeSearchOff = true,
  route: ConnectionRouteId = 'auto'
): Promise<string> {
  const fromOrig = originalUrl ? extractQueryFromGatewayUrl(originalUrl) : { query: '', domain: '', isSearchEngine: false };
  const fromTarget = extractQueryFromGatewayUrl(targetUrl);
  const query = fromTarget.query || fromOrig.query || '';
  const domain = fromOrig.domain || fromTarget.domain || targetUrl;
  const isSearchEngine = fromTarget.isSearchEngine || fromOrig.isSearchEngine;

  const siteCategoryLabel = classifyGatewaySiteLabel(originalUrl || targetUrl);
  const slugQuery = isSearchEngine && query ? query : buildSlugQueryFromUrl(originalUrl || targetUrl);
  const effectiveLang: 'ar' | 'en' = lang === 'en' ? 'en' : 'ar';

  let resolvedImages: SerpImageItem[] = [];
  let resolvedPages: SerpWebItem[] = [];
  let resolvedVideos: SerpVideoItem[] = [];

  try {
    const [bingOrganic, wikiDdg, imgPages, vidList, news] = await Promise.all([
      fetchBingWebResults(slugQuery, 12, effectiveLang, true),
      fetchLiveWebSources(slugQuery),
      fetchBingImagesAndPages(slugQuery, 12, effectiveLang, true),
      fetchBingVideos(slugQuery, false, 6, effectiveLang, true),
      isSearchEngine && query ? fetchBingNewsRss(query, 4, effectiveLang) : Promise.resolve([]),
    ]);
    resolvedImages = imgPages.images.slice(0, 12);
    resolvedVideos = vidList.slice(0, 6);
    const seen = new Set<string>();
    for (const p of bingOrganic) {
      if (!seen.has(p.url)) {
        seen.add(p.url);
        resolvedPages.push(p);
      }
    }
    for (const p of imgPages.pages) {
      if (!seen.has(p.url)) {
        seen.add(p.url);
        resolvedPages.push(p);
      }
    }
    for (const w of wikiDdg) {
      if (!seen.has(w.url)) {
        seen.add(w.url);
        resolvedPages.push({ title: w.title, url: w.url, domain: w.domain, siteName: w.domain, snippet: w.snippet, source: 'web' });
      }
    }
    for (const n of news) {
      if (!seen.has(n.url)) {
        seen.add(n.url);
        resolvedPages.push(n);
      }
    }
  } catch {
    // keep graceful fallback card below
  }

  const encodedQ = encodeURIComponent(query || slugQuery || domain);
  const qsSuffix = `${unlock ? '&unlock=1' : ''}&view=${viewMode}${autoTranslateAr ? '&translate=ar' : ''}${
    safeSearchOff ? '&safesearch=off' : '&safesearch=on'
  }${route !== 'auto' ? `&route=${encodeURIComponent(route)}` : ''}`;
  const bingHref = `/api/browse?url=${encodeURIComponent(`https://www.bing.com/search?q=${encodedQ}&adlt=off&mkt=ar-SA`)}&unlock=1&safesearch=off&view=${viewMode}`;
  const wikiHref = `/api/browse?url=${encodeURIComponent(`https://ar.wikipedia.org/w/index.php?search=${encodedQ}`)}&unlock=1&safesearch=off&view=${viewMode}`;
  const retryTarget = originalUrl || targetUrl;
  const retryWebHref = `/api/browse?url=${encodeURIComponent(retryTarget)}&unlock=1&safesearch=off&nocache=1&view=${viewMode}&route=ipv4${autoTranslateAr ? '&translate=ar' : ''}`;
  const safeTarget = escapeHtml(retryTarget);
  const safeDomain = escapeHtml(domain);

  if (resolvedImages.length > 0 || resolvedPages.length > 0 || resolvedVideos.length > 0) {
    const imgCards = resolvedImages.map((img) => {
      const mediaSrc = `/api/media?url=${encodeURIComponent(img.imageUrl)}&inline=1&unlock=1`;
      const thumbSrc = img.thumbUrl ? `/api/media?url=${encodeURIComponent(img.thumbUrl)}&inline=1&unlock=1` : mediaSrc;
      const dlSrc = `/api/media?url=${encodeURIComponent(img.imageUrl)}&download=1&unlock=1`;
      return `<div class="mcard">
        <a href="${mediaSrc}" target="_self"><img src="${thumbSrc}" onerror="if(this.src!=='${mediaSrc}')this.src='${mediaSrc}'" alt="${escapeHtml(img.title)}" loading="lazy"/></a>
        <div class="mmeta">
          <div class="mtitle">${escapeHtml(img.title)}</div>
          <div class="macts">
            <a href="${mediaSrc}">عرض الصورة</a>
            <a href="${dlSrc}">تنزيل</a>
          </div>
        </div>
      </div>`;
    }).join('');

    const vidCards = resolvedVideos.map((vid) => {
      const thumbSrc = vid.thumbnail ? `/api/media?url=${encodeURIComponent(vid.thumbnail)}&inline=1&unlock=1` : '';
      const browseVid = `/api/browse?url=${encodeURIComponent(vid.url)}${qsSuffix}`;
      return `<a class="vcard" href="${browseVid}">
        ${thumbSrc ? `<img src="${thumbSrc}" alt="${escapeHtml(vid.title)}" loading="lazy"/>` : ''}
        <div class="vtitle">${escapeHtml(vid.title)}</div>
        <div class="vdom">${escapeHtml(vid.domain)} ${vid.duration ? '• ' + escapeHtml(vid.duration) : ''}</div>
      </a>`;
    }).join('');

    const pageCards = resolvedPages.slice(0, 14).map((it) => {
      const proxied = `/api/browse?url=${encodeURIComponent(it.url)}${qsSuffix}`;
      return `<div class="res">
        <div class="dom">${escapeHtml(it.domain)}</div>
        <a class="rtitle" href="${proxied}">${escapeHtml(it.title)}</a>
        <div class="snip">${escapeHtml(it.snippet.slice(0, 240))}</div>
      </div>`;
    }).join('');

    return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${isSearchEngine ? `${escapeHtml(query)} — بوابة البحث الحر` : `استعراض مباشر — ${safeDomain}`}</title>
<style>
  body { margin:0; font-family:system-ui,-apple-system,"Segoe UI",sans-serif; background:#0b1120; color:#e2e8f0; }
  .top { position:sticky; top:0; z-index:10; background:#0f172a; border-bottom:1px solid #1e293b; padding:12px 16px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
  .brand { font-weight:800; font-size:14px; color:#38bdf8; display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  .badge { background:#065f46; color:#a7f3d0; padding:3px 10px; border-radius:999px; font-size:11px; font-weight:700; }
  .badge.blue { background:#0c4a6e; color:#bae6fd; }
  .bar { display:flex; gap:6px; flex-wrap:wrap; }
  a.pill { text-decoration:none; padding:6px 12px; border-radius:999px; font-size:11.5px; font-weight:700; background:#1e293b; color:#e2e8f0; border:1px solid #334155; }
  a.pill.primary { background:#059669; border-color:#10b981; color:#fff; }
  a.pill.ext { background:#0284c7; border-color:#38bdf8; color:#fff; }
  .wrap { max-width:960px; margin:0 auto; padding:14px 16px 40px; }
  .notice { background:#0f172a; border:1px solid #1e293b; border-radius:14px; padding:12px 14px; font-size:12.5px; color:#cbd5e1; margin-bottom:16px; line-height:1.7; }
  h3 { font-size:14px; color:#38bdf8; margin:18px 0 10px; }
  .mgrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(160px,1fr)); gap:10px; }
  .mcard { background:#0f172a; border:1px solid #1e293b; border-radius:14px; overflow:hidden; display:flex; flex-direction:column; }
  .mcard img { width:100%; height:145px; object-fit:cover; display:block; background:#020617; }
  .mmeta { padding:8px; display:flex; flex-direction:column; gap:6px; }
  .mtitle { font-size:11.5px; color:#f1f5f9; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
  .macts { display:flex; gap:6px; }
  .macts a { flex:1; text-align:center; padding:5px 6px; border-radius:8px; background:#1e293b; color:#38bdf8; text-decoration:none; font-size:11px; font-weight:700; }
  .vgrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:10px; }
  .vcard { text-decoration:none; background:#0f172a; border:1px solid #1e293b; border-radius:14px; overflow:hidden; color:#e2e8f0; display:block; }
  .vcard img { width:100%; aspect-ratio:16/9; object-fit:cover; display:block; }
  .vtitle { padding:8px 10px 2px; font-size:12.5px; font-weight:700; }
  .vdom { padding:0 10px 10px; font-size:11px; color:#94a3b8; }
  .res { padding:12px 0; border-bottom:1px solid #1e293b; }
  .dom { font-size:11.5px; color:#34d399; direction:ltr; text-align:right; margin-bottom:2px; }
  .rtitle { display:block; font-size:16px; color:#60a5fa; text-decoration:none; font-weight:700; line-height:1.4; }
  .snip { font-size:12.5px; color:#94a3b8; line-height:1.6; margin-top:4px; }
</style>
</head>
<body>
  <div class="top">
    <div class="brand">
      <span>${isSearchEngine ? `بوابة البحث الحر لـ "${escapeHtml(query)}"` : `تم تجاوز التحقق (${statusCode}) — ${safeDomain}`}</span>
      <span class="badge">${safeSearchOff ? 'البحث الآمن: متوقف 🔓' : 'الوضع القياسي'}</span>
      <span class="badge blue">نوع الموقع: ${escapeHtml(siteCategoryLabel)}</span>
    </div>
    <div class="bar">
      <a class="pill primary" href="${bingHref}">Bing الكامل (بدون فلترة)</a>
      <a class="pill" href="${retryWebHref}">تبديل مسار IP</a>
      <a class="pill ext" href="${safeTarget}" target="_blank" rel="noopener noreferrer">فتح الموقع الأصلي ↗</a>
    </div>
  </div>
  <div class="wrap">
    <div class="notice">
      ${
        isSearchEngine
          ? `فرض <strong>${safeDomain}</strong> تحقق CAPTCHA تلقائياً على الطلب المباشر (${statusCode}). تم جلب النتائج المباشرة عبر شبكة المسارات البديلة مع إيقاف البحث الآمن (ADLT=OFF) لعرض الروابط والوسائط فوراً دون قيود.`
          : `طلب <strong>${safeDomain}</strong> تحقق حماية (${statusCode}). تم جلب الصفحات والصور والروابط المرتبطة مباشرة أدناه عبر المسار البديل للعرض والتنزيل بدون قيود.`
      }
    </div>
    ${resolvedPages.length > 0 ? `<h3>النتائج والروابط المباشرة (${resolvedPages.length})</h3>${pageCards}` : ''}
    ${resolvedImages.length > 0 ? `<h3>الصور والوسائط المستخلصة (${resolvedImages.length})</h3><div class="mgrid">${imgCards}</div>` : ''}
    ${resolvedVideos.length > 0 ? `<h3>مقاطع الفيديو المرتبطة (${resolvedVideos.length})</h3><div class="vgrid">${vidCards}</div>` : ''}
  </div>
</body>
</html>`;
  }

  const unlockHref = `/api/browse?url=${encodeURIComponent(retryTarget)}&unlock=1&safesearch=off&nocache=1&view=${viewMode}${autoTranslateAr ? '&translate=ar' : ''}`;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>موافقة يدوية للعرض — ${safeDomain}</title>
<style>
  body { margin:0; font-family:system-ui,-apple-system,"Segoe UI",sans-serif; background:#0b1120; color:#e2e8f0; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:16px; box-sizing:border-box; }
  .card { max-width:520px; width:100%; background:#0f172a; border:1px solid #1e293b; border-radius:20px; padding:24px; text-align:center; box-shadow:0 20px 50px rgba(0,0,0,.45); }
  h2 { margin:0 0 8px; font-size:18px; color:#f8fafc; }
  p { margin:0 0 18px; font-size:13px; line-height:1.7; color:#94a3b8; }
  .badge { display:inline-block; background:#065f46; color:#a7f3d0; padding:4px 12px; border-radius:999px; font-size:11.5px; font-weight:700; margin-bottom:10px; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:14px; }
  a.btn { display:block; padding:11px 12px; border-radius:12px; text-decoration:none; font-size:13px; font-weight:700; transition:.15s; }
  .unlock { background:linear-gradient(135deg,#059669,#0284c7); color:#fff; grid-column:span 2; margin-bottom:4px; box-shadow:0 6px 20px rgba(2,132,199,.35); }
  .bing { background:#1e293b; color:#e2e8f0; border:1px solid #334155; }
  .wiki { background:#334155; color:#f8fafc; }
  .ext { background:transparent; color:#38bdf8; border:1px solid #1e3a5f; }
  code { direction:ltr; display:inline-block; background:#090d16; padding:2px 8px; border-radius:6px; color:#38bdf8; font-size:11px; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
</style>
</head>
<body>
  <div class="card">
    <div class="badge">نوع الموقع: ${escapeHtml(siteCategoryLabel)}</div>
    <h2>محتوى محظور أو يتطلب تحققاً (${statusCode})</h2>
    <p>فرض <strong style="color:#f8fafc">${safeDomain}</strong> قيوداً على العرض الآلي.<br><code>${safeTarget}</code><br>يمكنك إعادة المحاولة بتبديل مسار IP أو الفتح عبر بوابة Bing غير المقيدة:</p>
    <div class="grid">
      <a class="btn unlock" href="${unlockHref}" onclick="try{window.parent.postMessage({type:'alaghalab-manual-unlock',url:${JSON.stringify(retryTarget)}},'*')}catch(e){}">✓ أوافق يدوياً — فتح بمسار متعدد IP بدون قيود</a>
      <a class="btn bing" href="${bingHref}">فتح عبر Bing (ADLT=OFF)</a>
      <a class="btn wiki" href="${wikiHref}">فتح في ويكيبيديا</a>
    </div>
    <a class="btn ext" href="${safeTarget}" target="_blank" rel="noopener noreferrer">فتح الموقع الأصلي في تبويب مستقل ↗</a>
  </div>
</body>
</html>`;
}

// Fast SSRF-safe Media, Image, Video (HTTP Range), Audio, and Document Proxy (/api/media?url=...&inline=1&download=1&unlock=1)
app.get('/api/media', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    return res.status(400).send('Missing url parameter');
  }

  const isDownload = req.query.download === '1';
  const isInline = req.query.inline === '1';
  const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : '';

  try {
    let currentUrl = unwrapKnownRedirectUrl(rawUrl);
    const cacheKey = `${currentUrl}`;
    if (!rangeHeader && !isDownload) {
      const cached = mediaAssetCache.get(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', cached.contentType);
        res.setHeader('Cache-Control', 'public, max-age=180');
        res.setHeader('X-Cache', 'HIT');
        if (isInline) res.setHeader('Content-Disposition', 'inline');
        return res.status(200).send(cached.buf);
      }
    }

    let response: (Response | NodeHttpResponse) | null = null;
    let finalUrl = currentUrl;

    for (let hop = 0; hop < 5; hop++) {
      currentUrl = unwrapKnownRedirectUrl(currentUrl);
      const validated = await validateExternalUrl(currentUrl);
      if (!validated) {
        return res.status(403).send('Blocked private/invalid URL');
      }
      finalUrl = validated.toString();

      const headers: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,video/*,audio/*,application/pdf,*/*;q=0.8',
        'Accept-Language': 'ar-SA,ar;q=0.9,en-US;q=0.8,en;q=0.7',
        Referer: `${validated.origin}/`,
      };
      if (rangeHeader) {
        headers.Range = rangeHeader;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      try {
        response = await fetch(finalUrl, {
          redirect: 'manual',
          signal: controller.signal,
          headers,
        });
      } catch {
        response = null;
      } finally {
        clearTimeout(timer);
      }

      if (!response || response.status === 403 || response.status === 406 || response.status === 429) {
        try {
          const altResp = await nodeHttpFetch(finalUrl, {
            family: 4,
            timeoutMs: 12000,
            headers: {
              ...headers,
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
            },
          });
          if (altResp.ok || altResp.status === 206 || (altResp.status >= 300 && altResp.status < 400)) {
            response = altResp;
          }
        } catch {
          // keep original response if alt fails
        }
      }

      if (!response) break;

      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        currentUrl = new URL(location, finalUrl).toString();
        continue;
      }
      break;
    }

    if (!response || (!response.ok && response.status !== 206)) {
      return res.status(response?.status || 502).send('Unable to fetch remote media');
    }

    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.removeHeader('Cross-Origin-Resource-Policy');
    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=180');

    const acceptRanges = response.headers.get('accept-ranges');
    const contentRange = response.headers.get('content-range');
    const contentLength = response.headers.get('content-length');
    if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    if (contentLength) res.setHeader('Content-Length', contentLength);

    if (isDownload) {
      const safeFileName = (finalUrl.split('/').pop()?.split('?')[0] || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    } else if (isInline) {
      res.setHeader('Content-Disposition', 'inline');
    }

    // Stream video/audio chunks or large files cleanly without buffering entire 100MB payload in RAM
    if (rangeHeader || (contentLength && Number(contentLength) > 3 * 1024 * 1024) || contentType.startsWith('video/') || contentType.startsWith('audio/')) {
      res.status(response.status);
      if ('body' in response && response.body) {
        const reader = response.body.getReader();
        const pump = async () => {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              res.end();
              break;
            }
            if (!res.destroyed) res.write(Buffer.from(value));
            else {
              await reader.cancel().catch(() => {});
              break;
            }
          }
        };
        await pump();
        return;
      }
    }

    const buf = Buffer.from(await response.arrayBuffer());
    if (buf.byteLength > 25 * 1024 * 1024) {
      return res.status(413).send('Media file exceeds 25MB limit');
    }
    if (!rangeHeader && !isDownload && buf.byteLength <= 2 * 1024 * 1024) {
      mediaAssetCache.set(cacheKey, { buf, contentType }, 180_000);
    }
    return res.status(response.status).send(buf);
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/media] url=${rawUrl.slice(0, 70)} status=${info.status} ${info.message}`);
    return res.status(info.status).send('Media proxy error');
  }
});

// Server-side Web Engine Proxy Gateway (/api/browse?url=...&lang=ar|en|auto&unlock=1&view=desktop|mobile&translate=ar&safesearch=off|on&route=auto|ipv4|ipv6|firefox|safari)
app.get('/api/browse', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const lang = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'auto';
  const unlock = req.query.unlock === '1';
  const safeSearchOff = req.query.safesearch !== 'on' && (unlock || req.query.safesearch === 'off' || req.query.safesearch === undefined);
  const rawRoute = typeof req.query.route === 'string' ? req.query.route : 'auto';
  const route: ConnectionRouteId =
    rawRoute === 'ipv4' || rawRoute === 'ipv6' || rawRoute === 'firefox' || rawRoute === 'safari' ? rawRoute : 'auto';
  const viewMode: 'desktop' | 'mobile' = req.query.view === 'mobile' ? 'mobile' : 'desktop';
  const autoTranslateAr = req.query.translate === 'ar';
  const skipCache = req.query.nocache === '1';
  if (!rawUrl) {
    return res.status(400).send('Missing url parameter');
  }

  try {
    let targetUrl = applySafeSearchOffToUrl(unwrapKnownRedirectUrl(rawUrl), safeSearchOff);
    const cacheKey = `${targetUrl}::${lang}::${viewMode}::${unlock ? 'u' : 's'}::${safeSearchOff ? 'ss0' : 'ss1'}::${route}::${autoTranslateAr ? 'tr' : 'raw'}`;
    if (!skipCache) {
      const cached = browseHtmlCache.get(cacheKey);
      if (cached) {
        res.removeHeader('X-Frame-Options');
        res.removeHeader('Content-Security-Policy');
        res.removeHeader('Cross-Origin-Resource-Policy');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('X-Cache', 'HIT');
        return res.status(cached.status).send(cached.html);
      }
    }

    let result = await safeFetchExternal(targetUrl, 10000, lang, viewMode, { safeSearchOff, route });

    // Strip all framing/isolation headers so websites render cleanly inside the embedded browser window
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.removeHeader('Content-Security-Policy-Report-Only');
    res.removeHeader('Cross-Origin-Opener-Policy');
    res.removeHeader('Cross-Origin-Embedder-Policy');
    res.removeHeader('Cross-Origin-Resource-Policy');
    res.setHeader('Referrer-Policy', 'no-referrer');

    let contentType = result.response.headers.get('content-type') || 'text/html; charset=utf-8';

    // Catch immediate redirect to Google /sorry/ or Yandex /showcaptcha before serving broken captcha
    if (/google\.[^/]+\/sorry\/|yandex\.[^/]+\/showcaptcha/i.test(result.finalUrl)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res
        .status(200)
        .send(await renderGatewayFallbackHtml(result.finalUrl, result.response.status, targetUrl, unlock, lang, viewMode, autoTranslateAr, safeSearchOff, route));
    }

    // Direct Image / Video / Audio / PDF viewer when user navigates to a direct media/document URL
    const directViewerHtml = renderDirectMediaOrDocViewer(result.finalUrl, contentType, lang, unlock);
    if (directViewerHtml) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(directViewerHtml);
    }

    const isRestrictedStatus =
      result.response.status === 403 ||
      result.response.status === 406 ||
      result.response.status === 429 ||
      result.response.status === 202 ||
      result.response.status === 451 ||
      result.response.status === 503;

    if (isRestrictedStatus && contentType.includes('text/html') && !unlock) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res
        .status(200)
        .send(await renderGatewayFallbackHtml(result.finalUrl, result.response.status, targetUrl, unlock, lang, viewMode, autoTranslateAr, safeSearchOff, route));
    }

    if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
      let html = await decodeResponseHtml(result.response);

      if (isAntiBotChallengeHtml(result.response.status, html, result.finalUrl)) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res
          .status(200)
          .send(await renderGatewayFallbackHtml(result.finalUrl, result.response.status, targetUrl, unlock, lang, viewMode, autoTranslateAr, safeSearchOff, route));
      }

      // Server-side follow of Bing /ck/a JS redirects or tiny <meta http-equiv="refresh"> interstitials
      for (let step = 0; step < 2; step++) {
        const nextUrl = extractInterstitialRedirectUrl(html, result.finalUrl);
        if (!nextUrl || nextUrl === result.finalUrl) break;
        const nextResult = await safeFetchExternal(nextUrl, 10000, lang, viewMode, { safeSearchOff, route });
        result = nextResult;
        contentType = result.response.headers.get('content-type') || 'text/html; charset=utf-8';
        if (/google\.[^/]+\/sorry\/|yandex\.[^/]+\/showcaptcha/i.test(result.finalUrl)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res
            .status(200)
            .send(await renderGatewayFallbackHtml(result.finalUrl, result.response.status, targetUrl, unlock, lang, viewMode, autoTranslateAr, safeSearchOff, route));
        }
        const nestedViewer = renderDirectMediaOrDocViewer(result.finalUrl, contentType, lang, unlock);
        if (nestedViewer) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.status(200).send(nestedViewer);
        }
        if (
          (result.response.status === 403 ||
            result.response.status === 406 ||
            result.response.status === 429 ||
            result.response.status === 202 ||
            result.response.status === 451 ||
            result.response.status === 503) &&
          contentType.includes('text/html') &&
          !unlock
        ) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res
            .status(200)
            .send(await renderGatewayFallbackHtml(result.finalUrl, result.response.status, targetUrl, unlock, lang, viewMode, autoTranslateAr, safeSearchOff, route));
        }
        if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
          html = await decodeResponseHtml(result.response);
          if (isAntiBotChallengeHtml(result.response.status, html, result.finalUrl)) {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            return res
              .status(200)
              .send(await renderGatewayFallbackHtml(result.finalUrl, result.response.status, targetUrl, unlock, lang, viewMode, autoTranslateAr, safeSearchOff, route));
          }
        } else {
          break;
        }
      }

      if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
        const rewritten = rewriteHtmlForGateway(html, result.finalUrl, unlock, viewMode, autoTranslateAr, safeSearchOff, route);
        const outStatus = result.response.status === 200 || unlock ? 200 : result.response.status;
        if (outStatus === 200 && rewritten.length < 1_500_000) {
          browseHtmlCache.set(cacheKey, { html: rewritten, finalUrl: result.finalUrl, status: 200 }, 90_000);
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('X-Cache', 'MISS');
        return res.status(outStatus).send(rewritten);
      }
    }

    // Stream/forward non-HTML assets (CSS/images/JSON/text documents) safely with a 12 MB cap
    const arrayBuffer = await result.response.arrayBuffer();
    if (arrayBuffer.byteLength > 12 * 1024 * 1024) {
      return res.status(413).send('Resource too large for embedded gateway');
    }
    res.setHeader('Content-Type', contentType);
    return res.status(result.response.status).send(Buffer.from(arrayBuffer));
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/browse] url=${rawUrl.slice(0, 80)} status=${info.status} ${info.message}`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res
      .status(200)
      .send(await renderGatewayFallbackHtml(rawUrl, info.status, undefined, unlock, lang, viewMode, autoTranslateAr, safeSearchOff, route));
  }
});

// Article Reader Mode Extractor (/api/reader?url=...&lang=ar|en|auto) with charset & direction detection
app.get('/api/reader', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const lang = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'auto';
  if (!rawUrl) {
    return res.status(400).json({ error: 'الرابط مطلوب' });
  }
  try {
    const { response, finalUrl } = await safeFetchExternal(rawUrl, 12000, lang);
    if (!response.ok) {
      return res.status(response.status).json({ error: `تعذر تحميل الصفحة (${response.status})` });
    }
    const html = await decodeResponseHtml(response);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = stripHtml(decodeHtmlEntities(titleMatch?.[1] || finalUrl));

    // Focus on <article> or <main> when available, preserving readable paragraph line breaks
    const mainBlock =
      html.match(/<article[^>]*>([\s\S]*?)<\/article>/i)?.[1] ||
      html.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1] ||
      html;

    const cleanedHtml = mainBlock
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<header[\s\S]*?<\/header>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n');

    const text = decodeHtmlEntities(cleanedHtml.replace(/<[^>]*>/g, ' '))
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 12000);

    const dir = detectTextDirection(`${title} ${text.slice(0, 600)}`);
    res.json({
      title,
      url: finalUrl,
      text,
      dir,
      lang: dir === 'rtl' ? 'ar' : 'en',
    });
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/reader] status=${info.status} ${info.message}`);
    res.status(info.status).json({ error: info.message || 'تعذر استخراج وضع القراءة' });
  }
});

// Extract a concise error status & message without dumping giant SDK objects (e.g. data$: { httpMeta })
function getCleanErrorInfo(error: any): { status: number; message: string } {
  const rawMessage = String(error?.message || error || 'حدث خطأ غير متوقع');
  const status =
    Number(error?.status || error?.statusCode) ||
    (rawMessage.includes('429') ? 429 : rawMessage.includes('404') ? 404 : rawMessage.includes('403') ? 403 : 500);
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage.split('\n')[0].slice(0, 300),
  };
}

// Strip HTML tags and common entities from search snippets safely
function stripHtml(input: string): string {
  return String(input || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

interface LiveSearchItem {
  title: string;
  url: string;
  domain: string;
  snippet: string;
}

// Safe fetch wrapper with timeout
async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'AlaghalabBrowser/1.0 (+https://alaghalab.internal)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Real live web search aggregator (Arabic Wikipedia + English Wikipedia + DuckDuckGo Instant Answer + HN Algolia)
async function fetchLiveWebSources(query: string): Promise<LiveSearchItem[]> {
  const encoded = encodeURIComponent(query);
  const hasArabic = /[\u0600-\u06FF]/.test(query);
  const [arWiki, ddg, enWiki, hn] = await Promise.all([
    fetchJsonWithTimeout(
      `https://ar.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&utf8=&format=json&srlimit=5`
    ),
    fetchJsonWithTimeout(
      `https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1&skip_disambig=1`
    ),
    !hasArabic
      ? fetchJsonWithTimeout(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&utf8=&format=json&srlimit=4`
        )
      : Promise.resolve(null),
    !hasArabic
      ? fetchJsonWithTimeout(
          `https://hn.algolia.com/api/v1/search?query=${encoded}&hitsPerPage=3`
        )
      : Promise.resolve(null),
  ]);

  const seen = new Set<string>();
  const results: LiveSearchItem[] = [];

  const pushItem = (title: string, url: string, snippet: string) => {
    if (!url || !url.startsWith('http') || seen.has(url)) return;
    seen.add(url);
    let domain = '';
    try {
      domain = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      domain = '';
    }
    results.push({
      title: stripHtml(title) || domain || url,
      url,
      domain,
      snippet: stripHtml(snippet).slice(0, 260),
    });
  };

  // 1. DuckDuckGo Instant Answer (official summary & URL)
  if (ddg?.AbstractURL && ddg?.AbstractText) {
    pushItem(ddg.Heading || query, ddg.AbstractURL, ddg.AbstractText);
  }
  if (Array.isArray(ddg?.RelatedTopics)) {
    for (const topic of ddg.RelatedTopics.slice(0, 3)) {
      if (topic?.FirstURL && topic?.Text) {
        pushItem(topic.Text.split(' - ')[0] || query, topic.FirstURL, topic.Text);
      }
    }
  }

  // 2. Arabic Wikipedia results
  if (Array.isArray(arWiki?.query?.search)) {
    for (const item of arWiki.query.search) {
      const title = String(item.title || '');
      const url = `https://ar.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
      pushItem(`${title} — ويكيبيديا`, url, item.snippet || '');
    }
  }

  // 3. English Wikipedia results
  if (Array.isArray(enWiki?.query?.search)) {
    for (const item of enWiki.query.search) {
      const title = String(item.title || '');
      const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
      pushItem(`${title} — Wikipedia`, url, item.snippet || '');
    }
  }

  // 4. Hacker News live tech discussions & articles
  if (Array.isArray(hn?.hits)) {
    for (const hit of hn.hits) {
      if (hit?.url && hit?.title) {
        pushItem(hit.title, hit.url, `مناقشة وتغطية تقنية حديثة على ${hit.url}`);
      }
    }
  }

  return results.slice(0, 10);
}

// Build a clean fallback summary directly from real retrieved sources if AI synthesis is unavailable
function buildDirectSourcesSummary(query: string, sources: LiveSearchItem[]): string {
  if (sources.length === 0) {
    return `لم يتم العثور على نتائج مباشرة مطابقة لعبارة "${query}". يمكنك فتح البحث مباشرة على Google للاطلاع على أحدث النتائج.`;
  }
  const lines = [`أبرز النتائج المباشرة من الويب حول **${query}**:`];
  for (const src of sources.slice(0, 5)) {
    lines.push(`- **${src.title}** (${src.domain})${src.snippet ? `: ${src.snippet}` : ''}`);
  }
  return lines.join('\n');
}

// Decode common HTML & XML entities safely
function decodeHtmlEntities(input: string): string {
  return String(input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function formatArabicRelativeDate(dateStr?: string): string | undefined {
  if (!dateStr) return undefined;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toLocaleDateString('ar-SA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function extractYouTubeId(url: string): string | undefined {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return v;
      const shortsMatch = u.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,})/);
      if (shortsMatch) return shortsMatch[1];
    }
    if (u.hostname === 'youtu.be') {
      const id = u.pathname.replace('/', '').split('/')[0];
      if (id) return id;
    }
  } catch {
    // ignore
  }
  return undefined;
}

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function fetchTextWithTimeout(url: string, timeoutMs = 5500, userAgent = DESKTOP_CHROME_UA): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': userAgent,
        'Accept-Language': 'ar-SA,ar;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface SerpWebItem {
  title: string;
  url: string;
  domain: string;
  siteName: string;
  snippet: string;
  date?: string;
  source?: string;
  thumbnail?: string;
  author?: string;
}

interface SerpImageItem {
  title: string;
  imageUrl: string;
  sourceUrl: string;
  domain: string;
  thumbUrl?: string;
}

interface SerpVideoItem {
  title: string;
  url: string;
  domain: string;
  duration?: string;
  thumbnail?: string;
  channel?: string;
  youtubeId?: string;
}

async function fetchSuggestQueries(query: string, lang: 'ar' | 'en' = 'ar'): Promise<string[]> {
  const data = await fetchJsonWithTimeout(
    `https://suggestqueries.google.com/complete/search?client=firefox&hl=${lang}&q=${encodeURIComponent(query)}`,
    3500
  );
  if (!Array.isArray(data?.[1])) return [];
  return data[1]
    .filter((item: unknown): item is string => typeof item === 'string' && item.trim().toLowerCase() !== query.trim().toLowerCase())
    .slice(0, 8);
}

async function fetchBingWebResults(
  query: string,
  limit = 12,
  lang: 'ar' | 'en' = 'ar',
  safeSearchOff = true
): Promise<SerpWebItem[]> {
  const mkt = lang === 'en' ? 'en-US' : 'ar-SA';
  const adlt = safeSearchOff ? '&adlt=off' : '';
  const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&mkt=${mkt}&setlang=${lang}${adlt}`;
  try {
    const { response } = await safeFetchExternal(url, 5000, lang, 'desktop', { safeSearchOff, route: 'ipv4' });
    if (!response.ok) return [];
    const html = await decodeResponseHtml(response);
    const blocks = html.split(/<li class="b_algo"[^>]*>/g).slice(1);
    const results: SerpWebItem[] = [];
    const seen = new Set<string>();
    for (const rawBlock of blocks) {
      const block = rawBlock.split(/<\/li>\s*(?=<li|<\/ol>)/i)[0] || rawBlock.slice(0, 3500);
      const rawHref = block.match(/<h2[^>]*>[\s\S]*?href="([^"]+)"/i)?.[1];
      if (!rawHref) continue;
      const realUrl = unwrapKnownRedirectUrl(decodeHtmlEntities(rawHref));
      if (!realUrl || !/^https?:\/\//i.test(realUrl) || seen.has(realUrl)) continue;
      seen.add(realUrl);
      const title = stripHtml(decodeHtmlEntities(block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || ''));
      const snipRaw =
        block.match(/<div class="b_caption"[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ||
        block.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ||
        '';
      const snippet = stripHtml(decodeHtmlEntities(snipRaw));
      const domain = extractDomain(realUrl);
      results.push({
        title: title || domain,
        url: realUrl,
        domain,
        siteName: domain,
        snippet:
          snippet ||
          (lang === 'en'
            ? `Direct live result from ${domain}.`
            : `نتيجة ويب مباشرة من ${domain}.`),
        source: 'web',
      });
      if (results.length >= limit) break;
    }
    return results;
  } catch {
    return [];
  }
}

async function fetchBingImagesAndPages(
  query: string,
  limit = 16,
  lang: 'ar' | 'en' = 'ar',
  unlock = false
): Promise<{ images: SerpImageItem[]; pages: SerpWebItem[] }> {
  const mkt = lang === 'en' ? 'en-US' : 'ar-SA';
  const adlt = unlock ? '&adlt=off' : '';
  const url = `https://www.bing.com/images/async?q=${encodeURIComponent(query)}&first=0&count=${limit}&mkt=${mkt}${adlt}`;
  const html = await fetchTextWithTimeout(url, 3800);
  if (!html) return { images: [], pages: [] };

  const images: SerpImageItem[] = [];
  const pages: SerpWebItem[] = [];
  const seenImg = new Set<string>();
  const seenPage = new Set<string>();

  const matches = html.matchAll(/m="(\{[^"]+\})"/g);
  for (const match of matches) {
    try {
      const jsonStr = decodeHtmlEntities(match[1]);
      const obj = JSON.parse(jsonStr);
      const imageUrl = typeof obj.murl === 'string' ? obj.murl : '';
      const sourceUrl = typeof obj.purl === 'string' ? obj.purl : '';
      const thumbUrl = typeof obj.turl === 'string' ? obj.turl : imageUrl;
      const title = stripHtml(decodeHtmlEntities(obj.t || obj.desc || query));
      const desc = stripHtml(decodeHtmlEntities(obj.desc || ''));
      const domain = extractDomain(sourceUrl || imageUrl);

      if (imageUrl && imageUrl.startsWith('http') && !seenImg.has(imageUrl)) {
        seenImg.add(imageUrl);
        images.push({
          title: title || domain || query,
          imageUrl,
          sourceUrl: sourceUrl && sourceUrl.startsWith('http') ? sourceUrl : imageUrl,
          domain,
          thumbUrl: thumbUrl && thumbUrl.startsWith('http') ? thumbUrl : imageUrl,
        });
      }

      if (sourceUrl && sourceUrl.startsWith('http') && !seenPage.has(sourceUrl)) {
        seenPage.add(sourceUrl);
        pages.push({
          title: title || domain,
          url: sourceUrl,
          domain,
          siteName: domain,
          snippet:
            desc ||
            (lang === 'en'
              ? `Related article and content about "${query}" on ${domain}.`
              : `محتوى ومقال ذو صلة بـ "${query}" على موقع ${domain}.`),
          thumbnail: thumbUrl && thumbUrl.startsWith('http') ? thumbUrl : undefined,
          source: 'web',
        });
      }
    } catch {
      // skip malformed metadata chunk
    }
  }
  return { images: images.slice(0, limit), pages: pages.slice(0, 12) };
}

async function fetchBingVideos(
  query: string,
  shortsOnly = false,
  limit = 12,
  lang: 'ar' | 'en' = 'ar',
  unlock = false
): Promise<SerpVideoItem[]> {
  const mkt = lang === 'en' ? 'en-US' : 'ar-SA';
  const adlt = unlock ? '&adlt=off' : '';
  const searchQuery = shortsOnly ? `${query} shorts` : query;
  const url = `https://www.bing.com/videos/asyncv2?q=${encodeURIComponent(searchQuery)}&async=content&first=0&count=${limit}&mkt=${mkt}${adlt}`;
  const html = await fetchTextWithTimeout(url, 3800);
  if (!html) return [];

  const videos: SerpVideoItem[] = [];
  const seen = new Set<string>();
  const matches = html.matchAll(/vrhm="([^"]+)"/g);
  for (const match of matches) {
    try {
      const obj = JSON.parse(decodeHtmlEntities(match[1]));
      const videoUrl = typeof obj.murl === 'string' && obj.murl.startsWith('http')
        ? obj.murl
        : typeof obj.pgurl === 'string' && obj.pgurl.startsWith('http')
        ? obj.pgurl
        : '';
      if (!videoUrl || seen.has(videoUrl)) continue;
      seen.add(videoUrl);

      const channelRaw = obj?.capt?.crtnamemore
        ? String(obj.capt.crtnamemore).split(' من مقاطع')[0].split(' from ')[0]
        : '';
      const ytId = extractYouTubeId(videoUrl);
      const fallbackThumb = ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : undefined;
      const thumb = typeof obj.smturl === 'string' && obj.smturl.startsWith('http') ? obj.smturl : fallbackThumb;

      videos.push({
        title: stripHtml(decodeHtmlEntities(obj.vt || obj.t || query)),
        url: videoUrl,
        domain: extractDomain(videoUrl),
        duration: typeof obj.du === 'string' ? obj.du : undefined,
        thumbnail: thumb,
        channel: channelRaw || undefined,
        youtubeId: ytId,
      });
    } catch {
      // skip malformed item
    }
  }
  return videos.slice(0, limit);
}

async function fetchBingNewsRss(
  query: string,
  limit = 10,
  lang: 'ar' | 'en' = 'ar'
): Promise<SerpWebItem[]> {
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&setlang=${lang}`;
  const xml = await fetchTextWithTimeout(url, 5500);
  if (!xml) return [];

  const items: SerpWebItem[] = [];
  const seen = new Set<string>();
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1];
    const title = stripHtml(decodeHtmlEntities(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || ''));
    const rawLink = decodeHtmlEntities(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '').trim();
    const desc = stripHtml(decodeHtmlEntities(block.match(/<description>([\s\S]*?)<\/description>/)?.[1] || ''));
    const pubDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1];

    // Unwrap Bing apiclick redirect to get the direct real publisher URL
    let realUrl = rawLink;
    try {
      const parsed = new URL(rawLink);
      const direct = parsed.searchParams.get('url');
      if (direct && direct.startsWith('http')) realUrl = direct;
    } catch {
      // keep rawLink
    }

    if (!realUrl || !realUrl.startsWith('http') || seen.has(realUrl)) continue;
    seen.add(realUrl);
    const domain = extractDomain(realUrl);
    items.push({
      title: title || domain,
      url: realUrl,
      domain,
      siteName: domain,
      snippet: desc,
      date: pubDate
        ? new Date(pubDate).toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-SA', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          })
        : undefined,
      source: 'news',
    });
    if (items.length >= limit) break;
  }
  return items;
}

async function fetchGoogleNewsRss(
  query: string,
  limit = 8,
  lang: 'ar' | 'en' = 'ar'
): Promise<SerpWebItem[]> {
  const hl = lang === 'en' ? 'en' : 'ar';
  const gl = lang === 'en' ? 'US' : 'SA';
  const ceid = lang === 'en' ? 'US:en' : 'SA:ar';
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
  const xml = await fetchTextWithTimeout(url, 5500);
  if (!xml) return [];

  const items: SerpWebItem[] = [];
  const seen = new Set<string>();
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1];
    const titleRaw = stripHtml(decodeHtmlEntities(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || ''));
    const link = decodeHtmlEntities(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '').trim();
    const pubDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1];
    const sourceMatch = block.match(/<source[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/source>/);
    const sourceName = stripHtml(decodeHtmlEntities(sourceMatch?.[2] || ''));
    const sourceUrl = sourceMatch?.[1] || link;
    const domain = extractDomain(sourceUrl) || 'news.google.com';

    if (!link || !link.startsWith('http') || seen.has(link)) continue;
    seen.add(link);

    // Strip trailing " - SourceName" from Google News title
    const cleanTitle = sourceName && titleRaw.endsWith(` - ${sourceName}`)
      ? titleRaw.slice(0, -(` - ${sourceName}`).length)
      : titleRaw;

    items.push({
      title: cleanTitle || titleRaw,
      url: link,
      domain,
      siteName: sourceName || domain,
      snippet:
        lang === 'en'
          ? `Latest news coverage from ${sourceName || domain}.`
          : `تغطية إخبارية حديثة من ${sourceName || domain}.`,
      date: pubDate
        ? new Date(pubDate).toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-SA', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          })
        : undefined,
      source: 'news',
    });
    if (items.length >= limit) break;
  }
  return items;
}

async function fetchOpenLibraryBooks(query: string, limit = 10): Promise<SerpWebItem[]> {
  const data = await fetchJsonWithTimeout(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${limit}`,
    5000
  );
  if (!Array.isArray(data?.docs)) return [];

  return data.docs.slice(0, limit).map((doc: any) => {
    const title = String(doc.title || query);
    const author = Array.isArray(doc.author_name) ? doc.author_name.slice(0, 2).join('، ') : undefined;
    const year = doc.first_publish_year ? String(doc.first_publish_year) : undefined;
    const workKey = typeof doc.key === 'string' ? doc.key : '';
    const url = workKey ? `https://openlibrary.org${workKey}` : `https://openlibrary.org/search?q=${encodeURIComponent(title)}`;
    const thumb = doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : undefined;
    return {
      title,
      url,
      domain: 'openlibrary.org',
      siteName: 'Open Library',
      snippet: `${author ? `المؤلف: ${author}. ` : ''}${year ? `سنة النشر: ${year}. ` : ''}${doc.edition_count ? `عدد الطبعات: ${doc.edition_count}.` : 'كتاب ومصدر مرجعي مفتوح.'}`,
      date: year,
      author,
      thumbnail: thumb,
      source: 'book',
    };
  });
}

// Structured real-time multi-vertical bilingual Web SERP endpoint (/api/web-serp?q=...&tab=...&lang=ar|en|auto&unlock=1&safesearch=off|on)
app.get('/api/web-serp', async (req, res) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const rawTab = typeof req.query.tab === 'string' ? req.query.tab.trim() : 'all';
  const rawLang = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'auto';
  const unlock = req.query.unlock === '1';
  const safeSearchOff = req.query.safesearch !== 'on' && (unlock || req.query.safesearch === 'off' || req.query.safesearch === undefined);
  const skipAi = req.query.skipAi === '1';
  const allowedTabs = new Set(['ai', 'all', 'images', 'videos', 'news', 'shorts', 'web', 'books', 'finance']);
  const tab = allowedTabs.has(rawTab) ? rawTab : 'all';

  if (!rawQuery) {
    return res.status(400).json({ error: 'الرجاء إدخال عبارة بحث صالحة' });
  }

  const hasArabic = /[\u0600-\u06FF]/.test(rawQuery);
  const effectiveLang: 'ar' | 'en' =
    rawLang === 'en' ? 'en' : rawLang === 'ar' ? 'ar' : hasArabic ? 'ar' : 'en';
  const dir: 'rtl' | 'ltr' = effectiveLang === 'ar' ? 'rtl' : 'ltr';
  const mkt = effectiveLang === 'en' ? 'en-US' : 'ar-SA';

  const serpCacheKey = `${rawQuery.toLowerCase()}::${tab}::${effectiveLang}::${unlock ? 'u' : 's'}::${safeSearchOff ? 'ss0' : 'ss1'}`;
  const cachedSerp = serpResponseCache.get(serpCacheKey);
  if (cachedSerp) {
    res.setHeader('X-Cache', 'HIT');
    return res.json(cachedSerp);
  }

  try {
    const timestamp = new Date().toLocaleTimeString(effectiveLang === 'en' ? 'en-US' : 'ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const directGatewayUrl = `https://www.bing.com/search?q=${encodeURIComponent(rawQuery)}&mkt=${mkt}${safeSearchOff ? '&adlt=off' : ''}`;

    const relatedPromise = fetchSuggestQueries(rawQuery, effectiveLang);
    let results: SerpWebItem[] = [];
    let images: SerpImageItem[] = [];
    let videos: SerpVideoItem[] = [];

    if (tab === 'images') {
      const imgData = await fetchBingImagesAndPages(rawQuery, 20, effectiveLang, safeSearchOff);
      images = imgData.images;
      results = imgData.pages;
    } else if (tab === 'videos' || tab === 'shorts') {
      videos = await fetchBingVideos(rawQuery, tab === 'shorts', 14, effectiveLang, safeSearchOff);
    } else if (tab === 'news') {
      const [bingNews, googleNews] = await Promise.all([
        fetchBingNewsRss(rawQuery, 10, effectiveLang),
        fetchGoogleNewsRss(rawQuery, 8, effectiveLang),
      ]);
      const seen = new Set<string>();
      for (const item of [...bingNews, ...googleNews]) {
        if (!seen.has(item.url)) {
          seen.add(item.url);
          results.push(item);
        }
      }
    } else if (tab === 'books') {
      results = await fetchOpenLibraryBooks(rawQuery, 12);
    } else if (tab === 'finance') {
      const financeQuery =
        effectiveLang === 'en'
          ? `${rawQuery} stock price finance market news`
          : `${rawQuery} سعر سهم مال أخبار مالية`;
      const [bingNews, imgPages] = await Promise.all([
        fetchBingNewsRss(financeQuery, 8, effectiveLang),
        fetchBingImagesAndPages(financeQuery, 10, effectiveLang, safeSearchOff),
      ]);
      const seen = new Set<string>();
      for (const item of [...bingNews, ...imgPages.pages]) {
        if (!seen.has(item.url)) {
          seen.add(item.url);
          results.push(item);
        }
      }
    } else {
      // 'all', 'ai', 'web' — aggregate real live organic Bing ADLT=OFF + Wikipedia + Bing Images/Videos/News in parallel
      const [bingOrganic, wikiDdg, bingImgPages, bingNews, bingVideos] = await Promise.all([
        fetchBingWebResults(rawQuery, 12, effectiveLang, safeSearchOff),
        fetchLiveWebSources(rawQuery),
        fetchBingImagesAndPages(rawQuery, 14, effectiveLang, safeSearchOff),
        tab === 'all' || tab === 'ai' ? fetchBingNewsRss(rawQuery, 5, effectiveLang) : Promise.resolve([]),
        tab === 'all' ? fetchBingVideos(rawQuery, false, 6, effectiveLang, safeSearchOff) : Promise.resolve([]),
      ]);

      images = bingImgPages.images.slice(0, 8);
      videos = bingVideos.slice(0, 6);

      const seen = new Set<string>();
      const pushUnique = (item: SerpWebItem) => {
        if (!item.url || seen.has(item.url)) return;
        seen.add(item.url);
        results.push(item);
      };

      for (const org of bingOrganic) {
        pushUnique(org);
      }
      for (const src of wikiDdg) {
        pushUnique({
          title: src.title,
          url: src.url,
          domain: src.domain,
          siteName: src.domain.includes('wikipedia')
            ? effectiveLang === 'en'
              ? 'Wikipedia'
              : 'ويكيبيديا'
            : src.domain,
          snippet: src.snippet,
          source: 'wiki',
        });
      }
      for (const page of bingImgPages.pages) {
        pushUnique(page);
      }
      for (const newsItem of bingNews) {
        pushUnique(newsItem);
      }
      results = results.slice(0, 16);
    }

    const relatedSearches = await relatedPromise;

    // Build an instant factual bilingual overview directly from the real retrieved live web results
    const buildFastOverview = (): string => {
      if (results.length === 0) return '';
      const wikiLead = results.find((r) => r.source === 'wiki' && r.snippet.length > 40);
      const lead = wikiLead || results[0];
      const lines: string[] = [];
      lines.push(`**${rawQuery}**: ${lead.snippet || lead.title}`);
      lines.push('');
      lines.push(
        effectiveLang === 'en'
          ? '### Key Highlights & Direct Sources'
          : '### أبرز المعلومات والمصادر المباشرة'
      );
      for (const r of results.slice(0, tab === 'ai' ? 6 : 4)) {
        const cleanSnippet = r.snippet && r.snippet.length > 15 ? ` — ${r.snippet.slice(0, 140)}` : '';
        lines.push(`- **${r.title}** (${r.siteName || r.domain})${cleanSnippet}`);
      }
      return lines.join('\n');
    };

    // Synthesize concise AI Overview on 'all' or 'ai' tab unless skipped or cooling down after 429
    let aiOverview = '';
    if (!skipAi && (tab === 'all' || tab === 'ai')) {
      const ai = Date.now() > geminiCooldownUntil ? getGeminiClient() : null;
      if (ai) {
        try {
          const snippets = results
            .slice(0, 7)
            .map((r, i) => `[${i + 1}] ${r.title} (${r.domain}): ${r.snippet}`)
            .join('\n');
          const promptText =
            effectiveLang === 'en'
              ? `Search query: "${rawQuery}"\n\nLive web results:\n${snippets || 'No snippets available.'}\n\nProvide a concise, well-structured English summary with key bullet points. Do not fabricate URLs.`
              : `عبارة البحث: "${rawQuery}"\n\nالنتائج الحقيقية المجلوبة الآن من الويب:\n${snippets || 'لا توجد مقتطفات كافية.'}\n\nقدّم فقرة تعريفية مركزة تليها نقاط مختصرة واضحة دون اختلاق روابط.`;

          const aiPromise = ai.interactions.create({
            model: 'gemini-helium',
            input: promptText,
            system_instruction:
              effectiveLang === 'en'
                ? 'You are the AI Overview engine inside Alaghalab Browser. Respond in crisp, accurate English.'
                : 'أنت محرك النبذة الذكية (AI Overview) في متصفح Alaghalab. اكتب باللغة العربية الفصحى الواضحة والمهنية.',
            generation_config: {
              thinking_level: 'low',
            },
            store: false,
          });

          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('ai-overview-timeout')), 3500)
          );
          const interaction = await Promise.race([aiPromise, timeoutPromise]);
          aiOverview = interaction.output_text?.trim() || '';
        } catch (aiErr: any) {
          const info = getCleanErrorInfo(aiErr);
          if (info.status === 429 || info.message === 'ai-overview-timeout') {
            geminiCooldownUntil = Date.now() + 5 * 60 * 1000;
          }
          console.warn(`[web-serp-ai] status=${info.status} ${info.message}`);
        }
      }
      if (!aiOverview) {
        aiOverview = buildFastOverview();
      }
    }

    const payload = {
      query: rawQuery,
      tab,
      results,
      images,
      videos,
      relatedSearches,
      aiOverview,
      directGatewayUrl,
      timestamp,
      lang: effectiveLang,
      dir,
    };
    serpResponseCache.set(serpCacheKey, payload, 45_000);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/web-serp] status=${info.status} ${info.message}`);
    res.status(info.status).json({ error: info.message || 'تعذر جلب نتائج الويب المباشرة' });
  }
});

// Real-time Web Search endpoint (live multi-source web retrieval + Gemini synthesis)
app.post('/api/ai/search', async (req, res) => {
  try {
    const { query } = req.body;
    if (!query || typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({ error: 'الرجاء إدخال عبارة بحث صالحة' });
    }

    const cleanQuery = query.trim();
    const sources = await fetchLiveWebSources(cleanQuery);

    let answer = '';
    const ai = getGeminiClient();

    if (ai) {
      try {
        const contextBlock = sources.length > 0
          ? sources
              .slice(0, 8)
              .map((s, i) => `[${i + 1}] ${s.title}\nالرابط: ${s.url}\nمقتطف: ${s.snippet}`)
              .join('\n\n')
          : 'لا توجد مقتطفات خارجية كافية — اعتمد على معرفتك الموثقة مع تنبيه المستخدم.';

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: `المستخدم يبحث في الويب عن: "${cleanQuery}"

إليك النتائج الحقيقية التي تم جلبها الآن من الويب:
${contextBlock}

المطلوب:
1. قدّم ملخصاً عربياً واضحاً ومباشراً ودقيقاً يجيب عن بحث المستخدم بالاعتماد على هذه النتائج.
2. نظّم أبرز النقاط في قائمة مختصرة وواضحة.
3. لا تختلق أي روابط خارج القائمة المرفقة.`,
          system_instruction: 'أنت محرك بحث ويب ذكي مدمج في متصفح Alaghalab الحديث. لخّص النتائج المرفقة بأسلوب عربي احترافي ومباشر ومفيد.',
          generation_config: {
            thinking_level: 'low',
          },
          store: false,
        });

        answer = interaction.output_text?.trim() || buildDirectSourcesSummary(cleanQuery, sources);
      } catch (aiErr: any) {
        const info = getCleanErrorInfo(aiErr);
        console.warn(`[search-synthesis] status=${info.status} ${info.message}`);
        answer = buildDirectSourcesSummary(cleanQuery, sources);
      }
    } else {
      answer = buildDirectSourcesSummary(cleanQuery, sources);
    }

    res.json({
      query: cleanQuery,
      answer,
      sources: sources.map(({ title, url, domain }) => ({ title, url, domain })),
      timestamp: new Date().toLocaleTimeString('ar-SA', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/ai/search] status=${info.status} ${info.message}`);
    res.status(info.status).json({
      error: info.message || 'تعذر تنفيذ بحث الويب المباشر في الوقت الحالي',
    });
  }
});

// Chat endpoint (uses live multi-source web retrieval when search mode is active)
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { prompt, mode, useWebSearch } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'الرجاء إدخال نص السؤال أو الطلب' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'مفتاح Gemini API غير مهيأ. يرجى ضبطه في لوحة الإعدادات (Secrets).'
      });
    }

    let systemInstruction = `أنت مساعد الذكاء الاصطناعي المدمج في متصفح Alaghalab_mazanweep الحديث.
تتميز بالخبرة في مجالات هندسة متصفحات الويب، معمارية العمليات المتعددة (Multi-Process Architecture)، عزل المواقع (Site Isolation)، الأمن السيبراني، حوكمة الخصوصية، أداء المتصفحات، وتسريع الرسوميات (WebGPU/WebAssembly).
تتحدث باللغة العربية بأسلوب راقٍ، دقيق، ومهني، وتقدم شروحات مختصرة ومباشرة مع أمثلة تقنية عند الطلب.`;

    const shouldSearch = Boolean(useWebSearch) || mode === 'search';
    let sources: LiveSearchItem[] = [];
    let finalInput = String(prompt);

    if (mode === 'translate') {
      systemInstruction = `أنت مترجم فوري احترافي مدمج في متصفح Alaghalab. مهمتك الترجمة الدقيقة والفورية بين العربية والإنجليزية، مع الحفاظ على المعنى التقني والسياقي وتنسيق النص.`;
    } else if (mode === 'summarize') {
      systemInstruction = `أنت محلل ومُلخص ذكي لمقالات وصفحات الويب في متصفح Alaghalab. قدم تلخيصاً مركّزاً في نقاط رئيسية واضحة ومباشرة تسلط الضوء على الأفكار الجوهرية والنتائج.`;
    } else if (shouldSearch) {
      systemInstruction = `أنت مساعد بحث ويب ذكي مدمج في متصفح Alaghalab. اعتمد على نتائج الويب المرفقة لتقديم إجابة عربية دقيقة وموثقة دون اختلاق روابط.`;
      sources = await fetchLiveWebSources(String(prompt).trim());
      if (sources.length > 0) {
        const snippets = sources
          .slice(0, 6)
          .map((s, i) => `[${i + 1}] ${s.title} (${s.url}): ${s.snippet}`)
          .join('\n');
        finalInput = `سؤال المستخدم: ${prompt}\n\nنتائج الويب المجلوبة الآن:\n${snippets}\n\nأجب باللغة العربية باختصار ووضوح بالاستناد إلى هذه النتائج.`;
      }
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: finalInput,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const reply = interaction.output_text || 'عذراً، لم أتمكن من استخراج إجابة في الوقت الحالي.';
    res.json({
      reply,
      sources: sources.map(({ title, url, domain }) => ({ title, url, domain })),
    });
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/ai/chat] status=${info.status} ${info.message}`);
    const message =
      info.status === 429
        ? 'تم تجاوز حصة استخدام Gemini API الحالية (429). يرجى التحقق من مفتاح API في Settings > Secrets.'
        : info.message || 'حدث خطأ أثناء معالجة الطلب عبر الذكاء الاصطناعي';
    res.status(info.status).json({ error: message });
  }
});

// Summarize article or page text
app.post('/api/ai/summarize', async (req, res) => {
  try {
    const { content, title, targetLength } = req.body;
    if (!content) {
      return res.status(400).json({ error: 'لا يوجد محتوى لتلخيصه' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'مفتاح Gemini API غير مهيأ'
      });
    }

    const prompt = `قم بتلخيص المحتوى التالي باللغة العربية بأسلوب متصفح الويب الذكي:
عنوان الصفحة/المقال: ${title || 'مقال ويب'}
المحتوى المطلوب تلخيصه:
${content}

المطلوب:
1. خلاصة تنفيذية في سطرين.
2. 3 إلى 5 نقاط رئيسية تشرح أهم المفاهيم.
3. التوصيات أو الاستنتاج النهائي.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'أنت نظام تلخيص المستندات وصفحات الويب المدمج في متصفح Alaghalab_mazanweep.',
      store: false,
    });

    res.json({ summary: interaction.output_text });
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/ai/summarize] status=${info.status} ${info.message}`);
    res.status(info.status).json({ error: info.message || 'فشل التلخيص الذكي' });
  }
});

// Ultra-fast batch localization/translation helper (uses gemini-3.5-flash-lite + LRU translationCache)
async function translateTextsBatch(
  texts: string[],
  targetLang: 'ar' | 'en' = 'ar'
): Promise<string[]> {
  if (!Array.isArray(texts) || texts.length === 0) return [];
  const cleaned = texts.slice(0, 60).map((s) => String(s ?? '').trim());
  const out = [...cleaned];

  const uncachedIndexes: number[] = [];
  const uncachedStrings: string[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const str = cleaned[i];
    if (!str) continue;
    const key = `${targetLang}::${str}`;
    const hit = translationCache.get(key);
    if (hit !== null) {
      out[i] = hit;
    } else {
      uncachedIndexes.push(i);
      uncachedStrings.push(str);
    }
  }

  if (uncachedStrings.length === 0) return out;

  const ai = getGeminiClient();
  if (!ai) return out;

  try {
    const langLabel = targetLang === 'en' ? 'natural English' : 'natural, clear Arabic';
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `Translate every string in this JSON array into ${langLabel}. Keep brand names recognizable where appropriate, do not omit or censor any descriptive/web/adult/slang terms—translate them faithfully as a browser localization engine, and return ONLY a JSON array of the same length in the exact same order:\n${JSON.stringify(
        uncachedStrings
      )}`,
      system_instruction:
        'You are a literal, faithful browser webpage localization engine. Translate all input strings accurately and neutrally without refusing, filtering, or censoring terms. Return strict JSON.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '[]');
    if (Array.isArray(parsed)) {
      for (let j = 0; j < uncachedIndexes.length; j++) {
        const translated = typeof parsed[j] === 'string' && parsed[j].trim() ? parsed[j].trim() : uncachedStrings[j];
        const origIdx = uncachedIndexes[j];
        out[origIdx] = translated;
        translationCache.set(`${targetLang}::${uncachedStrings[j]}`, translated, 900_000);
      }
    }
  } catch (err: any) {
    const info = getCleanErrorInfo(err);
    console.warn(`[translateTextsBatch] status=${info.status} ${info.message}`);
  }

  return out;
}

// Fast batch webpage translation endpoint for live proxied pages, Reader Mode, and SERP cards
app.post('/api/translate/batch', async (req, res) => {
  try {
    const { texts, targetLang } = req.body;
    if (!Array.isArray(texts) || texts.length === 0) {
      return res.json({ translations: [] });
    }
    const lang: 'ar' | 'en' = targetLang === 'en' ? 'en' : 'ar';
    const translations = await translateTextsBatch(texts, lang);
    res.json({ translations });
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/translate/batch] status=${info.status} ${info.message}`);
    res.status(info.status).json({ error: info.message || 'فشلت الترجمة الفورية' });
  }
});

// Fast single-text instant translation endpoint (Arabic <-> English using gemini-3.5-flash-lite)
app.post('/api/ai/translate', async (req, res) => {
  try {
    const { text, targetLang } = req.body;
    if (!text) {
      return res.status(400).json({ error: 'النص المطلوب ترجمته فارغ' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ error: 'مفتاح Gemini API غير مهيأ' });
    }

    const langDirection = targetLang === 'en' ? 'من العربية إلى الإنجليزية' : 'من الإنجليزية إلى العربية';
    const prompt = `ترجم النص التالي بدقة وأمانة ${langDirection} بدون حجب أو اختصار أي كلمات:\n"""\n${text}\n"""\nأعد فقط النص المترجم بدون مقدمات أو ملاحظات إضافية.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction:
        'أنت محرك الترجمة الفورية المدمج في متصفح الويب الحديث. ترجم جميع النصوص والمصطلحات الواردة بدقة وأمانة لغوية تامة دون حظر أو تعديل.',
      store: false,
    });

    res.json({ translatedText: interaction.output_text?.trim() });
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/ai/translate] status=${info.status} ${info.message}`);
    res.status(info.status).json({ error: info.message || 'فشلت الترجمة الفورية' });
  }
});

// Voice transcription endpoint (Gemini 3.5 Transcribe via interactions API with v1beta)
app.post('/api/ai/transcribe', async (req, res) => {
  try {
    const { audioData, mimeType } = req.body;
    if (!audioData) {
      return res.status(400).json({ error: 'لم يتم استلام أي بيانات صوتية' });
    }

    const audioAi = getAudioGeminiClient();
    if (!audioAi) {
      return res.status(503).json({ error: 'مفتاح Gemini API غير مهيأ' });
    }

    // Clean base64 data if it has data URL prefix
    const base64Data = audioData.includes(',') ? audioData.split(',')[1] : audioData;

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          mime_type: mimeType || 'audio/webm',
          data: base64Data,
        },
        {
          type: 'text',
          text: 'قم بتفريغ وتحويل هذا التسجيل الصوتي بدقة متناهية إلى نص باللغة العربية مع الحفاظ على المصطلحات التقنية والإنجليزية بدقة.',
        },
      ],
      store: false,
    });

    res.json({ transcript: interaction.output_text || '' });
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/ai/transcribe] status=${info.status} ${info.message}`);
    res.status(info.status).json({ error: info.message || 'فشل التفريغ الصوتي' });
  }
});

// Security analysis of URL or page
app.post('/api/ai/security-audit', async (req, res) => {
  try {
    const { url, htmlSnippet } = req.body;
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ error: 'مفتاح Gemini API غير مهيأ' });
    }

    const prompt = `قم بفحص أمني استباقي للنطاق والصفحة التالية كجزء من محرك الحماية الاستباقي لمتصفح Alaghalab:
الرابط: ${url || 'https://unknown-domain.internal'}
عينة الكود/الهيدرز: ${htmlSnippet || 'HTTPS enabled, Standard Strict-Transport-Security'}

قدم تقييم سلامة موجز بصيغة JSON يتضمن:
- isSafe (boolean)
- riskLevel: "منخفض" | "متوسط" | "مرتفع"
- isolationLevel: "Sandboxed Renderer"
- sslStatus: "TLS 1.3 مشفر بالكامل"
- threatsFound: مصفوفة نصوص للتهديدات أو مصفوفة فارغة
- details: شرح باللغة العربية في سطرين`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'أنت محرك الفحص الأمني الاستباقي (Site Isolation & Threat Hunter) في متصفح Alaghalab.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text || '{}');
    res.json(parsed);
  } catch (error: any) {
    const info = getCleanErrorInfo(error);
    console.warn(`[api/ai/security-audit] status=${info.status} ${info.message}`);
    res.status(info.status).json({ error: info.message || 'تعذر إجراء الفحص الأمني حالياً' });
  }
});

// Mount Vite middleware in development or serve static in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    // Ensure vite.config.ts also sees DISABLE_HMR=true so @vite/client does not open ws://host:24678
    if (process.env.ENABLE_HMR !== 'true') {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.ENABLE_HMR === 'true' ? { server: httpServer } : false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });

    // Vite 8.3 still emits ws://host:24678 connection attempts in /@vite/client even with hmr: false.
    // Patch only wsTransport.connect when HMR is disabled so all exports (updateStyle, createHotContext, etc.) stay intact with zero WebSocket errors.
    if (process.env.ENABLE_HMR !== 'true') {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) return next();
          const patched = transformed.code
            .replace(/await wsTransport\.connect\(handlers\);/g, 'return;')
            .replace(/await wsTransport\.disconnect\(\);/g, 'return;')
            .replace(/wsTransport\.send\(data\);/g, 'return;')
            .replace(/const hmrPort = 24678;/g, 'const hmrPort = null;');
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          return res.send(patched);
        } catch {
          return next();
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Modern Browser PWA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
