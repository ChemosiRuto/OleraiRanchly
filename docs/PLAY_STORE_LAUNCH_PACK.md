# OleraiRanchly — Google Play Store (Zero-Fee Consumption-Only) & Vercel Launch Pack

This document is the complete operational handbook for publishing **OleraiRanchly** on **Vercel** (production web + API backend) and **Google Play** as a **Consumption-Only Android Trusted Web Activity (TWA)** with **0% Google Play billing fees**, while operating a **separate web billing page** for memberships.

---

## 1. Architecture & Packaging Summary

- **Web & API Hosting:** Next.js 16 App Router (SSR + Route Handlers) deployed on **Vercel** over HTTPS with custom domain (e.g. `https://olerairanchly.com`).
- **Database, Auth & Storage:** **Supabase** (PostgreSQL + Row Level Security + Supabase Auth + private `animal-photos` Storage bucket).
- **Android Distribution:** **Capacitor 8 Android App** (`mobile-android/`, `targetSdkVersion = 36` / Android 16, `minSdkVersion = 24`, R8/ProGuard enabled, `allowBackup="false"`, zero `com.android.vending.BILLING` permission), built and signed in `.github/workflows/build-android-apk.yml`.
- **Automatic Login-Only Consumption Android App Mode:**
  - `mobile-android/capacitor.config.json` launches at `https://olerai-ranchly.vercel.app` with `appStartPath: "/portal?source=android-app"` and appends `OleraiRanchlyAndroidApp/1.0` to the WebView `User-Agent`.
  - `proxy.ts` enforces Android App Mode on native signals (cannot be bypassed by `?source=web`), redirects `/` directly to `/portal?source=android-app`, blocks `/api/auth/signup` and `/api/billing/paybill-claim` with HTTP 403, and renders strictly neutral login-only copy with zero pricing or web-purchase steering.
- **PWA Assets Installed in Repo:**
  - Web App Manifest: `app/manifest.ts` → `/manifest.webmanifest`
  - Service Worker & Self-Contained Offline Fallback: `public/sw.js`, `public/offline.html`, `components/pwa/ServiceWorkerRegister.tsx`
  - Launcher & Maskable Icons: `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-maskable-512.png`, `public/icons/apple-touch-icon.png`
  - Digital Asset Links Template: `public/.well-known/assetlinks.json`

---

## 2. Zero-Fee Google Play Payments Policy Compliance Matrix

| Flow / Feature | Category | Permitted Rule on Google Play | Status in Codebase |
|---|---|---|---|
| **Workspace Memberships (KSh 100 base + KSh 50 per extra dashboard; KSh 150 for 2 · KSh 200/month for all 3)** | **Web-Managed Membership (Login-Only Consumption Companion App — Netflix Model)** | **0% Google Play fees** when accounts & subscriptions are managed exclusively on the **OleraiRanchly website (`/billing`) outside the Android app**, and the Android app is strictly **login-only** with **zero in-app digital checkout** and **zero clickable links/buttons to the web payment page** (static text-only guidance is permitted). | Enforced — `start_url: '/portal?source=android-app'` activates Login-Only Consumption mode; zero Play Billing SDK; zero in-app signup or payment links; per-role Active/Locked status on `/portal`. |
| **7-Day Free Trial** | Free Introductory Access | No card collected at signup; no auto-billing after day 7 (`get_dashboard_access` enforces `interval '7 days'` + unified `'all'` role unlock). | Active in migration `202612030017`. |
| **Agro-Vet Online Storefront** (feeds, minerals, equipment, OTC supplies) | **Physical Goods** | Exempt from Google Play Billing — settles directly between buyer and shop (M-Pesa, Cash on Delivery, Bank Transfer). | Enforced — orders record direct settlement outside app. |
| **Farmer-to-Farmer Marketplace** (livestock, feed, tools) | **Physical Goods & Off-App Services** | Exempt from Google Play Billing — direct buyer–seller settlement. | Enforced — call/negotiate directly. |
| **Veterinary Clinic / On-Farm Visits** | **In-Person Real-World Service** | Exempt from Google Play Billing — paid directly to the veterinarian. | Enforced. |
| **Finance & Cover Directory** (KCB, KWFT, Juhudi Kilimo, EP Capital, Old Mutual, Britam) | **Informational Links & Budget Calculators** | OleraiRanchly does **not** issue, broker, or underwrite loans or insurance — only links externally to official licensed providers. | Enforced with prominent disclosures. |

