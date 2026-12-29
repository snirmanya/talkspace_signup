import { stripVTControlCharacters } from 'node:util';

const mask = '[MASKED]';

// Fallback for reporter events in the runner process. Keep structured IDs intact.
export function maskText(text: string): string {
  return stripVTControlCharacters(text)
    .replace(/(\/email-verification#)[^\s"'<>]+/gi, `$1${mask}`)
    // Failure snippets can include a literal sign-in call on a nearby line.
    .replace(/(\.enterCredentials\()[^\n]*/g, `$1${mask})`)
    .replace(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi, mask)
    .replace(/\b\d{6}\b/g, mask)
    .replace(/\b(?:\d[ -]){5}\d\b/g, mask)
    .replace(/[\w-]{22}Aa1!/g, mask)
    .replace(/((?:password|passcode|otp|verification[_ -]?code)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, `$1${mask}`)
    .replace(/(textbox[^\n]*?: )[^\n]+$/gm, '$1[MASKED]')
    .replace(/(\bfill\(\s*)(?:"[^"]*"|'[^']*')/gi, `$1${mask}`);
}

export class TestMask {
  readonly #values = new Set<string>();

  register(value: string): void {
    if (value) this.#values.add(value);
  }

  text(text: string): string {
    for (const value of this.#values) text = text.replaceAll(value, mask);
    return maskText(text);
  }
}
