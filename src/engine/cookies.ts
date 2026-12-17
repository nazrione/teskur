import type { CookieItem } from '../types/index.js';

export interface StoredCookie {
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  expiresAt?: number;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
}

function hostMatchesDomain(hostname: string, domain: string): boolean {
  const host = hostname.toLowerCase();
  const target = domain.toLowerCase();
  if (host === target) return true;
  return host.endsWith(`.${target}`);
}

function defaultCookiePath(pathname: string): string {
  if (!pathname || !pathname.startsWith('/')) return '/';
  if (pathname === '/') return '/';
  const lastSlash = pathname.lastIndexOf('/');
  return lastSlash <= 0 ? '/' : pathname.slice(0, lastSlash);
}

function pathMatches(requestPath: string, cookiePath: string): boolean {
  const reqPath = requestPath || '/';
  if (reqPath === cookiePath) return true;
  if (reqPath.startsWith(cookiePath)) {
    return cookiePath.endsWith('/') || reqPath[cookiePath.length] === '/';
  }
  return false;
}

export function pruneExpiredCookies(jar: StoredCookie[], now = Date.now()): void {
  for (let i = jar.length - 1; i >= 0; i--) {
    const exp = jar[i].expiresAt;
    if (exp !== undefined && exp <= now) {
      jar.splice(i, 1);
    }
  }
}

export function storeCookiesFromResponse(
  jar: StoredCookie[],
  requestUrl: string,
  cookies: CookieItem[],
  now = Date.now(),
): void {
  if (!cookies || cookies.length === 0) return;

  let urlObj: URL;
  try {
    urlObj = new URL(requestUrl);
  } catch {
    return;
  }

  for (const cookie of cookies) {
    if (!cookie.name) continue;

    let domain = urlObj.hostname.toLowerCase();
    let hostOnly = true;
    if (cookie.domain?.trim()) {
      const normalized = cookie.domain.trim().replace(/^\./, '').toLowerCase();
      if (!hostMatchesDomain(urlObj.hostname, normalized)) {
        continue;
      }
      domain = normalized;
      hostOnly = false;
    }

    const cookiePath = cookie.path?.trim() || defaultCookiePath(urlObj.pathname);
    let expiresAt: number | undefined;
    if (cookie.expires) {
      const parsed = Date.parse(cookie.expires);
      if (Number.isFinite(parsed)) {
        expiresAt = parsed;
      }
    }

    const existingIdx = jar.findIndex(
      (c) => c.name === cookie.name && c.domain === domain && c.path === cookiePath,
    );
    if (existingIdx !== -1) {
      jar.splice(existingIdx, 1);
    }

    if (expiresAt !== undefined && expiresAt <= now) {
      continue;
    }

    jar.push({
      name: cookie.name,
      value: cookie.value,
      domain,
      hostOnly,
      path: cookiePath,
      expiresAt,
      httpOnly: cookie.httpOnly,
      secure: cookie.secure,
      sameSite: cookie.sameSite,
    });
  }
}

export function getMatchingCookies(
  jar: StoredCookie[],
  requestUrl: string,
  now = Date.now(),
): StoredCookie[] {
  pruneExpiredCookies(jar, now);
  if (jar.length === 0) return [];

  let urlObj: URL;
  try {
    urlObj = new URL(requestUrl);
  } catch {
    return [];
  }

  const reqHost = urlObj.hostname.toLowerCase();
  const reqPath = urlObj.pathname || '/';
  const isHttps = urlObj.protocol === 'https:';

  return jar
    .filter((cookie) => {
      const domainOk = cookie.hostOnly
        ? reqHost === cookie.domain
        : hostMatchesDomain(reqHost, cookie.domain);
      if (!domainOk) return false;
      if (!pathMatches(reqPath, cookie.path)) return false;
      if (cookie.secure && !isHttps) return false;
      return true;
    })
    .sort((a, b) => b.path.length - a.path.length);
}

export function mergeCookieHeader(
  jar: StoredCookie[],
  requestUrl: string,
  existingCookieHeader?: string,
  now = Date.now(),
): string | undefined {
  const matched = getMatchingCookies(jar, requestUrl, now);
  if (matched.length === 0) return existingCookieHeader;

  const explicitNames = new Set<string>();
  const parts: string[] = [];
  if (existingCookieHeader?.trim()) {
    for (const seg of existingCookieHeader.split(';')) {
      const trimmed = seg.trim();
      if (!trimmed) continue;
      const eq = trimmed.indexOf('=');
      if (eq !== -1) explicitNames.add(trimmed.slice(0, eq).trim());
      parts.push(trimmed);
    }
  }

  for (const cookie of matched) {
    if (!explicitNames.has(cookie.name)) {
      parts.push(`${cookie.name}=${cookie.value}`);
      explicitNames.add(cookie.name);
    }
  }

  return parts.length > 0 ? parts.join('; ') : undefined;
}
