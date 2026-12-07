export type ReleaseStatusTransport = 'polling' | 'sse';

export const POLLING_INTERVAL_NORMAL_MS = 30_000;
export const POLLING_INTERVAL_FINAL_WINDOW_MS = 5_000;
export const POLLING_FINAL_WINDOW_THRESHOLD_MS = 120_000;
export const POLLING_JITTER_RATIO = 0.2;

/**
 * Determines how clients receive release-status updates.
 * Production (Netlify serverless) always uses adaptive polling rather than long-lived SSE connections.
 */
export function getReleaseStatusTransport(): ReleaseStatusTransport {
  if (process.env.NODE_ENV === 'production') {
    return 'polling';
  }
  return process.env.NEXT_PUBLIC_RELEASE_STATUS_TRANSPORT === 'polling' ? 'polling' : 'sse';
}