### Strict Anti-Revocation Rules (Keep Forever When Adding Your Separate Web Payment Page!)
1. **NEVER put a clickable link, button, or WebView inside the Android app pointing to your separate web payment/checkout page.** (Google Play treats clickable outbound links to digital checkout pages as billing circumvention and can suspend/revoke the app.)
2. **NEVER embed M-Pesa STK Push, Paystack, Pesapal, Flutterwave, or Stripe digital-subscription checkout inside the Android app UI.** Keep all subscription payment forms strictly on your separate web payment page (e.g. `https://pay.olerairanchly.com` or an unlinked browser-only billing URL).
3. **Keep text inside the Android app purely informative and non-clickable** (already implemented in `app/portal/page.tsx` when `isAndroidApp` is true).
4. **Never add `com.android.vending.BILLING` to the Android `.aab`** unless you intentionally decide to adopt Google Play Billing later.

---

## 3. Google Play Console Declarations Checklist

### A. App Pricing & In-App Purchases
- **App Price:** Free
- **In-app purchases:** Select **No** (no Play Billing library in `.aab`; consumption-only companion app).

### B. Privacy Policy & Account Deletion URLs (*Play Console → App content*)
- **Privacy Policy URL:** `https://<your-domain>/privacy`
- **Terms of Service URL:** `https://<your-domain>/terms`
- **Account Deletion URL (Web Portal):** `https://<your-domain>/account-deletion`
- **In-App Deletion Paths (for reviewers):**
  - Farmer Dashboard → `Settings` → `Privacy & data` → `Delete account`
  - Veterinarian Dashboard → `Settings` → `Account security & workspace data` → `Delete account`
  - Agro-Vet Dashboard → `Settings` → `Privacy, Legal & Account Deletion` → `Delete Account & Data`

### C. Data Safety Form Inventory
Declare all data collected via Supabase (encrypted in transit via HTTPS/TLS; deletion supported):

| Data Category | Data Type | Collected | Shared with 3rd Parties | Purpose |
|---|---|---|---|---|
| **Personal info** | Name | Yes | No (except user-published marketplace/vet profiles) | App functionality, Account management |
| **Personal info** | Email address | Yes | No | App functionality, Account management, Auth |
| **Personal info** | Phone number | Optional | Only when user publishes a listing, vet profile, or order | App functionality |
| **Location** | Approximate location (County/Town + IP / optional user-initiated coarse ~1 km weather lookup) | Yes (user-entered + optional weather tap) | Rounded ~1 km coordinates sent only to Open-Meteo / BigDataCloud / Nominatim for weather; County shown on public listings/vet directory if published | App functionality |
| **Photos and videos** | Photos | Optional | Stored privately in Supabase Storage (or shown on public listings you post) | App functionality |
| **App activity** | User-generated content (forum posts, replies, listings, farm/clinical records) | Yes | Visible to signed-in users where posted publicly | App functionality |
| **Financial info** | Payment / card info | **No** (not collected in Android app) | No | N/A |

- **Encrypted in transit:** Yes (HTTPS/TLS enforced on Vercel & Supabase).
- **Users can request data deletion:** Yes (in-app and at `/account-deletion`).

### D. Financial Features Declaration
- In *Play Console → App content → Financial features*:
  - Select **"My app doesn't provide any financial features"** (OleraiRanchly is **not** a bank, CBK Digital Credit Provider, money lender, wallet, or insurer — Finance & Cover provides farm record readiness tools, educational budget calculators, and external links to official third-party institutions).

### E. User-Generated Content (UGC) Moderation Compliance
- Mandatory Terms of Service acceptance checkbox on signup (`components/auth/StartFreeTrigger.tsx`).
- In-app **Report content** & **Block user/seller** controls implemented across all UGC surfaces:
  - Community Forum discussions, replies, events, learning guides, and farmer groups (`components/dashboard/FarmerCommunitySection.tsx`)
  - Community Marketplace listings & Agro-Vet published storefront products (`components/dashboard/FarmerDashboard.tsx` & `components/dashboard/MarketplaceImageLightbox.tsx`)
- Reports and blocks persist to `public.content_reports` and `public.user_blocks` (with immediate client-side hiding).
- Review reported items in Supabase (`public.content_reports`) within 24 hours and remove violating posts/accounts.

### F. App Access Instructions for Google Play Reviewers
Create **one dedicated test account** in Supabase (e.g., `playreview@olerairanchly.com`) with an active `'all'` entitlement row in `public.dashboard_entitlements` (valid for 1+ year so it never expires during review) and provide its email + password in **Play Console → App content → App access** so reviewers can immediately inspect `/portal`, `/dashboard/farmer`, `/dashboard/veterinarian`, `/dashboard/agro-chemist`, and `/account-deletion`.

