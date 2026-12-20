import native from '../../native.config.json'

/** The public website. Inside the iOS app `location.origin` is capacitor://localhost, so never build shared links from it. */
export const SITE_URL = native.siteUrl
export const URL_SCHEME = native.urlScheme

/** Public contact address shown on the Support and Privacy pages. Set this before submitting to the App Store. */
export const SUPPORT_EMAIL: string | null = null
