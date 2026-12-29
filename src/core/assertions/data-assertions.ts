import { expect, test } from '../../fixtures/test.fixture.js';
import { maskText } from '../masking.js';

type VerificationOptions = { soft?: boolean };
type Scalar = string | number | boolean | null | undefined;

export class DataAssertions {
  static async verifyEquals<T extends Scalar>(actual: T, expected: T, description: string, options?: VerificationOptions) {
    await this.verifyTrue(actual === expected, description, options);
  }

  static async verifyContains(actual: string, expected: string, description: string, options?: VerificationOptions) {
    await this.verifyTrue(actual.includes(expected), description, options);
  }

  // Compare before calling Playwright so values and private URLs cannot appear in assertion diffs.
  static async verifyTrue(condition: boolean, description: string, { soft }: VerificationOptions = {}) {
    const label = maskText(description);
    await test.step(`Verify ${label}`, async () => {
      const check = soft ? expect.soft : expect;
      check(condition, label).toBe(true);
    });
  }
}
