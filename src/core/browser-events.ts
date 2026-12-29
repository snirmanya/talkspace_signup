import type { BrowserContext, ConsoleMessage, Page, Request } from '@playwright/test';
import type { TestLogger } from './logger.js';

const methods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
const resources = new Set([
  'document', 'stylesheet', 'image', 'media', 'font', 'script', 'texttrack', 'xhr', 'fetch',
  'eventsource', 'websocket', 'manifest', 'ping',
]);
const safeReasons = new Set([
  'ERR_ABORTED', 'ERR_FAILED', 'ERR_CONNECTION_RESET', 'ERR_CONNECTION_CLOSED',
  'ERR_CONNECTION_REFUSED', 'ERR_CONNECTION_TIMED_OUT', 'ERR_TIMED_OUT', 'ERR_NETWORK_CHANGED',
  'ERR_NAME_NOT_RESOLVED', 'ERR_INTERNET_DISCONNECTED', 'ERR_BLOCKED_BY_CLIENT',
  'ERR_HTTP2_PROTOCOL_ERROR', 'ERR_EMPTY_RESPONSE', 'ERR_CONTENT_LENGTH_MISMATCH', 'ERR_CERT_AUTHORITY_INVALID',
  'NS_BINDING_ABORTED', 'NS_ERROR_NET_RESET', 'NS_ERROR_NET_TIMEOUT', 'NS_ERROR_UNKNOWN_HOST',
]);

export function networkFailureReason(request: Request): string {
  const reason = request.failure()?.errorText.replace(/^net::/, '');
  return reason && safeReasons.has(reason) ? reason : 'unknown';
}

export function registerBrowserEvents(context: BrowserContext, log: TestLogger, session: string) {
  const ready = () => log.write('DEBUG', { session, component: 'browser', event: 'DOM ready' });
  const loaded = () => log.write('INFO', { session, component: 'browser', event: 'Page loaded' });
  const crash = () => log.write('ERROR', { session, component: 'browser', event: 'Page crashed' });
  const exception = () => log.write('ERROR', { session, component: 'browser', event: 'Uncaught page exception' });
  const onPage = (page: Page) => {
    log.write('INFO', { session, component: 'browser', event: 'Page opened' });
    page.on('domcontentloaded', ready).on('load', loaded).on('crash', crash);
  };
  const onConsole = (message: ConsoleMessage) => {
    if (message.type() === 'warning') log.write('WARN', { session, component: 'browser', event: 'Console warning' });
    if (message.type() === 'error') log.write('ERROR', { session, component: 'browser', event: 'Console error' });
  };

  // Observe each request once, at completion or transport failure.
  const starts = new WeakMap<Request, number>();
  const onRequest = (request: Request) => starts.set(request, performance.now());
  const metadata = (request: Request) => {
    const started = starts.get(request);
    const method = request.method();
    const resource = request.resourceType();
    return {
      method: methods.has(method) ? method : 'OTHER',
      resource: resources.has(resource) ? resource : 'other',
      category: log.networkCategory(context, request.url()),
      elapsedMs: started === undefined ? undefined : Math.round(performance.now() - started),
    };
  };
  const onFailure = (request: Request) => {
    log.write('ERROR', {
      session, component: 'network', event: 'Request failed', ...metadata(request),
      status: request.existingResponse()?.status(), reason: networkFailureReason(request),
    });
  };
  const onFinished = (request: Request) => {
    const status = request.existingResponse()?.status();
    if (!status || status < 200 || (status >= 300 && status < 400)) return;
    const details = metadata(request);
    if (status < 400) {
      if (details.category !== 'other') {
        log.write('INFO', { session, component: 'network', event: 'Request completed', status, ...details });
      }
      return;
    }
    log.write(status >= 500 ? 'ERROR' : 'WARN', {
      session, component: 'network', event: 'HTTP error', status, ...details,
    });
  };

  context.on('request', onRequest).on('requestfailed', onFailure).on('requestfinished', onFinished);
  context.pages().forEach(onPage);
  context.on('page', onPage).on('console', onConsole).on('weberror', exception);
  return () => {
    context.off('request', onRequest).off('requestfailed', onFailure).off('requestfinished', onFinished);
    context.off('page', onPage).off('console', onConsole).off('weberror', exception);
    for (const page of context.pages()) {
      page.off('domcontentloaded', ready).off('load', loaded).off('crash', crash);
    }
  };
}
