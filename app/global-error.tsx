'use client';

import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#0A1410',
          color: '#E7EFEA',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: '20px',
        }}
      >
        <section
          style={{
            width: '100%',
            maxWidth: '420px',
            borderRadius: '16px',
            border: '1px solid #24372D',
            backgroundColor: '#111D18',
            padding: '24px',
            textAlign: 'center',
          }}
        >
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#FFFFFF' }}>
            OleraiRanchly hit an unexpected error
          </h1>
          <p style={{ marginTop: '10px', fontSize: '13px', lineHeight: 1.6, color: '#9AA9A0' }}>
            Your workspace records are safe. Tap reload below to restore the app.
          </p>
          {error?.digest ? (
            <p style={{ marginTop: '8px', fontSize: '11px', color: '#718178', fontFamily: 'monospace' }}>
              Ref: {error.digest}
            </p>
          ) : null}
          <div style={{ marginTop: '20px', display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                minHeight: '40px',
                padding: '0 18px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#34D399',
                color: '#052E16',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Reload app
            </button>
            <Link
              href="/portal"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: '40px',
                padding: '0 18px',
                borderRadius: '8px',
                border: '1px solid #2A4033',
                backgroundColor: 'transparent',
                color: '#C4D0C9',
                fontWeight: 600,
                fontSize: '13px',
                textDecoration: 'none',
              }}
            >
              Go to portal
            </Link>
          </div>
        </section>
      </body>
    </html>
  );
}
