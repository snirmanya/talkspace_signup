// Keep synthetic inputs out of the spec excerpts attached to failed checks.
export const signupValidationData = {
  invalidEmail: 'invalid-email',
  invalidNickname: 'bad!',
  email: 'signup@example.com',
  nickname: 'QaUser',
  // Fixed samples keep the strength meter predictable across runs.
  mixed: 'sQ7!hB3@xJ9$zN2%fK5&',
} as const;
