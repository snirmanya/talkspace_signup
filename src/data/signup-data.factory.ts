import { randomBytes, randomInt } from 'node:crypto';

export type SignupDetails = Readonly<{
  email: string;
  password: string;
  nickname: string;
  countryCode: string;
  stateCode?: string;
}>;

type SignupInput = Pick<SignupDetails, 'email'> & Partial<Omit<SignupDetails, 'email'>>;

function generateNickname(): string {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  return 'Qa' + Array.from({ length: 8 }, () => letters[randomInt(letters.length)]).join('');
}

export function createSignupData(input: SignupInput): SignupDetails {
  const countryCode = input.countryCode ?? 'US';
  // An explicit override can omit the state even for a US validation case.
  const stateCode = 'stateCode' in input ? input.stateCode : countryCode === 'US' ? 'CA' : undefined;
  return {
    email: input.email,
    password: input.password ?? `${randomBytes(16).toString('base64url')}Aa1!`,
    nickname: input.nickname ?? generateNickname(),
    countryCode,
    ...(stateCode !== undefined && { stateCode }),
  };
}
