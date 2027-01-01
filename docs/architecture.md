# Portfolio architecture

[Overview](../README.md) · [Business case](case-study.md)

The local application is a modular monolith. A single Express server serves the React client and routes requests to the appropriate workspace. The diagram describes the running portfolio edition. The classroom design considered a future event bus. Research writes currently run synchronously.

```mermaid
flowchart TD
    UI["React and TypeScript"] --> API["Express API"]
    API --> V["Demo session"]
    API --> A["Private test account"]
    A --> C["Clerk development instance"]
    V --> T["PostgreSQL temporary tables"]
    A --> P["PostgreSQL persistent schemas"]
    API --> M["Market history cache"]
    M -->|Optional daily prices| AV["Alpha Vantage"]
```

## Data ownership

| PostgreSQL schema | Tables | Responsibility |
| --- | --- | --- |
| user_access_management | users, thesis_permissions, admin_user_audit_events | Account status, sharing and audit history |
| investment_thesis_management | investment_theses, assumptions, risks, thesis_revisions | Owner decisions and revision history |
| research_management | research_evidence | Sources and attributed notes |

[Database definitions](../Portfolio/lib/db/drizzle/0000_initial.sql) · [Server routing](../Portfolio/artifacts/api-server/src/portfolio.ts)

## Operational decisions

- **Visitor isolation.** Each active demo session gets its own PostgreSQL connection and temporary tables. This simplifies reset and limits the local server to eight simultaneous demo sessions.
- **Account access.** The separate account router uses Clerk development credentials. The server checks the active user and thesis-level permissions before returning protected records.
- **Market data.** Both workspaces share cached public price series. A six-hour success cache and a local limit of 20 upstream attempts per rolling day conserve requests. If prices cannot be supplied, the API withholds them. The trade-off is that a newly published close may take time to appear.
- **Recovery.** On a cold start the launcher checks a snapshot against a disposable restore, then saves a Windows user-protected backup. Changes since the last startup enter the next snapshot. This is a local safeguard with no off-device replication.

## Verification

[Windows setup and backup guide](../tools/START-HERE.txt) · [Launcher and maintenance scripts](../tools/)

From the repository root run `docker build --progress=plain -t tracker Portfolio`. The build checks TypeScript, bundles the app and runs tests with disposable PostgreSQL and offline provider responses.

[First successful GitHub Actions run](https://github.com/Chrisramos2101/investment-thesis-tracker/actions/runs/53212910918) · [Test runner](../Portfolio/qa/check.mjs) · [Recovery and quota tests](../Portfolio/qa/phase1.test.mjs)

The Windows launcher verifies the contents of the Portfolio directory. After intentional source changes, review and stage the files and run `node tools/refresh-manifest.cjs`. Documentation in the repository root or docs directory is outside that manifest.
