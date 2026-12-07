import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/portal',
    name: 'Olerai Ranchly',
    short_name: 'Ranchly',
    description:
      'Integrated livestock management, veterinary care bookings, and agro-vet marketplace for Kenya.',
    start_url: '/portal?source=android-app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0A1410',
    theme_color: '#063D2D',
    categories: ['business', 'productivity', 'shopping'],
    lang: 'en-KE',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Farmer Dashboard',
        short_name: 'Farmer',
        url: '/dashboard/farmer?source=android-app',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Veterinarian Dashboard',
        short_name: 'Vet',
        url: '/dashboard/veterinarian?source=android-app',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Agro-Vet Dashboard',
        short_name: 'Agro-Vet',
        url: '/dashboard/agro-chemist?source=android-app',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
