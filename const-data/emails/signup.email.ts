import { CommonEmailLinks, CommonEmailText } from './common.email.js';

const heading = 'Verify your email address';
const expirationMinutes = 10;
const verificationLink = 'Verify your email';

// Template markers used to locate the code even when the surrounding copy changes.
export const SignupEmailPatterns = {
  codeInstructions: /\buse this code\b/i,
  heading: /\bverify your email address\b/i,
  endOfCodeSection: /\b(?:Warmly|The Talkspace Team|Having trouble verifying)\b/i,
  expiry: /\bexpires?\s+(?:after|in)\s+(\d+)\s+minutes?\b/i,
} as const;

export const SignupEmailText = {
  ...CommonEmailText,
  coordinatorHelp: 'If you are booking through a care coordinator or having trouble verifying your email, click here to complete your registration',
  subject: heading,
  heading,
  instructions: 'For your added security, use this code to verify your email address.',
  expirationMinutes,
  expiry: `This code will expire after ${expirationMinutes} minutes.`,
  signature: 'Warmly, The Talkspace Team',
  verificationLink,
  help: `Having trouble verifying your email? Use this link ${verificationLink}`,
  mailingAddress: 'Talkspace | 2578 Broadway #607 | NY, NY 10025',
} as const;

export const SignupEmailLinks = {
  ...CommonEmailLinks,
  verification: 'https://app.canary.talkspace.com/email-verification',
} as const;
