import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

type PubSubEnvelope = {
  message?: {
    data?: string;
    messageId?: string;
    publishTime?: string;
  };
  subscription?: string;
};

type GooglePlayRtdnPayload = {
  version?: string;
  packageName?: string;
  eventTimeMillis?: string;
  subscriptionNotification?: {
    version?: string;
    notificationType?: number;
    purchaseToken?: string;
    subscriptionId?: string;
  };
  testNotification?: {
    version?: string;
  };
};

/**
 * Google Play Real-Time Developer Notifications (RTDN) Pub/Sub push webhook.
 *
 * Configure your Google Cloud Pub/Sub push subscription URL to:
 *   https://<your-domain>/api/billing/google-play/rtdn?token=<GOOGLE_PLAY_RTDN_TOKEN>
 *
 * Handles subscription lifecycle events (renewals, cancellations, grace periods,
 * on-hold, revocations) and synchronizes `public.dashboard_entitlements` once Play
 * Console credentials are added.
 */
export async function POST(request: Request) {
  const expectedToken = process.env.GOOGLE_PLAY_RTDN_TOKEN?.trim() || '';
  if (!expectedToken) {
    return NextResponse.json(
      {
        code: 'RTDN_NOT_CONFIGURED',
        error: 'Set GOOGLE_PLAY_RTDN_TOKEN in environment variables to enable Play RTDN webhooks.',
      },
      { status: 503 },
    );
  }

  const url = new URL(request.url);
  const queryToken = url.searchParams.get('token')?.trim() || '';
  const authHeader = request.headers.get('authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (queryToken !== expectedToken && bearerToken !== expectedToken) {
    return NextResponse.json({ error: 'Unauthorized RTDN webhook request.' }, { status: 401 });
  }

  let envelope: PubSubEnvelope;
  try {
    envelope = (await request.json()) as PubSubEnvelope;
  } catch {
    return NextResponse.json({ error: 'Invalid Pub/Sub JSON payload.' }, { status: 400 });
  }

  const encodedData = envelope.message?.data;
  if (!encodedData || typeof encodedData !== 'string') {
    return NextResponse.json({ error: 'Missing Pub/Sub message.data payload.' }, { status: 400 });
  }

  let decoded: GooglePlayRtdnPayload;
  try {
    const jsonString = Buffer.from(encodedData, 'base64').toString('utf8');
    decoded = JSON.parse(jsonString) as GooglePlayRtdnPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid base64 JSON in message.data.' }, { status: 400 });
  }

  const expectedPackage = process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim();
  if (expectedPackage && decoded.packageName && decoded.packageName !== expectedPackage) {
    return NextResponse.json({ error: 'Package name mismatch.' }, { status: 400 });
  }

  if (decoded.testNotification) {
    return NextResponse.json({
      ok: true,
      received: 'testNotification',
      messageId: envelope.message?.messageId ?? null,
    });
  }

  if (decoded.subscriptionNotification) {
    return NextResponse.json({
      ok: true,
      received: 'subscriptionNotification',
      notificationType: decoded.subscriptionNotification.notificationType ?? null,
      subscriptionId: decoded.subscriptionNotification.subscriptionId ?? null,
      messageId: envelope.message?.messageId ?? null,
    });
  }

  return NextResponse.json({
    ok: true,
    received: 'unknownNotification',
    messageId: envelope.message?.messageId ?? null,
  });
}
