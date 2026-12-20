# Basil for iPhone

The iPhone app is the same React app, bundled inside a native shell with [Capacitor](https://capacitorjs.com). `ios/` is the Xcode project.

```bash
npm run ios        # build the web app and copy it into the Xcode project
npm run ios:open   # the same, then open Xcode
```

Run `npm run ios` after every web change; the app ships its own copy of the site.

| What | Where |
|---|---|
| App id, link scheme, website, Apple Team ID | `native.config.json` |
| Native features used from React (haptics, share sheet, links, Apple sign in) | `src/lib/native.ts` |
| Which links may open the app, and where they go | `src/lib/deepLink.ts` |
| Push: phone side / server side | `src/lib/push.ts` / `supabase/functions/push/` |
| Native code (swipe back, Sign in with Apple) | `ios/App/App/Basil*.swift` |
| App icon and launch screen | `npm run icons` |

## Before it runs on this Mac

Xcode needs its one-time setup. Open Xcode once and accept what it asks, or run `sudo xcodebuild -runFirstLaunch`. Then install an iOS Simulator under Xcode → Settings → Components.

## Before TestFlight

1. **Join the Apple Developer Program** ($99 a year).
2. **Team ID:** put it in `appleTeamId` in `native.config.json` and deploy. That publishes `/.well-known/apple-app-site-association`, so shared links open the app. Pick the same team in Xcode under Signing & Capabilities.
3. **Push key:** in Apple's developer portal create an APNs key, then add four secrets in Supabase under Edge Functions → Secrets: `APNS_KEY_P8` (the file's contents), `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID` (`com.basilcreate.app`). Until then pushes are skipped and nothing else changes.
4. **Redirect links:** in Supabase under Authentication → URL Configuration, set the Site URL to the live website and allow `https://basil.basil-create.workers.dev/reset`, `https://basil.basil-create.workers.dev/login` and `basil://auth/callback`.
5. **Email:** Supabase's built-in sender only delivers to members of the Supabase organization. Add custom SMTP (Authentication → Emails) or password resets won't reach anyone else.

The app id `com.basilcreate.app` and the website address are hard to change after release, so change them first if you want your own domain. The address also appears in `ios/App/App/App.entitlements`.

## Before the App Store

- Set `SUPPORT_EMAIL` in `src/lib/site.ts`. Apple requires a way to contact you, and it shows on `/support`, `/privacy` and `/terms`.
- Read `/terms` and `/privacy`. They were drafted from what the code does and haven't had legal review. They say reports are reviewed, aiming for 24 hours.
- **Check reports.** They land in the `reports` table in Supabase. Nothing emails you yet.
- Google sign in: the app hides it until Apple sign in is also switched on in Supabase (Apple requires both). For Apple, add `com.basilcreate.app` as a client ID. Apple also expects an account deletion to revoke its sign-in token, which isn't built yet.
- Reviewers need a login: use one of the permanent test accounts (see README → Testing).
