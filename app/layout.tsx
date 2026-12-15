import { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import AuthErrorRedirect from '@/components/auth/AuthErrorRedirect';
import ServiceWorkerRegister from '@/components/pwa/ServiceWorkerRegister';
import TopProgressBar from '@/components/ui/TopProgressBar';
import { getSiteUrl } from '@/lib/siteUrl';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#063D2D',
};

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: 'Olerai Ranchly',
  applicationName: 'Olerai Ranchly',
  description:
    'Integrated livestock management, veterinary care bookings, and agro-vet marketplace.',
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    locale: 'en_KE',
    siteName: 'Olerai Ranchly',
    title: 'Olerai Ranchly — Connected Platform for Farmers, Veterinarians & Agro-Vets',
    description:
      'Manage livestock herd records and milk yields, publish and book veterinary visits, and run an online agro-vet storefront with POS — three connected workspaces in one account.',
    images: [
      {
        url: '/hero-ranch-desktop.jpg',
        width: 1376,
        height: 768,
        alt: 'Olerai Ranchly — Build to Grow, Be Your Own Boss',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Olerai Ranchly — Build to Grow, Be Your Own Boss',
    description:
      'Connected livestock management, veterinary bookings, and agro-vet storefront for Kenya.',
    images: ['/hero-ranch-desktop.jpg'],
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'Olerai Ranchly',
    statusBarStyle: 'black-translucent',
  },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  const supabaseOrigin = getSupabasePublicConfig()?.url ?? null;

  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        {supabaseOrigin && (
          <>
            <link rel="dns-prefetch" href={supabaseOrigin} />
            <link rel="preconnect" href={supabaseOrigin} crossOrigin="anonymous" />
          </>
        )}
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <Suspense fallback={null}>
          <TopProgressBar />
          <AuthErrorRedirect />
        </Suspense>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
