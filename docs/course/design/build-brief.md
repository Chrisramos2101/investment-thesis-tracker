Build Investment Thesis Tracker, a full-stack responsive web application, from this brief. Follow the design and make sensible choices wherever the brief is silent.

## 1. System context

Investment Thesis Tracker is A web-based decision-support system that allows individual investors to create, review, and update investment theses, organize supporting research, document assumptions and risks, manage collaborator access, and maintain revision history. It is used by Individual Investors, Investment Analysts, and System Administrators. The system must demonstrate An investor can create, review, and update an investment thesis; add supporting research; document assumptions and risks; grant another user View or Contribute access; enforce thesis-level permissions; and maintain a revision history when thesis information changes.

## 2. Architecture

The system is a modular monolith that consists of 3 modules: User & Access Management, Investment Thesis Management, and Research Management. Create additional helper modules, such as authentication, as needed.

Modules:
- User & Access Management: Manages user accounts, roles, permissions, authentication, and access control. Owns: Users, ThesisPermission. Calls: Investment Thesis Management.
- Investment Thesis Management: Manages investment theses, assumptions, risks, status, and revision history. Owns: InvestmentThesis, Assumption, Risk, ThesisRevision. Calls: User & Access Management.
- Research Management: Manages supporting research evidence and links research to investment theses. Owns: ResearchEvidence. Calls: User & Access Management, Investment Thesis Management.

Architecture rules:
- Create internal API interfaces (in-process APIs) for communication between modules where appropriate. A module must not read another module's tables directly; it calls that module's interface.
- No module is marked as a candidate for a separate microservice. Expose external API endpoints only where listed below.
- Create an OpenAPI spec for the system.
- Use PostgreSQL: one database with one schema per module (schema name is the module name in lowercase).
- External systems: Market Data Provider (Provides optional external market information that can support investment research when the integration is enabled).
- Simulate each external system with a mock that follows the same contract, so the app runs without real credentials.
- External-facing endpoints to implement: GET /theses/{thesisId}; POST /theses/{thesisId}/research.

## 3. Roles

- Individual Investor: Creates, reviews, and updates investment theses; adds supporting research; records assumptions and risks; manages collaborator access; and reviews revision history. Must never: Must not access another investor's thesis unless explicitly granted View or Contribute permission. Must not change another user's role or system-level permissions.
- Investment Analyst: Reviews shared investment theses and contributes supporting research or analysis when granted the required permission. Must never: Must not access theses that have not been shared with them, change thesis ownership, manage system roles, or contribute research without Contribute permission.
- System Administrator: Manages user accounts, roles, permissions, and system access. Must never: Must not modify an investor's thesis reasoning, assumptions, risks, or research as part of normal system administration.

## 4. Data model (PostgreSQL)

Schema `user_access_management` (User & Access Management module):
- Users: UserID (PK), Username, Email, DisplayName, PasswordHash, Role, DateJoined
- ThesisPermission: PermissionID (PK), CollaboratorUserID (FK), ThesisID (FK), AccessLevel, GrantedAt, RevokedAt

Schema `investment_thesis_management` (Investment Thesis Management module):
- InvestmentThesis: ThesisID (PK), OwnerUserID (FK), Title, InvestmentName, Reasoning, Status, CreatedAt, UpdatedAt
- Assumption: AssumptionID (PK), ThesisID (FK), Description, Status, CreatedAt, UpdatedAt
- Risk: RiskID (PK), ThesisID (FK), Description, Severity, Mitigation, CreatedAt, UpdatedAt
- ThesisRevision: RevisionID (PK), ThesisID (FK), ChangedByUserID (FK), ChangeSummary, ChangedAt

Schema `research_management` (Research Management module):
- ResearchEvidence: EvidenceID (PK), ThesisID (FK), AddedByUserID (FK), SourceType, Title, SourceURL, Summary, DateAdded

Foreign keys may be missing from the list above. Infer relationships from the attribute names and the flows, and add the keys you need.

Seed the database so that every flow below can be demonstrated end to end, including the exception paths:
- One demo account for each role (Individual Investor, Investment Analyst, System Administrator) with a simple documented demo password, plus a visible role switcher for demos.
- 3 demo user accounts: 1 Individual Investor, 1 Investment Analyst, and 1 System Administrator
- 3 investment theses owned by the Individual Investor: 2 active theses and 1 under-review thesis
- 2 thesis permission records: the Investment Analyst has View access to one thesis and Contribute access to another thesis
- 5 research evidence records linked across the demo theses, including at least one source with a URL and one without a URL
- 4 assumptions linked to the demo theses, with a mix of active and revised assumption statuses
- 4 risks linked to the demo theses, using different severity levels and mitigation descriptions
- 3 thesis revision records showing changes made to thesis reasoning or status over time
- For flow 1 (Create and maintain an investment thesis): At least one existing thesis with assumptions, risks, and revision history so the review and update portion of the flow can be demonstrated.
- For flow 2 (Share a thesis and contribute research): One demo thesis owned by the Individual Investor, one Investment Analyst account, one View permission record, one Contribute permission record, and existing research so both permitted and denied access behavior can be demonstrated.

