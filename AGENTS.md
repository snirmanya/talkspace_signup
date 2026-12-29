# Project Instructions

## Project Context

Maintain the Playwright framework and signup suite for [Talkspace Canary](https://app.canary.talkspace.com/signup/autoswitchpt).
Cover registration, email verification, recovery and sign-in with independent
business scenarios. Communicate in Hebrew. Write code, identifiers, comments
and project documentation in English.

## Before Starting Work

- Read [README.md](README.md) for setup, coverage and known issues, then
  [architecture.md](architecture.md) for design decisions and resource ownership.
- Check the relevant specs, source, package scripts and configuration against
  the documentation. Flag discrepancies and verify assumptions before editing.
- Stay within the approved phase. Pause for review at phase boundaries.
  Historical prompts and past runs do not authorize new live actions.
- Work locally. Defer Git operations and publishing until explicitly requested.

## Technology Stack

- Use npm, Node.js 22, 24 or 26, Playwright Test and strict TypeScript with
  ESM and NodeNext. Use relative `.js` imports, type-only imports where applicable
  and explicit types in place of `any`.
- Prefer built-ins. Explain the need for each new dependency and obtain approval
  before adding it. Pin versions and keep `package-lock.json` synchronized.

## Engineering Principles

- Apply OOP, SOLID, DRY and KISS through focused classes and clear ownership.
  Use composition for collaborating objects and inheritance for shared behavior.
- Extract helpers for demonstrated reuse. Keep small types near their consumers.
  Avoid speculative layers and wrappers around native Playwright operations.
- Before changing an architectural boundary, explain the problem, the trade-offs
  and the impact on existing callers using an example from the code.

## Architecture Guidelines

- Keep only specs in `tests/<feature>/`. Modules under `src/` must never import tests.
- Keep application-independent tooling in `src/core/`. Compose test-scoped
  services with `test.extend` in [test.fixture.ts](src/fixtures/test.fixture.ts).
  Keep fixtures independent of application pages and workflows.
- Create page objects in specs or reusable workflows using the native page and
  test logger. Model observed screens in `src/pages/` and repeated controls in
  `src/pages/components/`.
- Compose repeated business actions in `src/workflows/`. Keep
  `SignupWorkflow.prepareRegistration()` separate from submission so the caller
  can check the form and capture the mailbox boundary at the right time.

## Playwright Best Practices

- Import `test`, `expect`, `softExpect` and `TestTags` as needed from the fixture module.
- Extend [BasePage](src/core/base-page.ts). Use the inherited page and scoped
  logger. Keep locators and meaningful UI actions inside the page object.
- Prefer stable roles, labels and verified `data-qa` hooks through `getByTestId`.
  Use auto-waiting and web-first assertions. Avoid generated selectors, forced
  clicks, `networkidle` and fixed sleeps for readiness.
- Verify browser-specific behavior in Chromium, Firefox and WebKit within the
  authorized scope. Investigate differences before changing timeouts.

## Test Design and Coverage

- Plan around business risk. Review proposed scenarios and overlap in chat
  before implementation. Each test must run independently and have a clear outcome.
- Maintain exactly ten collected Chromium cases across registration and email
  verification. Each parameterized case and browser project counts separately.
- Define tags in [test-tags.ts](const-data/test-tags.ts). Apply `TestTags.REGRESSION`
  to every scenario and add `TestTags.SANITY` to the critical subset.

## Assertion Strategy

- Specs choose business outcomes. Put reusable business checks in
  `src/verifications/`, generic checks in `src/core/assertions/` and expected
  UI and email copy in `const-data/`.
- Use hard assertions for prerequisites such as a matching recipient or an
  actionable control. Use soft assertions for independent checks such as email
  copy, where collecting several discrepancies helps diagnosis.
- Check for redundant assertions and false positives. For example, a successful
  verification response alone cannot establish that onboarding opened.
- Keep the [Cancel XFAIL](architecture.md#expected-failure-on-cancel) specific to
  the documented screen state. Preserve unrelated failures and the original
  success criteria. Investigate an unexpected pass before retiring the marker.

## Test Data and Email Integration

- Build typed synthetic data in `src/data/` with explicit overrides. Generate a
  unique tagged address per new account. Reuse it only within the same scenario.
- Keep provider access in `src/integrations/`, template parsing in `src/emails/`
  and bounded polling in [Mailbox](src/integrations/mailbox.ts). Keep UI code
  independent of IMAP.
- Take a fresh time and UID checkpoint immediately before each action that
  triggers a new verification email, including resends. Match the exact tagged
  recipient. In `signup_e2e`, validate the subject after message selection so
  an incorrect subject produces a content failure.

## Session and Resource Management

- Preserve Playwright's native isolation. Use `newSession` for a clean browser
  context in the same test. Give each session a unique fixed label.
- Register resources for cleanup before later initialization can fail.
  Close additional contexts and disconnect the mailbox even on failure.
  Leave primary context closure to Playwright and preserve the original error.

## Logging and Reporting

- Use Allure for reporting. Group business actions with `test.step`. Report each
  page action once through `this.step` with a fixed action key and a safe title.
- Keep logs and attachments distinct by run, browser, test and session. Verify
  successful and failing paths when changing artifact handling.
- Keep `TRACE_MODE` and `VIDEO_MODE` at `marked` by default. Never use `--trace`.
  Stop traces before closing contexts and finalize videos after closure.
- A normal run replaces `allure-results/`. Use `npm run test:report` to view
  existing results or [generate a local HTML report](README.md#local-allure-report).

## Security and Privacy

- Never read local secrets. Keep credentials, personal data, verification links
  and codes out of metadata. Mask sensitive values in logs and Allure text.
  Keep reports, traces, screenshots and videos private.
- Exploration permits synthetic field edits and submission of a completely
  empty form only. Observe network metadata passively. Do not intercept or
  replay requests or perform security or load testing.
- Obtain explicit approval for account and email actions, including the mailbox,
  browsers and limits. A full run can create nine accounts per browser, or 27
  across all three. Each browser can also trigger a duplicate registration,
  two resends, two sign-ins, a saved email change, a cancellation, link visits
  and incorrect, expired or superseded code submissions.

## Code Review and Verification

Review responsibilities, dependency direction, naming, duplication, type safety
and teardown. Verify generated code against observed behavior. Start with these
checks, which do not execute test bodies.

```bash
npm run typecheck
npm run test:chromium -- --list --reporter=list
npm run test:all -- --list --reporter=list
```

- Expect ten Chromium cases and 30 entries across the three browser projects.
  Use the explicit Chromium command even if the local default changes.
- For an authorized UI-only run, use
  `npm run test:all -- tests/signup/signup_validation.spec.ts`.
  Within approved limits, run affected cases individually and together without retries.
- Investigate failures using available evidence. Distinguish automation defects,
  product behavior, environment problems and incorrect assumptions. Leave the
  cause open when the evidence is inconclusive.
- Never weaken assertions, change expected outcomes or skip tests solely to
  obtain a passing run. Report what ran, passed, failed or remains unverified.
  Distinguish static checks, simulations and live results.

## Documentation Maintenance

- Update the relevant document after meaningful changes. Keep setup, execution,
  coverage and known issues in the README, design decisions in the architecture
  guide and working rules here. Limit project documentation to these three files.
- Keep prompts and reflection separate from project documentation. Preserve
  original wording except for privacy redactions. Label summaries and missing
  history. Never invent prompts or results.
- In chat, distinguish observations, owner reports, hypotheses and recommendations.
  Summarize verification, blockers and next steps.