```sql
-- Run once in Supabase SQL Editor after creating your Play Reviewer account:
insert into public.dashboard_entitlements (owner_id, role, status, platform, access_until)
select id, 'all', 'active', 'manual', now() + interval '365 days'
from auth.users
where email = 'playreview@olerairanchly.com'
on conflict (owner_id, role) do update
  set status = 'active', access_until = now() + interval '365 days';
```

---

## 4. Production Deployment Steps (Vercel + Supabase)

1. **Apply Database Migrations in Supabase (in order through `0021`):**
   - Ensure all migrations in `supabase/migrations/` are applied, including:
     - `supabase/migrations/202612030017_play_store_security_and_compliance.sql`
     - `supabase/migrations/202612080018_subscription_payment_claims.sql`
     - `supabase/migrations/202612120019_farmer_expenses_and_triple_milk.sql`
     - `supabase/migrations/202612150020_account_deletion_and_restoration.sql`
     - `supabase/migrations/202612180021_comprehensive_security_and_rls_hardening.sql` (least-privilege grants, hardened `place_agro_chemist_order`, verified-vet & booking integrity triggers, trial-reset protection)
   - Verify RLS is active on all tables and `authenticated` cannot call `approve_paybill_subscription_claim` or `TRUNCATE`.
2. **Configure Supabase Auth URLs:**
   - *Authentication → URL Configuration*:
     - **Site URL:** `https://<your-production-domain>`
     - **Redirect URLs:** `https://<your-production-domain>/auth/callback`, `https://<your-production-domain>/account/update-password`
3. **Deploy to Vercel:**
   - Push `main` to GitHub, import into Vercel, and set environment variables from `.env.example`:
     - `NEXT_PUBLIC_SITE_URL`
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
     - `SUPABASE_SERVICE_ROLE_KEY` (required for permanent `auth.users` deletion in `/api/account/delete` and web billing entitlement updates)
     - Optional: `RESEND_API_KEY`, `WEEKLY_REPORT_FROM_EMAIL`
4. **Verify Production Endpoints:**
   - `https://<your-domain>/api/health` → `{"ok": true, ...}`
   - `https://<your-domain>/manifest.webmanifest` → HTTP 200 JSON (`start_url: "/portal?source=android-app"`)
   - `https://<your-domain>/sw.js` → HTTP 200 (`Cache-Control: no-cache, no-store, must-revalidate`)
   - `https://<your-domain>/.well-known/assetlinks.json` → HTTP 200 JSON
   - `https://<your-domain>/privacy`, `/terms`, `/account-deletion`, `/offline`, `/robots.txt`, `/sitemap.xml` → HTTP 200

---

## 5. Building & Uploading the Android App Bundle (`.aab`) with Capacitor 8

The repository builds the signed release `.aab` automatically via `.github/workflows/build-android-apk.yml` (using `mobile-android/`, `targetSdkVersion = 36`, R8 minification, and zero Play Billing permissions):

1. Generate your upload keystore (`keytool -genkey -v -keystore olerai-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias olerai`) and base64-encode it into GitHub Actions secrets:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
2. Trigger `.github/workflows/build-android-apk.yml` (or push to `main`) and download the signed `app-release.aab` artifact.
3. Upload `app-release.aab` to **Google Play Console → Testing → Closed testing** (new personal Play Console accounts require 12 opted-in testers for 14 continuous days before Production release).
4. Copy the **App Signing SHA-256 certificate fingerprint** from **Play Console → Setup → App signing**, replace `REPLACE_WITH_GOOGLE_PLAY_APP_SIGNING_SHA256_FINGERPRINT` in `public/.well-known/assetlinks.json`, commit, and redeploy to Vercel.

---

## 6. Connecting Your Web M-Pesa Paybill & Automated Approval

When your Sole Proprietor Safaricom M-Pesa Paybill is approved:
1. Set `NEXT_PUBLIC_MPESA_PAYBILL_NUMBER` (and `NEXT_PUBLIC_MPESA_BUSINESS_NAME`) in Vercel so the browser-only `/billing` page activates live Paybill instructions & receipt claims (Android App Mode remains strictly blocked with HTTP 403 / static text).
2. Run migration `supabase/migrations/202612080018_subscription_payment_claims.sql` in Supabase.
3. When a user pays **KSh 100** (1 workspace), **KSh 150** (2 workspaces), or **KSh 200** (all 3 workspaces) on `/billing`, call `approve_paybill_subscription_claim(claim_id, etims_invoice)` (from Daraja C2B webhook or Supabase SQL Editor).
4. That RPC records the KRA eTIMS invoice reference and unlocks **ONLY the purchased role(s)** (or `'all'` for KSh 200) in `public.dashboard_entitlements` for 30 days — immediately syncing to the user's Android app login with **0% Google Play commission**.
