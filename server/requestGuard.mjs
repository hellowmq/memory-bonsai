export const LOOPBACK_ADDRS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
export const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const ALLOWED_SEC_FETCH_SITES = new Set(['', 'same-origin', 'none']);

export function isDemoReferer(refererHeader) {
  if (!refererHeader || typeof refererHeader !== 'string') return false;
  try {
    const refUrl = new URL(refererHeader);
    return refUrl.searchParams.get('mode') === 'demo';
  } catch {
    return false;
  }
}

export function parseLoopbackHost(hostHeader) {
  if (!hostHeader || typeof hostHeader !== 'string') return null;
  if (/[\s/@\\?#]/.test(hostHeader)) return null;
  try {
    const url = new URL(`http://${hostHeader}`);
    if (url.pathname !== '/' || url.username || url.password) return null;
    const hostname = url.hostname.toLowerCase();
    if (!LOOPBACK_HOSTS.has(hostname)) return null;
    return {
      hostname,
      port: url.port || '80',
    };
  } catch {
    return null;
  }
}

export function isAllowedLoopbackOrigin(originHeader, hostHeader) {
  const parsedHost = parseLoopbackHost(hostHeader);
  if (!parsedHost) return false;
  if (!originHeader) return true;
  if (typeof originHeader !== 'string') return false;
  try {
    const originUrl = new URL(originHeader);
    if (originUrl.protocol !== 'http:') return false;
    if (!LOOPBACK_HOSTS.has(originUrl.hostname.toLowerCase())) return false;
    if ((originUrl.port || '80') !== parsedHost.port) return false;
    return true;
  } catch {
    return false;
  }
}

export function isAllowedLocalMemoryRequest({
  remoteAddr = '',
  host,
  origin,
  secFetchSite = '',
} = {}) {
  if (!LOOPBACK_ADDRS.has(remoteAddr || '')) return false;
  if (!ALLOWED_SEC_FETCH_SITES.has(secFetchSite || '')) return false;
  return isAllowedLoopbackOrigin(origin, host);
}

export function isBlockedPrivateJsonUrl(rawUrl) {
  if (!rawUrl) return false;
  const rawPath = String(rawUrl).split(/[?#]/, 1)[0] || '';
  const candidates = [rawPath];
  try {
    candidates.push(decodeURIComponent(rawPath));
  } catch {
    return true;
  }
  return candidates.some((p) => {
    const normalized = p.replaceAll('\\', '/');
    return (
      /(?:^|\/)[^/]*\.local\.json$/i.test(normalized) ||
      /bonsai\.local\.json/i.test(normalized)
    );
  });
}
