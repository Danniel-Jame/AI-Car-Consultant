/**
 * Monitoring: Sentry error reporting + PostHog product analytics.
 *
 * Both are inert unless their env var is set (local dev, tests, CI). Privacy:
 * Sentry runs without PII and without replays; PostHog runs cookieless
 * (persistence: 'memory' — nothing in cookies or localStorage) with no
 * autocapture and no pageview autocapture (pageviews are tracked explicitly).
 */
import * as Sentry from '@sentry/react';
import posthog from 'posthog-js';

export { Sentry };

let posthogReady = false;

export function initMonitoring(): void {
  const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
  if (sentryDsn) {
    Sentry.init({
      dsn: sentryDsn,
      release: import.meta.env.VITE_APP_RELEASE || undefined,
      environment: import.meta.env.MODE,
      // Sentry v11 replaced `sendDefaultPii` with `dataCollection`; this
      // collects no user, cookie, header, query or body data (no PII).
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        stackFrameVariables: false,
      },
      tracesSampleRate: 0.1,
      integrations: [Sentry.browserTracingIntegration()],
    });
  }

  const posthogKey = import.meta.env.VITE_POSTHOG_KEY;
  if (posthogKey) {
    posthog.init(posthogKey, {
      api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com',
      persistence: 'memory',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      disable_surveys: true,
      person_profiles: 'identified_only',
    });
    posthogReady = true;
  }
}

export function track(event: string, props?: Record<string, string | number | boolean>): void {
  if (!posthogReady) return;
  posthog.capture(event, props);
}

export function trackPageview(pathname: string): void {
  if (pathname.startsWith('/staff')) return;
  track('$pageview', { $current_url: window.location.origin + pathname });
  const vehicleMatch = pathname.match(/^\/vehicles\/([^/]+)$/);
  if (vehicleMatch) {
    track('vehicle_viewed', { vehicle_id: vehicleMatch[1] });
  }
  if (pathname === '/compare') {
    track('compare_used');
  }
}
