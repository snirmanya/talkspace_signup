import { CommonEmailText } from './common.email.js';

export const AddressChangeEmailText = {
  ...CommonEmailText,
  subject: 'Verify your email address',
  heading: 'Verify your email address',
  instructions: 'For your added security, please verify your email address.',
  verificationLink: 'Verify email',
} as const;
