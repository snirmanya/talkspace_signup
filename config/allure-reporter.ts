import { readFileSync } from 'node:fs';
import { AllureReporter } from 'allure-playwright';
import type { TestCase, TestError, TestResult, TestStep } from '@playwright/test/reporter';
import { maskText } from '../src/core/masking.js';
import { allureCategories, failureCategories } from '../src/core/diagnostics.js';

function maskError(error?: TestError): void {
  if (!error) return;
  for (const key of ['message', 'stack', 'value', 'snippet'] as const) {
    if (error[key]) error[key] = maskText(error[key]);
  }
  maskError(error.cause);
}

function maskAttachments(attachments: TestResult['attachments']): void {
  for (const attachment of attachments) {
    if (!attachment.contentType.startsWith('text/')) continue;
    try {
      const text = attachment.body?.toString('utf8') ?? (attachment.path && readFileSync(attachment.path, 'utf8'));
      if (text === undefined) continue;
      attachment.body = Buffer.from(maskText(text));
    } catch {
      attachment.body = Buffer.from('[Text attachment unavailable]');
    }
    delete attachment.path;
  }
}

export default class MaskedAllureReporter extends AllureReporter {
  constructor(options: ConstructorParameters<typeof AllureReporter>[0]) {
    super({ ...options, categories: allureCategories });
  }

  override onStepBegin(test: TestCase, result: TestResult, step: TestStep): void {
    step.title = maskText(step.title);
    super.onStepBegin(test, result, step);
  }

  override onStepEnd(test: TestCase, result: TestResult, step: TestStep): void {
    maskError(step.error);
    maskAttachments(step.attachments);
    super.onStepEnd(test, result, step);
  }

  override async onTestEnd(test: TestCase, result: TestResult): Promise<void> {
    result.errors.forEach(maskError);
    if (result.errors.length && result.status !== test.expectedStatus && result.status !== 'skipped') {
      const first = result.errors[0];
      const labels = failureCategories(result).map(category => `[${category}]`);
      const prefix = labels.filter(label => !first.message?.includes(label));
      if (prefix.length) first.message = `${prefix.join(' ')} ${first.message ?? ''}`;
    }
    maskAttachments(result.attachments);
    for (const stream of [result.stdout, result.stderr]) {
      if (stream.length) stream.splice(0, stream.length, maskText(stream.join('')));
    }
    await super.onTestEnd(test, result);
  }
}
