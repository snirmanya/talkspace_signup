# Talkspace signup architecture

A Playwright spec owns the user journey. Page objects drive the browser, the
mailbox reads deliveries, and verification classes check business rules. The
spec decides when to cross those boundaries. For example, it records the inbox
state **after filling the form and immediately before submitting it**.

See the README for [setup](README.md#setup-and-configuration),
[test coverage](README.md#test-coverage) and [run commands](README.md#how-to-run).

## Architecture overview

The diagram follows one test at runtime. The fixture provides infrastructure.
The spec creates the application objects it needs.

```mermaid
flowchart TD
    F["Test fixtures"] -->|provide dependencies| S["Signup spec"]
    F --> SM["SessionManager"]
    F --> L["TestLogger and ArtifactManager"]
    S --> W["SignupWorkflow"]
    W --> P["Page objects and OTP inputs"]
    S -->|direct actions| P
    P --> B["Playwright page"]
    SM -->|observes| C["Browser contexts"]
    C -->|contain| B
    S -->|checkpoint and wait| M["Mailbox"]
    M --> G["GmailClient"]
    G --> I["Read-only IMAP inbox"]
    S -->|wraps the selected message| E["Email model"]
    S --> V["Business verifications"]
    V -->|read| E
    V --> A["UI and data assertions"]
```

| Responsibility | Where it belongs | Example |
| --- | --- | --- |
| Choose the outcome and order of actions | [Feature specs](tests/signup) | Start a clean login session after signup. |
| Coordinate repeated actions | [Workflows](src/workflows) | Fill the registration form and return the page. |
| Locate and operate controls | [Pages](src/pages) and [components](src/pages/components) | Enter six digits using the controls on each screen. |
| Read external data | [Integrations](src/integrations) | Find a new delivery for one tagged recipient. |
| Interpret a message | [Email models](src/emails) | Extract a code or a labeled link. |
| Check business expectations | [Verifications](src/verifications) | Check the sender, subject, content and link destinations. |
| Supply reusable test services | [Core](src/core) and [fixtures](src/fixtures/test.fixture.ts) | Manage contexts, assertions, logging and cleanup. |

Only specs live under `tests/`. Modules under `src/` never import a spec.
The [Playwright config](playwright.config.ts) selects browser projects and
registers the reporter. Tests import `test`, `expect`, `softExpect` and
`TestTags` as needed from the fixture module.

## Registration and login

[Signup and login](tests/signup/signup_e2e.spec.ts) exercises two independent
browser sessions in one test. The generated credentials stay in test memory.

1. **Prepare registration.** The spec requests a tagged address from the mailbox.
   [createSignupData](src/data/signup-data.factory.ts) generates a nickname and
   password. It defaults to the US and California, omits the default state for
   other countries and preserves explicit overrides for validation cases.
2. **Submit and verify.** [SignupWorkflow](src/workflows/signup.workflow.ts)
   returns a populated [SignupPage](src/pages/signup.page.ts). The spec checks
   the submit button, takes a mailbox checkpoint and submits. It confirms the
   displayed recipient and code fields before reading the signup message.
3. **Check onboarding.** The last signup digit submits the code. The test closes
   the provider introduction and checks that **Start intake** is available.
4. **Prove the user can return.** The spec calls `newSession('login')`, fills the
   same credentials and records a fresh checkpoint before login. It verifies a
   second email, enters its code and clicks **Continue**. The intake screen must
   return with the password field hidden. The test stops before intake begins.

### Page objects and shared controls

[BasePage](src/core/base-page.ts) gives each page a native Playwright `Page`
and a logger scoped to its class and browser context. A page declares its
action keys and calls `this.step(action, title, operation)`. That call reports
one Playwright step and records the action duration. Specs group related
actions under business steps without repeating each page action.

Pages keep locators close to the controls. They use roles, labels and verified
`data-qa` attributes through `getByTestId`. Expected UI copy lives in
[const-data/pages](const-data/pages). The country and state fields open with
`ArrowDown` because the selected label can intercept a pointer click.

[OtpInputs](src/pages/components/otp-inputs.ts) receives the locators from
[EmailVerificationPage](src/pages/email-verification.page.ts) or
[LoginPage](src/pages/login.page.ts). It waits for six visible, editable,
empty fields before typing. Signup can remove the form on the final digit.
Login keeps the fields in place until Continue. After a rejection, the same
component clears remaining digits before the next attempt.

## Fixtures and session isolation

[The fixture module](src/fixtures/test.fixture.ts) uses `test.extend` to
compose test-scoped services. It has no dependency on application pages or
workflows. The [form validation spec](tests/signup/signup_validation.spec.ts)
requests only `page` and `logger`, so it needs no Gmail configuration.

| Resource | Created by | Cleanup |
| --- | --- | --- |
| Primary context and page | Playwright | The fixture finishes diagnostics, then Playwright closes the context. |
| Additional contexts | [SessionManager](src/core/session-manager.ts) via `newSession` | The fixture closes all additional contexts before releasing the primary one. |
| Mailbox | The mailbox fixture, on demand | A `finally` block disconnects the client. An earlier test failure takes precedence over a disconnect error. |
| Logging and attachments | The automatic logger fixture and its [ArtifactManager](src/core/artifact-manager.ts) dependency | The logger closes its file, attaches failure diagnostics and masks Playwright text copies. |

Each additional context uses the same project browser with empty cookies and
origin storage. The manager registers it for cleanup before starting tracing or
opening a page. This also covers a failure during initialization.

Fixed session labels distinguish `login`, `duplicate` and `verification` from
the original `signup` session in one Allure result. For example, the
[existing email test](tests/signup/signup_existing_email.spec.ts) reuses its
own registered address in `duplicate` without carrying over the authenticated
browser state or depending on an account from another test.

## Email integration

### Gmail configuration and authentication

Follow the [Gmail setup guide](README.md#gmail) to create a Google App Password
and configure the root `.env`. [Playwright](playwright.config.ts) loads the file
at startup. When a test requests `mailbox`, the [fixture](src/fixtures/test.fixture.ts)
calls [gmailConfig()](config/gmail.config.ts) to validate the untagged
`GMAIL_USER` and remove spaces from `GMAIL_APP_PASSWORD`. The fixture passes
both values to [GmailClient](src/integrations/gmail/gmail.client.ts).

The client authenticates to `imap.gmail.com` on port 993 over TLS. It uses
the base address for IMAP and generates [tagged addresses](src/integrations/gmail/gmail-address.ts)
for Talkspace. The App Password stays in the mailbox integration. The signup
form receives a separate password from the [test data factory](src/data/signup-data.factory.ts).

### Distinguishing a new delivery

[Mailbox](src/integrations/mailbox.ts) owns polling and delegates inbox operations
to a `MailboxProvider`. The fixture supplies [GmailClient](src/integrations/gmail/gmail.client.ts).
Generating a random 16-character plus tag is local. The first checkpoint opens
the inbox read-only through ImapFlow.

The [resend spec](tests/signup/signup_resend_code.spec.ts) uses this ordering,
with UI checks between the resend and the message lookup omitted here.

```ts
const criteria = { recipient, sender: SignupEmailText.senderAddress };
const resendCheckpoint = await mailbox.createCheckpoint();
await verification.resendCode();
const message = await mailbox.waitForMessage({ ...criteria, checkpoint: resendCheckpoint });
```

The address separates accounts sharing an inbox. The checkpoint separates
successive deliveries for the **same** address.

- The client records the current time, `UIDVALIDITY` and `UIDNEXT - 1` before
  the triggering action. A later message must have a higher UID in the same inbox.
- IMAP narrows candidates by recipient. [Message selection](src/integrations/gmail/message-selection.ts)
  checks the complete address including its tag, the timestamp and any requested
  sender or subject. Gmail timestamps have second precision. A UID resolves ties
  within a second.
- The newest match wins by default. The [Lead email test](tests/signup/signup_lead_email.spec.ts)
  keeps the pre-registration checkpoint and selects the earliest matching Lead
  message. It compares the delivery timestamp with the time **Start intake**
  became available, so a delayed inbox refresh cannot hide an early delivery.
- In the signup and login E2E test, subject validation happens **after** retrieval.
  A changed subject produces an assertion failure. If a different message arrives
  for the same tag first, the email checks can expose that mismatch.

A separate delivery and a changed code are different claims. The resend test
requires a newer UID and a distinct Message-ID. The [previous code test](tests/signup/signup_previous_code.spec.ts)
also requires different codes and checks that the first was rejected before
its natural expiry.

The [expired code test](tests/signup/signup_expired_code.spec.ts) isolates expiry
by using a single delivery. After validating the email, it disconnects from the
mailbox and waits for the [expected code lifetime](const-data/emails/signup.email.ts)
plus five seconds. It checks rejection and Resend availability without requesting
a replacement code.

### Polling and recovery

The normal wait polls every three seconds for up to 120 seconds. After three
misses the client sends IMAP `NOOP` before searching again. After six misses,
or on a transient refresh or metadata failure, the mailbox can reconnect.
Each wait has a shared allowance of three reconnect attempts within its deadline.

A controlled reconnect preserves the checkpoint only if `UIDVALIDITY` still
matches. A normal disconnect invalidates it. Authentication failures, a changed
inbox identity and a failed body fetch stop the operation. Recovery never
resubmits the form, requests another code or restarts the test.

### Parsing and verification

[EmailParser](src/integrations/gmail/email.parser.ts) decodes the selected MIME
message with PostalMime. It extracts plain text, HTML and Gmail's reported
delivery metadata. [BaseEmail](src/emails/base.email.ts) uses [HtmlParser](src/core/html-parser.ts)
to parse HTML with parse5 without executing scripts or loading remote assets.

Template models interpret the content. [SignupEmail](src/emails/signup.email.ts)
looks for one code in the verification section. [LoginEmail](src/emails/login.email.ts)
requires one matching code in both text and HTML. The shared
[email verification class](src/verifications/email.verification.ts) checks
sender identity, reported SPF, DKIM and TLS metadata, subject, content and links
against [template expectations](const-data/emails).

Link validation precedes navigation. For example, the [address change check](src/verifications/address-change-email.verification.ts)
requires the expected Canary verification URL and a nonempty fragment before a
fresh context opens it. Changing `BASE_URL` alone leaves these template
expectations unchanged.

## Assertions and failure handling

The spec decides which checks must succeed before the next action.
[UiAssertions](src/core/assertions/ui-assertions.ts) delegates to Playwright
locator assertions. [DataAssertions](src/core/assertions/data-assertions.ts)
compares values in memory and reports a boolean with a fixed description so
private values stay out of assertion diffs.

| Check | Failure behavior | Reason |
| --- | --- | --- |
| Exact recipient, sender address or usable code | Stop the dependent flow. | The test cannot safely use the message. |
| Independent copy or secondary controls | Record a soft failure and continue. | One run can report several discrepancies. |
| Rejected signup code | Require HTTP 401, the rejection message and editable inputs before correction. | The correction must start from a confirmed rejection. |
| Corrected signup code | Record a failed response check and still inspect the UI. | The report can show both the request outcome and the final screen. |

[SignupCodeVerification](src/verifications/signup-code.verification.ts) combines
the observed signup request with UI assertions. The page listens for the matching
POST before acting and follows that request through completion or failure.
Other browser traffic contributes diagnostic context only.

### Expected failure on Cancel

The [cancellation spec](tests/signup/signup_cancel_email_update.spec.ts) keeps
the original success criteria. It applies Playwright's `test.fail` at runtime
so a failure during registration, delivery or form editing cannot satisfy the
[known issue](README.md#known-issues-and-limitations).

After Cancel closes the form, the original address has up to 30 seconds to
return. If that assertion fails, the test checks for **Invalid Email**, both
addresses absent and all six code inputs hidden. Only that combination with
no prior errors qualifies as XFAIL. The spec rethrows the original assertion.

If the screen recovers, the test continues through the original code and
provider introduction. A clean completion triggers XPASS, which fails the run
and signals that the exception needs review. The marker belongs to this spec
alone. Shared verification helpers retain their usual failure behavior.

## Reporting and capture

[Global setup](config/artifacts.config.ts) reserves a run ID before workers
start. [TestLogger](src/core/logger.ts) writes per-browser JSON lines and keeps
the latest 200 events per component for failure attachments. Session totals
survive buffer rollover. [Browser observers](src/core/browser-events.ts)
record event categories, durations and status codes without request bodies or
raw console text.

[Failure categories](src/core/diagnostics.ts) come from test errors. A completed
search window with no match is an **Email Delivery Timeout**. A mailbox operation
that stalls past the deadline is an **Infrastructure Error**. A failed tracked
request can produce a **Network Error** alongside a **Validation Error** for
the missing screen.

The [provider transition check](src/verifications/provider-transition.verification.ts)
allows 60 seconds after a confirmed address change or accepted replacement code.
Unconfirmed attempts and cancellation use 30 seconds. If the confirmed transition
fails, it captures the screen and network evidence before considering one
[guarded reload](src/pages/provider-introduction.page.ts). Only an eligible
account page with no active verification controls can reload. The original
failure remains even if the introduction appears afterward.

[Recording policy](config/recording.config.ts) resolves trace and video modes
independently. The session manager takes failure screenshots and stops traces
before context closure. Videos finalize afterward. Screenshots are independent
of trace and video settings. [Text masking](src/core/masking.ts) applies to logs
and the [Allure reporter](config/allure-reporter.ts). Original media can contain
private data. Keep reports and recordings private.

## Extending the framework

| Change | Starting point | Preserve |
| --- | --- | --- |
| Add a screen | A page under `src/pages/` extending `BasePage` | Verified locators, fixed action keys and a test-scoped logger. |
| Reuse a business flow | Compose existing pages in `src/workflows/` | Keep submission explicit when a spec needs a checkpoint. |
| Add an email template | A model in `src/emails/`, expectations in `const-data/emails/` and checks in `src/verifications/` | Keep parsing separate from expected outcomes. |
| Replace Gmail | Implement `MailboxProvider` and change the fixture wiring | Review the [message types](src/integrations/gmail/email.model.ts), UID assumptions and Gmail-specific delivery headers. |
| Add a scenario | A spec under `tests/<feature>/` with [shared tags](const-data/test-tags.ts) | Isolated state, explicit assertions and up-to-date [coverage](README.md#test-coverage). |