## 5. User flows

These flows are the minimum the system must demonstrate end to end. Implement any additional flows needed for a working system, for example sign-in and creating or editing the records the flows depend on.

### Flow 1: Create and maintain an investment thesis

Roles involved: Individual Investor, System. This flow is the process modeled in the as-is BPMN.

Happy path:
1. Individual Investor: Opens the investment thesis form and enters the investment name, title, reasoning, status, assumptions, and risks.
2. System: Validates that the required thesis information is complete.
3. System: Saves the investment thesis, assumptions, and risks and records the investor as the thesis owner.
4. Individual Investor: Opens an existing thesis and reviews its reasoning, assumptions, risks, and status.
5. Individual Investor: Updates the thesis reasoning, assumptions, risks, or status.
6. System: Validates and saves the changes and creates a ThesisRevision record showing who made the change, what changed, and when.

Exception: Required thesis information is missing (after step 2):
1. System: Displays which required thesis information is missing and does not save the thesis.
2. Individual Investor: Corrects or completes the missing information.
3. System: Revalidates the information and saves the thesis when all required fields are complete.

Visibility rules: The thesis owner can view and update the thesis. Other users can only view or contribute to the thesis when the owner has granted the required permission.

### Flow 2: Share a thesis and contribute research

Roles involved: Individual Investor, System, Investment Analyst.

Happy path:
1. Individual Investor: Opens a thesis and selects an Investment Analyst to receive Contribute access.
2. System: Creates or updates the ThesisPermission record and records the access level and granted time.
3. Investment Analyst: Opens the shared thesis and reviews the thesis information and existing research.
4. System: Checks the analyst's permission for the specific thesis and confirms that Contribute access is active.
5. Investment Analyst: Adds supporting research with a source type, title, optional source URL, and summary.
6. System: Validates the research entry, assigns the analyst as the contributor, saves the ResearchEvidence record, and records the date added.
7. Individual Investor: Reviews the research contributed by the analyst within the thesis.

Exception: Analyst does not have Contribute permission (after step 4):
1. System: Denies the research contribution and does not save the research entry.
2. System: Displays that Contribute permission is required for the selected thesis.
3. Investment Analyst: Returns to the thesis without being able to add or modify research.

Visibility rules: The thesis owner can manage access. An analyst with View permission may read the shared thesis and research but cannot add or modify research. An analyst with Contribute permission may view the thesis and add supporting research. Users without an active permission cannot access the thesis.

## 6. Security and access requirements

- Require sign-in. Deny access by default, and enforce role-based access on the server (in the API and data layer), not only in the UI.
- Check authorization on every record: a user may only read or change records they are entitled to, even if they guess another record's ID.
- Return only the fields a role is allowed to see (field-level filtering). Never serialize whole database rows.
- Keep Restricted fields out of list endpoints, search results, logs, and error messages, and log every read of a Restricted field.
- Validate all input on the server, hash passwords, and never expose secrets or stack traces to the client.

Field-level access rules (read and write by role; a role not listed has no access):
- Users: Username, Email, DisplayName [Confidential]. Read: Individual Investor (own account only); System Administrator. Write: Individual Investor (own profile only); System Administrator.
- Users: PasswordHash [Restricted]. Read: System Administrator. Write: System Administrator.
- Users: Role [Internal]. Read: Individual Investor (own role only); System Administrator. Write: System Administrator.
- Users: DateJoined [Internal]. Read: Individual Investor (own account only); System Administrator. Write: System automatically when the account is created.
- InvestmentThesis: OwnerUserID, Title, InvestmentName, Reasoning [Confidential]. Read: Individual Investor (owner); Investment Analyst with View or Contribute permission. Write: Individual Investor (owner); Investment Analyst with Contribute permission.
- InvestmentThesis: Status [Internal]. Read: Individual Investor (owner); Investment Analyst with View or Contribute permission. Write: Individual Investor (owner).
- ThesisPermission: CollaboratorUserID, AccessLevel [Confidential]. Read: Individual Investor (thesis owner); affected Investment Analyst; System Administrator. Write: Individual Investor (thesis owner); System Administrator.
- ThesisPermission: GrantedAt, RevokedAt [Internal]. Read: Individual Investor (thesis owner); System Administrator. Write: System automatically when permissions are granted or revoked when permissions are granted or revoked.
- ResearchEvidence: AddedByUserID, SourceType, Title, SourceURL, Summary [Confidential]. Read: Individual Investor (thesis owner); Investment Analyst with View or Contribute permission. Write: Individual Investor (thesis owner); Investment Analyst with Contribute permission.
- Assumption: Description, Status [Confidential]. Read: Individual Investor (thesis owner); Investment Analyst with View or Contribute permission. Write: Individual Investor (thesis owner); Investment Analyst with Contribute permission.
- Risk: Description, Severity, Mitigation [Confidential]. Read: Individual Investor (thesis owner); Investment Analyst with View or Contribute permission. Write: Individual Investor (thesis owner); Investment Analyst with Contribute permission.
- ResearchEvidence: DateAdded [Internal]. Read: Individual Investor (thesis owner); Investment Analyst with View or Contribute permission. Write: System automatically when research is added.
- ThesisRevision: ChangedByUserID, ChangeSummary, ChangedAt [Confidential]. Read: Individual Investor (thesis owner); Investment Analyst when authorized to view the thesis. Write: System automatically when a thesis change is saved.

