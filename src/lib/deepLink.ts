import native from '../../native.config.json' with { type: 'json' }

const PAGES = /^\/(a|u|p)\/[^/]+\/?$|^\/(notifications|record|new|people|settings|login|signup|reset|terms|privacy|support)?\/?$/

/** basil://auth/callback, where Google sign in returns to the app. */
export function isAuthCallback(url: string): boolean {
  return url.startsWith(`${native.urlScheme}://auth/callback`)
}

/**
 * The in-app path for a link that opened the app: https://<site>/a/123 or basil://a/123.
 * Null for other sites and for pages that don't exist, so a link can't send the app anywhere else.
 */
export function deepLinkPath(url: string): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  let path: string
  if (u.protocol === `${native.urlScheme}:`) path = `/${u.host}${u.pathname}`.replace(/\/{2,}/g, '/')
  else if (u.origin === native.siteUrl) path = u.pathname
  else return null
  return PAGES.test(path) ? path + u.search + u.hash : null
}
