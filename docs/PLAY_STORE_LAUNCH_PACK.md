# Olerai Ranchly — Google Play Store & Vercel Launch Compliance Pack

This document is the complete operational handbook for launching **Olerai Ranchly** on **Vercel** (production web + API backend) and **Google Play** as an **Android Trusted Web Activity (TWA)** wrapping the PWA.

---

## 1. Architecture & Packaging Summary

- **Web & API Hosting:** Next.js 16 App Router (SSR + Route Handlers) deployed on **Vercel** over HTTPS with custom domain (e.g. `https://olerairanchly.com`).
- **Database, Auth & Storage:** **Supabase** (PostgreSQL + Row Level Security + Supabase Auth + private `animal-photos` Storage bucket).
- **Android Distribution:** **Google Play Trusted Web Activity (TWA)** built with `@bubblewrap/cli` (`targetSdkVersion` ≥ 35 / Android 15+), displaying Olerai Ranchly full-screen without browser chrome via verified Digital Asset Links (`/.well-known/assetlinks.json`).
- **PWA Assets Installed in Repo:**
  - Web App Manifest: `app/manifest.ts` → `/manifest.webmanifest`
  - Service Worker & Offline Fallback: `public/sw.js`, `components/pwa/ServiceWorkerRegister.tsx`, `app/offline/page.tsx`
  - Launcher & Maskable Icons: `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-maskable-512.png`, `public/icons/apple-touch-icon.png`
  - Digital Asset Links Template: `public/.well-known/assetlinks.json`

---

## 2. Google Play Payments Policy Classification Matrix

| Flow / Feature | Category | Payment Method Permitted on Google Play | Status in Codebase |
|---|---|---|---|
| **Farmer / Vet / Agro-Vet Monthly Pro Plans** (KSh 100 / KSh 150 / KSh 200) | **Digital SaaS Subscription** | **Google Play Billing ONLY** on Android (via W3C Digital Goods API inside TWA; supports **M-Pesa Xpress**, cards & carrier billing natively inside Google Play in Kenya). Never link to external M-Pesa/Stripe checkout inside the Android app for digital access. | Schema (`dashboard_entitlements` Play columns), SKU catalog (`lib/billing.ts`), `/api/billing/google-play/verify`, and `/api/billing/google-play/rtdn` ready. |
| **Farmer Free Tier & 40-Day Starter Access** | Free / Introductory Access | No charge required; no auto-billing after day 40 (`get_dashboard_access` returns `'free'` for Farmer after grace period). | Active in migration `202612030017`. |
| **Agro-Vet Online Storefront** (feeds, minerals, equipment, OTC animal supplies) | **Physical Goods** | **External / Direct Settlement ONLY** (M-Pesa Paybill/Till, Cash on Delivery, Bank Transfer). Must **not** use Google Play Billing. | Enforced — orders record direct settlement outside app. |
| **Farmer-to-Farmer Marketplace** (livestock, feed, tools, transport) | **Physical Goods & Off-App Services** | **External / Direct Settlement ONLY** (direct buyer–seller settlement). | Enforced — call/negotiate directly. |
| **Veterinary Clinic / On-Farm Visits** | **In-Person Real-World Service** | **External / Direct Settlement ONLY** (paid directly to the veterinarian). | Enforced. |
| **Agro-Vet Walk-In POS, Debts, Supplier Bills** | **Shop ERP Bookkeeping** | Record-keeping only — no in-app payment processing. | Enforced. |

### Google Play Subscription SKUs (Create in Play Console -> Monetize -> Subscriptions)

| SKU ID | Name | Monthly Price (KES) | Roles Unlocked |
|---|---|---|---|
| `olerai_farmer_pro_monthly` | Farmer Pro | KSh 100 / month | `farmer` |
| `olerai_vet_pro_monthly` | Veterinarian Pro | KSh 100 / month | `veterinarian` |
| `olerai_agro_pro_monthly` | Agro-Vet Pro | KSh 100 / month | `agro-chemist` |
| `olerai_bundle_2_monthly` | Dual-Role Bundle | KSh 150 / month | Any 2 roles |
| `olerai_bundle_all_monthly` | All-Access Bundle | KSh 200 / month | All 3 roles |

