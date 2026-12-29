import type { Page } from '@playwright/test';
import type { ArtifactManager } from '../core/artifact-manager.js';
import { UiAssertions } from '../core/assertions/ui-assertions.js';
import type { TestLogger } from '../core/logger.js';
import { test } from '../fixtures/test.fixture.js';
import type { EmailVerificationPage } from '../pages/email-verification.page.js';
import type { ProviderIntroductionPage } from '../pages/provider-introduction.page.js';

const confirmedTimeoutMs = 60_000;
const standardTimeoutMs = 30_000;

type Transition = {
  page: Page;
  logger: TestLogger;
  verification: EmailVerificationPage;
  provider: ProviderIntroductionPage;
} & (
  | { method: 'link' | 'code'; accepted: boolean; artifacts: ArtifactManager }
  | { method: 'cancel' }
);

async function currentScreen({ page, verification, provider }: Transition) {
  if (page.isClosed()) return 'closed';
  if (await provider.introduction.isVisible()) return 'provider-introduction';
  if (await verification.invalidEmail.isVisible()) return 'invalid-email';
  if (await verification.codeError.isVisible()) return 'code-rejected';
  if (await verification.verified.isVisible()) return 'email-confirmed';
  if (await verification.isVerificationActive()) return 'verification';
  if (await provider.hasAccountNavigation()) return 'account-navigation';
  return 'unknown';
}

async function checkScreen(details: Transition, timeout: number, afterReload = false): Promise<boolean> {
  const { page, logger, verification, provider } = details;
  const info = test.info();
  const errorsBefore = info.errors.length;
  const started = performance.now();
  await UiAssertions.verifyVisible(provider.introduction, 'provider introduction', { soft: true, timeout });
  const elapsedMs = Math.round(performance.now() - started);
  const appeared = info.errors.length === errorsBefore;
  const screen = appeared ? 'provider-introduction' : await currentScreen(details);
  logger.recordScreen(page.context(), screen, elapsedMs);
  const { httpErrors, failedRequests, notFound } = logger.networkSummary(page.context());
  await info.attach(afterReload ? 'Provider check after reload' : 'Provider check', {
    contentType: 'text/plain',
    body: [
      `Observed ${screen} after ${elapsedMs} ms of waiting for the provider introduction.`,
      `Session totals include expected rejections. HTTP errors: ${httpErrors}, 404s: ${notFound}, failed requests: ${failedRequests}.`,
    ].join('\n'),
  });
  if (details.method !== 'link') {
    await UiAssertions.verifyHidden(verification.codeError, 'code rejection message', { soft: true });
    await UiAssertions.verifyHidden(verification.prompt, 'verification prompt', { soft: true });
  }
  return appeared;
}

export async function verifyProviderTransition(details: Transition): Promise<void> {
  const confirmed = details.method !== 'cancel' && details.accepted;
  const appeared = await checkScreen(details, confirmed ? confirmedTimeoutMs : standardTimeoutMs);
  if (appeared || !confirmed) return;

  // The original soft failure remains even when the diagnostic reload recovers the screen.
  const { page, logger, provider, artifacts } = details;
  await test.step('Capture the missing provider introduction before reload', async () => {
    await logger.saveNetworkBeforeReload(page.context());
    await artifacts.saveScreenshot('before-reload', page, 0);
  });
  if (await currentScreen(details) !== 'account-navigation' || !provider.canReloadDestination()) {
    await test.info().attach('Reload skipped', { body: 'No safe account page to reload.', contentType: 'text/plain' });
    return;
  }

  await provider.reload();
  await test.step('Check the provider introduction after reload', () => checkScreen(details, standardTimeoutMs, true));
}
