import type { TestInfo } from '@playwright/test';

const categories = ['Infrastructure Error', 'Network Error', 'Email Delivery Timeout', 'Validation Error'] as const;
export type FailureCategory = typeof categories[number];
export const allureCategories = categories.map(name => ({ name, messageRegex: `.*\\[${name}\\].*` }));

export class DiagnosticError extends Error {
  constructor(readonly category: FailureCategory, description: string) {
    super(`[${category}] ${description}`);
  }
}

export class InfrastructureError extends DiagnosticError {
  constructor(description: string) {
    super('Infrastructure Error', description);
  }
}

// Use the test's own errors. Unrelated browser or console events must never decide the outcome.
export function failureCategories(info: Pick<TestInfo, 'status' | 'errors'>): FailureCategory[] {
  const result = new Set<FailureCategory>();
  if (info.status === 'timedOut' || info.status === 'interrupted') result.add('Infrastructure Error');
  for (const error of info.errors) {
    const message = error.message ?? '';
    const category = categories.find(value => message.includes(`[${value}]`));
    if (category) result.add(category);
    else if (/\b(?:TimeoutError|Target closed|browserType\.launch|Test timeout of)\b/.test(message)) {
      result.add('Infrastructure Error');
    } else result.add('Validation Error');
  }
  return [...result];
}