---

## 3. Google Play Console Declarations Checklist

### A. Privacy Policy & Account Deletion URLs (Play Console -> App content)
- **Privacy Policy URL:** `https://<your-domain>/privacy`
- **Terms of Service URL:** `https://<your-domain>/terms`
- **Account Deletion URL (Web Portal):** `https://<your-domain>/account-deletion`
- **In-App Deletion Paths (for reviewers):**
  - Farmer Dashboard -> `Settings` -> `Privacy & data` -> `Delete account`
  - Veterinarian Dashboard -> `Settings` -> `Account security & workspace data` -> `Delete account`
  - Agro-Vet Dashboard -> `Settings` -> `Privacy, Legal & Account Deletion` -> `Delete Account & Data`

### B. Data Safety Form Inventory
Declare all data collected and processed via Supabase (encrypted in transit via HTTPS/TLS; deletion supported):

| Data Category | Data Type | Collected | Shared with 3rd Parties | Purpose |
|---|---|---|---|---|
| **Personal info** | Name | Yes | No (except user-published marketplace/vet profiles) | App functionality, Account management |
| **Personal info** | Email address | Yes | No | App functionality, Account management, Auth |
| **Personal info** | Phone number | Optional (profile/listing/booking) | Only when user publishes a listing, vet profile, or order | App functionality |
| **Location** | Approximate location (County / Town) | Yes (user-entered) | Shown on public listings/vet directory if published | App functionality |
| **Photos and videos** | Photos | Optional (animal, profile, product photos) | Stored privately in Supabase Storage (or shown on public listings you post) | App functionality |
| **App activity** | User-generated content (forum posts, replies, listings, farm/clinical records) | Yes | Visible to signed-in users where posted publicly | App functionality |
| **Financial info** | Purchase history (Google Play subscription status) | Yes (when Play Billing active) | Google Play Billing | Account management |

- **Encrypted in transit:** Yes (HTTPS/TLS enforced on Vercel & Supabase).
- **Users can request data deletion:** Yes (in-app and at `/account-deletion`).

### C. Financial Features Declaration
- In Play Console -> App content -> **Financial features**:
  - Select **"My app doesn't provide any financial features"** (Olerai Ranchly is **not** a bank, CBK Digital Credit Provider, money lender, wallet, or insurer — the Finance & Cover tab displays educational calculators and non-binding benchmarks only, explicitly labelled *"Educational planning tools only — not a lender or insurer"*).

### D. User-Generated Content (UGC) Moderation Compliance
- Mandatory Terms of Service acceptance checkbox on signup (`components/auth/StartFreeTrigger.tsx`).
- In-app **Report content** & **Block user/seller** controls implemented on:
  - Community Forum discussions & replies (`components/dashboard/FarmerCommunitySection.tsx`)
  - Marketplace listings (`components/dashboard/FarmerDashboard.tsx` -> `ListingDetailsModal`)
- Reports and blocks persist to `public.content_reports` and `public.user_blocks` (with immediate client-side hiding).
- Commit to reviewing reported items in Supabase (`public.content_reports`) within 24 hours and removing violating posts/accounts.

### E. Health & Veterinary Regulated Products
- Restricted prescription veterinary drugs must only be dispensed by KVB/VMD/PCPB-licensed practitioners/premises in Kenya; unverified self-promotion to `'Verified'` is blocked at the database level via trigger `trg_guard_agro_verification_status`.
- Vet profiles display `"KVB reg. listed"` or `"Pending KVB reg."` rather than claiming unverified KVB certification.

### F. App Access Instructions for Google Play Reviewers
Because dashboards require authentication, create **one dedicated test account** in Supabase (e.g., `playreview@olerairanchly.com`) with active entitlements for all 3 roles (`farmer`, `veterinarian`, `agro-chemist`) and provide its email + password in **Play Console -> App content -> App access** so reviewers can inspect `/portal`, `/dashboard/farmer`, `/dashboard/veterinarian`, `/dashboard/agro-chemist`, and `/account-deletion`.