Risk mitigations to implement:
- API1 Broken object level authorization (High): Before returning a thesis or allowing research to be added, verify that the authenticated user owns the thesisId or has an active ThesisPermission for that thesis with the required access level. GET /theses/{thesisId} requires view permission, while POST /theses/{thesisId}/research requires contribute permission. Deny the request if the permission check fails and log unauthorized access attempts.
- API2 Broken authentication (High): Require authentication for both endpoints and validate the user's session or access token on every request. Reject expired or invalid credentials before any thesis or research data is returned. Re-check the user's current role and permissions after access changes so revoked users cannot continue using an old session.
- API3 Broken object property level authorization (High): Only allow approved research fields to be submitted to POST /theses/{thesisId}/research. Do not allow the contributor to set protected fields such as ownerId, contributorId, permission level, or other system-managed values. The system should assign the authenticated contributor automatically and reject unknown or unauthorized fields before saving the research.
- API5 Broken function level authorization (High): Before allowing POST /theses/{thesisId}/research, verify that the authenticated user has contribute permission for that specific thesis. View-only users may read authorized thesis information but must not be allowed to add or modify research. Deny the request if the required permission is missing.
- API4 Unrestricted resource consumption (Medium): Add rate limiting to both endpoints and reject requests that exceed the allowed request rate. Limit the size of research submissions to POST /theses/{thesisId}/research and reject oversized loads before processing. Monitor repeated requests so one user cannot overwhelm the application or create unnecessary usage.
- API6 Unrestricted access to sensitive business flows (Medium): Require authentication and permission checks for both endpoints, then add rate limits to prevent repeated automated access or submissions. Monitor unusual request patterns, such as repeated thesis requests or large numbers of research submissions in a short period, and temporarily block or slow requests when abuse is detected.
- API8 Security misconfiguration (Medium): Configure the security settings for both endpoints. Disable debug mode, return generic error messages that do not expose internal details, allow only required HTTP methods, restrict CORS to approved origins, and enable standard security headers.
- API10 Unsafe consumption of APIs (Medium): Validate all data received from the Market Data Provider before using or displaying it. Check that responses match the expected format and data types, reject unexpected values, and handle provider errors without passing untrusted data directly into the application.
- API9 Improper inventory management (Low): Maintain one documented list of approved production API endpoints and remove or disable any test, debug, deprecated, or undocumented routes before release. Any future API version changes should be documented, and old endpoints should be retired when they are no longer supported.

Retention and deletion (implement as scheduled jobs or on-trigger deletion):
- Users: Delete 1 year after the user account is closed, unless the information is needed for an active dispute or security investigation. (automated deletion on trigger).
- InvestmentThesis: Delete 1 year after the user account is closed, unless the thesis is retained for an active dispute or legal requirement. (automated deletion on trigger).
- ThesisPermission: Delete 1 year after the related thesis is deleted or the user account is closed, unless needed for an active access dispute or security investigation. (automated deletion on trigger).
- ResearchEvidence / Assumption / Risk: Delete 1 year after the related thesis is deleted or the user's account is closed, unless retained for an active dispute or legal requirement. (automated deletion on trigger).
- ThesisRevision: Delete 1 year after the related thesis is deleted or the user's account is closed, unless needed for an active dispute or security investigation. (anonymization).

Implement rate limiting and request-size limits, disable debug mode, use generic error messages, restrict CORS and HTTP methods, enable standard security headers, and keep only documented production endpoints enabled. PasswordHash is Restricted data and must never be displayed to any human user, including the System Administrator. It may only be processed by the authentication system and may only be updated when a password is created or changed. No administrator may directly view or edit the stored hash.

## 7. User interface

Derive the screens you need from the flows above and design them yourself. Apply Nielsen's usability heuristics. Use the users' own vocabulary in labels, not table or field names.
