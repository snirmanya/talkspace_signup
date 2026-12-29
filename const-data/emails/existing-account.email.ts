export const ExistingAccountEmailText = {
  subject: 'Sign in to your account',
  attempt: 'We noticed an attempt to create a new account with your email address.',
  existingAccount: 'Since you already have an account',
  signIn: 'Sign in',
  support: 'contact support',
} as const;

export const ExistingAccountEmailLinks = {
  signIn: 'https://app.canary.talkspace.com/',
  support: 'https://talkspace-canary.zendesk.com/hc/en-us/requests/new',
} as const;
