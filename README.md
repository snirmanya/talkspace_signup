# Talkspace Signup Automation

Playwright and TypeScript tests for [Talkspace Canary](https://app.canary.talkspace.com/signup/autoswitchpt).
The suite covers registration, email verification and sign-in across Chromium,
Firefox and WebKit. It checks both the messages delivered to a Gmail inbox and
what happens when a user enters a code or follows a verification link.

[Quick start](#quick-start) · [Gmail setup](#gmail) · [Configuration](#setup-and-configuration) · [Run tests](#how-to-run) ·
[Coverage](#test-coverage) · [Allure](#local-allure-report) · [Known issues](#known-issues-and-limitations) · [Architecture](architecture.md)

## Quick start

Use Node.js 22, 24 or 26 with npm. The repository includes a configuration
template, [`.env.example`](.env.example). Git ignores your local `.env` file.
On macOS or Linux, run these commands from the project root to install
dependencies and create `.env` next to `package.json` without overwriting
an existing file.

```bash
npm ci
test -e .env || cp -n .env.example .env
```

Keep the default `BASE_URL` for Canary. You can leave the Gmail settings
unchanged for the checks and form validation test below. Before running
any other test, follow the [Gmail setup guide](#gmail). In `.env`, set
`GMAIL_USER` to the test inbox address without a `+tag` and
`GMAIL_APP_PASSWORD` to the Google App Password without spaces.

Check TypeScript and list the Chromium tests. Neither command requires
a browser installation.

```bash
npm run typecheck
npm run test:chromium -- --list --reporter=list
```

For a first run against Canary, use the form validation spec. It submits an
empty form and checks how the UI handles corrections. It stops before creating
an account and needs no Gmail access.

```bash
npx playwright install chromium
npm run test:chromium -- tests/signup/signup_validation.spec.ts
```

> [!IMPORTANT]
> All other scenarios create accounts and use a [live Gmail inbox](#gmail). Confirm the target
> environment and account limits before running them. A full run can create up
> to **9 accounts per browser** or **27 across all three browsers**.

## Setup and configuration

Create `.env` in the project root, next to `package.json` and
[`playwright.config.ts`](playwright.config.ts). On macOS or Linux, run this
command from the project root. It preserves any existing `.env` file.

```bash
test -e .env || cp -n .env.example .env
```

### Gmail

Use a dedicated Gmail test account. The suite uses a Google App Password to
read verification messages over IMAP. The browser uses separately generated
credentials for Talkspace. No pre-registered Talkspace account is required.

#### Create a Google App Password

1. Sign in to the test inbox's Google account and open
   [Security & sign-in](https://myaccount.google.com/security).
2. Under **How you sign in to Google**, open
   [2-Step Verification](https://myaccount.google.com/signinoptions/two-step-verification)
   and complete setup if it is off.
3. Open [App Passwords](https://myaccount.google.com/apppasswords) in the same
   account. Sign in again if prompted.
4. Enter a descriptive app name such as `Talkspace Signup Automation` and select
   **Create**. Copy the generated 16-character password before closing the dialog.
   Google displays it only once.

#### Configure the local environment

Edit the existing entries in **`talkspace_signup/.env`**. Replace both
placeholders locally. Keep [`.env.example`](.env.example) free of credentials.

```dotenv
BASE_URL=https://app.canary.talkspace.com
GMAIL_USER=<base Gmail address>
GMAIL_APP_PASSWORD=<Google App Password>
```

- Use the full Gmail address without a `+tag`. The framework adds a fresh tag
  for each new account and matches the exact recipient in the shared inbox.
- Paste the App Password without spaces. Never enter your regular Google
  password or a one-time verification code here.
- Keep `BASE_URL` at the application origin. The page objects append
  `/signup/autoswitchpt` and `/login`. The Google links above are for account
  setup only. No TypeScript changes or Google API keys are required.

Playwright loads the file on startup. Shell variables take precedence. The
[mailbox fixture](src/fixtures/test.fixture.ts) reads the settings only for
email tests. The [Gmail client](src/integrations/gmail/gmail.client.ts) connects
to `imap.gmail.com:993` over TLS and opens `INBOX` in read-only mode.
See [email verification](#email-verification) for how it identifies new messages.

#### Troubleshooting Gmail access

- **App Passwords unavailable.** Check that 2-Step Verification is active.
  Account policies, security-key-only verification or Advanced Protection may
  restrict App Passwords. Use an eligible test account. See
  [Google's App Password guide](https://support.google.com/accounts/answer/185833?hl=en).
- **Gmail authentication failed.** Check that both values belong to the same
  account and that shell variables are current. Google revokes App Passwords
  when the account password changes. Generate a replacement if needed and
  revoke unused credentials on the [App Passwords page](https://myaccount.google.com/apppasswords).
- **IMAP connection failed.** Check outbound access to port 993. Personal
  Gmail accounts already have [IMAP enabled](https://support.google.com/mail/answer/7126229?hl=en).
  For a managed mailbox, confirm access with the administrator.

### Runner settings

| Setting | Default | Purpose |
| --- | --- | --- |
| `BASE_URL` | `https://app.canary.talkspace.com` | Application origin. The signup page opens `/signup/autoswitchpt`. |
| `HEADLESS` | `true` | Run without a visible browser window. |
| `SLOW_MO_MS` | Local `100`, CI `0` | Delay browser actions. Set to `0` locally to disable the delay. |
| `WORKERS` / `FULLY_PARALLEL` | `1` / `false` | Control concurrency. |
| `TEST_TIMEOUT_MS` / `ACTION_TIMEOUT_MS` / `EXPECT_TIMEOUT_MS` | `30000` / `30000` / `5000` | Baseline timeouts. Email scenarios set longer test budgets. |
| `TRACE_MODE` / `VIDEO_MODE` | `marked` / `marked` | Control trace and video retention independently. |
| `LOG_LEVEL` | `INFO` | Minimum level for diagnostics. |

See [.env.example](.env.example) for all options and [browser.config.ts](config/browser.config.ts)
for the default browser and viewport. The action delay leaves mailbox polling and
assertion timeouts unchanged.

## How to run

Chromium is the default. To include Firefox and WebKit, install their browser
binaries once with `npx playwright install firefox webkit`.

### Select a scenario

| Goal | Command | Accounts created |
| --- | --- | --- |
| List the complete browser matrix | `npm run test:all -- --list --reporter=list` | None |
| Validate the form across browsers | `npm run test:all -- tests/signup/signup_validation.spec.ts` | None |
| Watch form validation in a visible browser | `npm run test:headed -- tests/signup/signup_validation.spec.ts` | None |
| Check signup and isolated sign-in | `npm run test:chromium -- --grep @sanity` | Up to 1 |
| Verify a resend | `npm run test:chromium -- tests/signup/signup_resend_code.spec.ts` | Up to 1 |

Pass a spec path after `--` to limit a run to one file. The same filter works
with `npm run test:ui` and `npm run test:debug`.

### Run the suite

| Command | Selection |
| --- | --- |
| `npm test` | Default project selection from [browser.config.ts](config/browser.config.ts) |
| `npm run test:chromium`, `npm run test:firefox`, `npm run test:webkit` | One browser |
| `npm run test:chromium -- --grep @regression` | Chromium regression suite, including Sanity |
| `npm run test:all` | All three browser projects |

A full run uses one worker and zero retries by default. Per browser, the suite
can request two resends, sign in twice, repeat a registration and save an email
change. Allow extra time for code expiry (10 minutes and 5 seconds) and Lead
email delivery (up to 6 minutes).

## Test coverage

Every scenario runs independently and carries `@regression`. The `@sanity`
scenario also verifies that a returning user can resume onboarding from a
fresh browser context.

| ID | Scenario | What the test checks |
| --- | --- | --- |
| 01 | [Signup and login](tests/signup/signup_e2e.spec.ts) | Both codes work and a clean login session returns to **Start intake**. |
| 02 | [Form validation](tests/signup/signup_validation.spec.ts) | The form checks 12 email formats, password strength and country-specific state rules. Correcting a field preserves other valid values. |
| 03 | [Existing email](tests/signup/signup_existing_email.spec.ts) | Registering the same tagged address again prompts the user to sign in. The email link opens the login form. |
| 04 | [Resend code](tests/signup/signup_resend_code.spec.ts) | A distinct second message arrives and its code opens the provider introduction. |
| 05 | [Change email](tests/signup/signup_update_email.spec.ts) | The new address receives a verification link that works in a fresh session. |
| 06 | [Incorrect codes](tests/signup/signup_invalid_code.spec.ts) | Signup and login reject incorrect codes and accept the original codes without a resend. |
| 07 | [Expired code](tests/signup/signup_expired_code.spec.ts) | The expired code is rejected and **Resend code** remains available. |
| 08 | [Previous code after resend](tests/signup/signup_previous_code.spec.ts) | The first code is rejected before expiry and the replacement completes verification. |
| 09 | [Cancel email change](tests/signup/signup_cancel_email_update.spec.ts) | Cancel restores the original address and code fields. [Known issue · XFAIL](#known-issues-and-limitations) |
| 10 | [Lead email](tests/signup/signup_lead_email.spec.ts) | The first Lead email arrives within six minutes after **Start intake** becomes available, with the expected content and links. |

### Email field validation

After submitting the empty form, Test 02 alternates six valid and six invalid
[email samples](src/data/signup-validation.ts). Each step checks that the field
retains the full input and that the form shows or clears the expected error.
The form flags a domain without an extension even when the browser accepts its
syntax. The test never submits an address or accesses a mailbox.

### Email verification

Each delivery check uses the exact tagged recipient and an inbox checkpoint
taken before the action that sends the email. A fresh checkpoint on resend
prevents an earlier message from satisfying the wait. Standard polling runs
every three seconds for up to 120 seconds.

The signup and login scenario checks the subject after retrieving the message.
An incorrect subject therefore appears as a content failure. See
[email integration](architecture.md#email-integration) for message selection,
reconnection and parsing.

### Additional test coverage (not implemented)

The ten scenarios above do not include dedicated tests for the following areas.

- **Database Testing** - Check that repeated registration leaves a single account record and that verification updates the correct record.
- **Security Testing** - Review session expiration and the protection of credentials and verification codes in application logs.
- **Performance Testing** - Measure registration response times and verification email delivery times under an agreed workload.
- **Mobile & Responsive Testing** - Check that users can enter a code and reach the verification controls with the on-screen keyboard open in both orientations.
- **Localization Testing** - Check form labels, validation messages and verification emails for each supported language and region.
- **Resilience & Recovery Testing** - Check whether users can resume signup after a connection loss without creating a duplicate account.

## Reporting and diagnostics

### Local Allure report

Playwright writes raw results and attachments to `allure-results/` in the project
root. If you already have results, you can generate the report without running
the tests again. A new test run replaces those results. Listing tests with
`--list` preserves them.

Install Java and Allure CLI 2 separately. From the project root, verify that
both commands are available in your terminal.

```bash
java -version
allure --version
```

#### Generate and open a saved HTML report

```bash
allure generate allure-results --clean -o allure-report
allure open allure-report
```

The first command reads `allure-results/` and builds the HTML report in
`allure-report/`. The `--clean` flag clears the previous **output** directory
before generation and leaves the raw results intact.

The second command starts a local server and opens the report in your browser.
Press `Ctrl+C` in the terminal to stop the server. You can reopen the saved
report later with `allure open allure-report`. Run the generation command again
to include results from a newer test run.

#### Preview the latest results

```bash
npm run test:report
```

This shortcut runs `allure serve allure-results`. It builds a temporary report
and opens it locally, leaving any saved `allure-report/` unchanged. Press
`Ctrl+C` to stop the server.

### Logs and recordings

Browser logs, failure screenshots and retained traces and videos are stored
under `artifacts/<run-id>/`.

With `marked`, only tests tagged `@trace` or `@video` record the corresponding
medium and retain it on unexpected failure. The current specs have neither tag.
Use `TRACE_MODE` and `VIDEO_MODE` for overrides. The other modes are `off`,
`retain-on-failure` and `on`. The configuration rejects `--trace`.

**Keep results private.** Logs and Allure text mask known sensitive values.
Screenshots, traces and videos can contain credentials, codes and session data.

### Investigating a failure

Open the first failing step in Allure and compare it with the diagnostics for
the same browser and session. A single run can report more than one category.

| Category | Where to start |
| --- | --- |
| Infrastructure Error | Check browser startup, mailbox connectivity and the test timeout. |
| Email Delivery Timeout | Review mailbox polling, refresh counts and reasons messages were excluded. |
| Network Error | Check the tracked request outcome and whether a response arrived. |
| Validation Error | Compare the expected screen or email content with the observed result. |

## Known issues and limitations

### Canceling an email change blocks verification

[Cancel email change](tests/signup/signup_cancel_email_update.spec.ts) runs in
every browser. To reproduce the issue, register a user, select **Update email**,
enter a different address in both fields and select **Cancel**.

**Expected behavior**

The original address and six editable code fields return. The original code
completes verification without a resend.

**Observed on Canary**

The form closes, but **Invalid Email** appears in place of the original
address and the six code fields disappear, blocking verification.

**How to read the result**

- **XFAIL** applies only when **Invalid Email** persists, neither address is
  visible, all six inputs are hidden and no earlier check failed. Playwright
  treats it as expected. Allure displays **Passed** with a known-issue description.
- **XPASS** means the full flow succeeded, including verification with the original
  code. Playwright flags this as unexpected. Confirm the fix and remove the
  expected-failure marker.
- Other failures, including mailbox errors and a visible unsaved address, still
  fail the test.

## Project structure

```text
talkspace_signup/
├── config/                   Browser, Gmail, recording and Allure settings
├── const-data/               Expected UI and email text, test tags
├── src/
│   ├── core/                 Sessions, assertions, browser events, logs and artifacts
│   ├── data/                 Synthetic registration and validation data
│   ├── emails/               Models for the different email templates
│   ├── fixtures/             Test-scoped infrastructure and cleanup
│   ├── integrations/         Mailbox polling, Gmail IMAP and message parsing
│   ├── pages/                Page objects and shared controls such as OTP inputs
│   ├── verifications/        Business checks for screens, transitions and emails
│   └── workflows/            Reusable registration steps
├── tests/signup/             One spec per business scenario
└── playwright.config.ts      Projects, execution defaults and reporting
```

See the [architecture guide](architecture.md) for fixture ownership, session
isolation and extension points. [AGENTS.md](AGENTS.md) covers development and
verification conventions.