---

## 4. Production Deployment Steps (Vercel + Supabase)

1. **Apply Database Migration in Supabase:**
   - Open Supabase SQL Editor (or run `supabase db push`) and execute:
     `supabase/migrations/202612030017_play_store_security_and_compliance.sql`
   - Verify RLS is active on `patients`, `consultations`, `follow_ups`, `vet_booking_slots`, `vet_appointment_bookings`, `vet_surveillance_logs`, `content_reports`, `user_blocks`, and `account_deletion_requests`.
2. **Configure Supabase Auth URLs:**
   - In Supabase -> Authentication -> URL Configuration:
     - Set **Site URL** to `https://<your-production-domain>`
     - Add Redirect URLs: `https://<your-production-domain>/auth/callback`, `https://<your-production-domain>/account/update-password`
3. **Deploy to Vercel:**
   - Import the repository in Vercel and configure environment variables from `.env.example`:
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
     - `SUPABASE_SERVICE_ROLE_KEY` (enables permanent `auth.users` deletion in `/api/account/delete` and server billing writes)
     - Optional: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `WAITLIST_NOTIFY_EMAIL`
4. **Verify Production Headers & PWA Endpoints:**
   - `https://<your-domain>/manifest.webmanifest` returns HTTP 200 JSON
   - `https://<your-domain>/sw.js` returns HTTP 200 with `Cache-Control: no-cache`
   - `https://<your-domain>/.well-known/assetlinks.json` returns HTTP 200 JSON
   - `https://<your-domain>/privacy`, `/terms`, `/account-deletion`, `/offline` return HTTP 200

---

## 5. Building the Android App Bundle (`.aab`) with Bubblewrap TWA

Once deployed to your production HTTPS domain:

```bash
npm install -g @bubblewrap/cli
mkdir olerai-twa && cd olerai-twa
bubblewrap init --manifest=https://<your-domain>/manifest.webmanifest
```

When prompted by Bubblewrap:
- **Package ID:** `com.olerairanchly.app` (or your chosen reverse-domain ID)
- **Play Billing:** Select **Yes** to include Play Billing / Digital Goods API support in the TWA
- **Build release bundle:**
  ```bash
  bubblewrap build
  ```
- Upload the generated `app-release-bundle.aab` to **Google Play Console -> Testing -> Closed testing** (required for new personal Play Console accounts: 12 opted-in testers for 14 continuous days before Production release).
- Copy the **App Signing SHA-256 certificate fingerprint** from **Play Console -> Setup -> App signing**, replace `REPLACE_WITH_GOOGLE_PLAY_APP_SIGNING_SHA256_FINGERPRINT` in `public/.well-known/assetlinks.json`, and redeploy to Vercel. This removes the browser URL bar inside the Android app.

---

## 6. Activating Payment Account Credentials Later

When your Google Play Merchant / Payments profile is ready:
1. Create the 5 monthly subscriptions listed in Section 2 inside Google Play Console.
2. Create a Google Cloud Service Account linked to Play Console with Order/Financial read permissions, and set in Vercel:
   - `GOOGLE_PLAY_PACKAGE_NAME`
   - `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`
   - `GOOGLE_PLAY_RTDN_TOKEN`
3. Configure Google Cloud Pub/Sub push subscription for RTDN pointing to:
   `https://<your-domain>/api/billing/google-play/rtdn?token=<GOOGLE_PLAY_RTDN_TOKEN>`
4. Wire the Android Publisher v3 `subscriptionsv2.get` verification call inside `app/api/billing/google-play/verify/route.ts` and `rtdn/route.ts` to upsert `public.dashboard_entitlements` (columns `platform`, `play_product_id`, `play_purchase_token`, `play_order_id`, `auto_renewing` are already provisioned in migration `202612030017`).
