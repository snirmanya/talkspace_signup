export const signupCodePath = '/v2/auth/email-verification/otp';
export const resendCodePath = `${signupCodePath}/resend`;

export const EmailVerificationPageText = {
  verified: 'Your email has been verified',
  invalidEmail: 'Invalid Email',
  invalidCode: 'Error validating OTP',
  prompt: 'Before matching with a provider, verify your email',
  linkNotice: 'We sent an email with a verification link to',
  resendEmailButton: 'Resend email',
  resendCodeButton: 'Resend code',
  updateEmailButton: 'Update email',
  contactSupportLink: 'Contact support',
} as const;
