const accountLink = 'visit your My Account page';

export const CommonEmailText = {
  deliveryDomain: 'sendgrid.net',
  logoAlt: 'Talkspace',
  senderName: 'Talkspace',
  senderAddress: 'team@talkspace.com',
  deliveryReason: 'You are receiving this email because you have a Talkspace account, or have otherwise interacted with the platform.',
  serviceNotifications: 'We send these messages periodically to update you only on service-related information.',
  privacyNotice: 'Talkspace does not sell or share your information with other platforms.',
  accountLink,
  communicationPreferences: `To manage your communication preferences with Talkspace, ${accountLink}.`,
} as const;

export const CommonEmailLinks = {
  home: 'https://www.canary.talkspace.com/',
  logo: 'https://assets.talkspace.com/email/ts-logo.png',
  social: [
    { alt: 'facebook', href: 'https://www.facebook.com/Talkspacetherapy', src: 'https://assets.talkspace.com/email/social-icons/fb-icon.png' },
    { alt: 'twitter', href: 'https://twitter.com/talkspace', src: 'https://assets.talkspace.com/email/social-icons/tw-icon.png' },
    { alt: 'instagram', href: 'https://www.instagram.com/talkspace/', src: 'https://assets.talkspace.com/email/social-icons/ig-icon.png' },
  ],
  account: 'https://app.canary.talkspace.com/rooms/my-account/notifications',
} as const;
