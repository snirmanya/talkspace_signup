import { test, type Page } from '@playwright/test';
import type { ActionLogger, TestLogger } from './logger.js';

export abstract class BasePage<Action extends string> {
  protected readonly logger: ActionLogger<Action>;

  protected constructor(
    protected readonly page: Page,
    private readonly testLogger: TestLogger,
    actions: readonly Action[],
  ) {
    this.logger = testLogger.forComponent('page', new.target.name, actions, page.context());
  }

  protected maskValue(value: string): void {
    this.testLogger.maskValue(value);
  }

  protected step<T>(action: Action, title: string, operation: () => Promise<T>): Promise<T> {
    return test.step(title, () => this.logger.action(action, operation));
  }
}
