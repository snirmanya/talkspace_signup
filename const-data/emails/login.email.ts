import { CommonEmailLinks, CommonEmailText } from './common.email.js';

const supportLink = 'Talkspace Support page';

export const LoginEmailText = {
  ...CommonEmailText,
  login: 'LOG IN',
  heading: 'Verify your login',
  subject: 'One time login password',
  instructions: 'Below is your one time passcode:',
  supportLink,
  help: `We’re here to help if you need it. Visit the ${supportLink} for more information.`,
  signature: 'The Talkspace Team',
  mailingAddress: 'Talkspace | 2578 Broadway | NY, NY 10025',
} as const;

export const LoginEmailLinks = {
  ...CommonEmailLinks,
  login: 'https://app.canary.talkspace.com/',
  support: 'https://talkspace-canary.zendesk.com/hc/en-us/requests/new',
} as const;
