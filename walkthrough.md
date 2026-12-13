# Security Summary

The news portal and mobile admin system (**দৈনিক ফটিকছড়ি প্রবাহ**) have been hardened across database access control, API endpoints, authentication flows, client link handling, and deployment HTTP headers.

## Security Architecture & Protections

| Layer | Protection Implemented | Purpose |
| :--- | :--- | :--- |
| **Database & Storage** | Dedicated `public.admin_users` allowlist table, `public.is_admin_user()` security-definer guard, and atomic `public.claim_initial_admin()` lock RPC across `articles`, `ads`, `settings`, `site_daily_stats`, and `storage.objects` (`media` bucket) | Prevents any non-admin account from reading private drafts/analytics or writing articles, ads, settings, or uploaded media even if signups are temporarily enabled |
| **Authentication & MFA** | TOTP Two-Factor Authentication (2FA) QR enrollment and mandatory `aal2` assurance-level enforcement in `AdminLoginScreen.tsx` and `MobileAdminApp.tsx` | Ensures refreshing the page or reusing an `aal1` session never bypasses the Authenticator 6-digit verification code |
| **Brute-Force & Session Defense** | 5-attempt exponential login cooldown (`AdminLoginScreen.tsx`), Express sliding-window login rate limiter (`server.ts`), 30-minute idle auto-logout (`MobileAdminApp.tsx`), password update, and global sign-out (`SettingsTab.tsx`) | Stops password-guessing attacks and protects unattended devices or stolen sessions |
| **API Auth & SSRF Protection** | Admin `Bearer` verification, 25 req/min IP rate limiting, DNS lookup + private IPv4/IPv6 blocking, and manual redirect validation (`safeFetchWithRedirectCheck`) in `/api/import-news.ts` | Blocks unauthenticated API usage, request flooding, and internal metadata/network probing via HTTP redirects or DNS rebinding |
| **Package & Export Hardening** | `requireAdmin` authentication on `/api/download/admin-panel.zip` and `/api/download/website.zip` (`server.ts`) plus forwarding request headers into exported Next.js API routes (`server/zipExport.ts`) | Prevents unauthenticated download of admin/site deployment bundles and preserves auth headers in standalone deployments |
| **URL, Media & Header Safety** | Rejects `//` protocol-relative redirects and SVG/HTML `data:` URIs in `publicPortalData.ts`, `SettingsTab.tsx`, and `AdsTab.tsx`; enforces `X-Frame-Options: DENY`, `X-Robots-Tag: noindex`, `HSTS`, and `nosniff` on `/admin` in `vercel.json` | Prevents clickjacking, script injection via links/images, and search-engine indexing of admin routes |

## Dependency Audit
- Executed `bun audit` across `374` installed packages: **0 known vulnerabilities found**.

## PoC Verification

All core runtime security controls were verified after the final code changes using TypeScript compilation (`tsc --noEmit`), production bundle build, and targeted runtime exploit tests (`npx tsx`):

| Security Check | Verification Method & Result | Outcome |
| :--- | :--- | :--- |
| **Unauthenticated Import Endpoint** | Invoked `POST /api/import-news` with no `Authorization` header (`headers: {}`) -> returned HTTP `401` | Passed |
| **Forged Session Token Rejection** | Invoked `POST /api/import-news` with tampered `Bearer fake.token` -> rejected at signature verification with HTTP `401` | Passed |
| **HTTP Redirect SSRF Prevention** | Tested `POST /api/import-news` with a valid HMAC token targeting a URL returning `302 Location: http://169.254.169.254/latest/meta-data/` -> `safeFetchWithRedirectCheck` threw before issuing any follow-up `fetch()` to `169.254.169.254` | Passed |
| **API Rate Limiting** | Sent repeated `POST /api/import-news` bursts from a single client IP -> tripped `checkRateLimit` and returned HTTP `429` (`Retry-After: 60`) | Passed |
| **Open-Redirect & Unsafe Data URI Filtering** | Verified `getSafeLink("//evil.example/phish") === ""`, `getSafeLink("javascript:alert(1)") === ""`, `resolveMediaUrl("data:image/svg+xml;base64,...") === null`, `resolveMediaUrl("data:text/html;base64,...") === null`, and `isSafeHttpUrlInput("javascript:alert(1)", true) === false` | Passed |
| **Type Safety & Production Build** | Co-executed `tsc --noEmit` (`lint_applet`) and Vite production build (`compile_applet`) after final changes | Passed |
