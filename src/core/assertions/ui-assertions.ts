import type { Locator } from '@playwright/test';
import { expect, test } from '../../fixtures/test.fixture.js';
import { maskText } from '../masking.js';

type VerificationOptions = { soft?: boolean; timeout?: number };
type DescribedElement = { locator: Locator; description: string };

export class UiAssertions {
  static async verifyVisible(locator: Locator, description: string, options: VerificationOptions = {}) {
    await this.check(locator, description, 'visible', options);
  }

  static async verifyHidden(locator: Locator, description: string, options: VerificationOptions = {}) {
    await this.check(locator, description, 'hidden', options);
  }

  static async verifyEnabled(locator: Locator, description: string, options: VerificationOptions = {}) {
    await this.check(locator, description, 'enabled', options);
  }

  static async verifyVisibleAndEnabled(locator: Locator, description: string, options: VerificationOptions = {}) {
    await this.check(locator, description, 'visible and enabled', options);
  }

  static async verifyElementsVisible(elements: readonly DescribedElement[], options: VerificationOptions = {}) {
    for (const { locator, description } of elements) {
      await this.verifyVisible(locator, description, options);
    }
  }

  private static async check(
    locator: Locator,
    description: string,
    state: 'visible' | 'hidden' | 'enabled' | 'visible and enabled',
    { soft, timeout }: VerificationOptions,
  ): Promise<void> {
    const label = maskText(description);
    await test.step(`Verify ${label} is ${state}`, async () => {
      const check = soft ? expect.soft : expect;
      if (state === 'hidden') return check(locator, label).toBeHidden({ timeout });
      if (state === 'enabled') return check(locator, label).toBeEnabled({ timeout });
      await check(locator, label).toBeVisible({ timeout });
      if (state === 'visible and enabled') await check(locator, label).toBeEnabled({ timeout });
    });
  }
}
