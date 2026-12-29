export const SignupPageText = {
  heading: 'Create your account',
  submitButton: 'Create account',
  passwordToggle: /^(see|hide) password$/i,
  countries: {
    US: 'United States',
    GB: 'United Kingdom',
  },
  state: 'California',
  errors: {
    email: 'Please enter an email.',
    password: 'Please enter a password.',
    nickname: 'Please enter a nickname.',
    state: 'Please select a state.',
    nicknameFormat: "Can't contain special characters or spaces.",
    passwordMin: 'Password must be at least 8 characters.',
    passwordMax: 'Password must be less than 81 characters.',
    passwordWeak: "Password not secure enough. Try adding symbols or words, and don't use repeat characters.",
  },
  strength: {
    label: /^Strength:/,
    weak: 'Strength: Weak',
    moderate: 'Strength: So-so',
    strong: 'Strength: Strong',
    veryStrong: 'Strength: Very strong',
  },
} as const;
