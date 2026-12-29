// Keep synthetic inputs out of the spec excerpts attached to failed checks.
export const signupValidationData = {
  // Alternate valid and invalid inputs so each sample must change the field feedback.
  emailFormats: [
    ['a Gmail address', 'user@gmail.com', true],
    ['an address without a domain', 'user@', false],
    ['an Outlook address', 'user@outlook.com', true],
    ['an address without a local part', '@example.com', false],
    ['a country-specific domain', 'user@example.co.il', true],
    ['multiple at signs', 'user@@example.com', false],
    ['a subdomain', 'user@mail.example.com', true],
    ['consecutive dots in the domain', 'user@example..com', false],
    ['a long domain extension', 'user@example.technology', true],
    ['a space in the domain', 'user@exam ple.com', false],
    ['a plus tag', 'user+test@example.com', true],
    ['a domain without an extension', 'user@example', false],
  ],
  invalidEmail: 'invalid-email',
  invalidNickname: 'bad!',
  email: 'signup@example.com',
  nickname: 'QaUser',
  // Fixed samples keep the strength meter predictable across runs.
  mixed: 'sQ7!hB3@xJ9$zN2%fK5&',
} as const;
