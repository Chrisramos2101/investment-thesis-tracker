# Investment Thesis Tracker

A research journal for recording an investment case, testing assumptions and tracking how the reasoning changes over time.

**DePaul University · MIS 360 Finance team**  
The original application was a group project. Cristian Ramos maintains this portfolio edition. See [team credits and project history](Portfolio/CREDITS.md).

## Try the three roles locally

On Windows, start Docker Desktop in Linux container mode, install Node.js 24 and run **Start.cmd** from a clean checkout. Press Enter at both optional setup prompts to explore without service credentials. Open [the local preview](http://127.0.0.1:5181) and select **Try the demo**.

| Role | Try this |
| --- | --- |
| Individual investor | Open a thesis, review its assumptions and record a risk. |
| Investment analyst | Compare a read-only thesis with one that allows research contributions. |
| System administrator | Review access for the five sample accounts and restore the demo state. |

A demo session expires after 20 minutes. Use fictional data. Run **Stop.cmd** to stop the preview. See [Windows setup and backup notes](START-HERE.txt).

## How it works

- React and TypeScript render the journal. Express checks account roles and thesis permissions on the server.
- PostgreSQL stores private test records in a local Docker volume. Demo resets operate on temporary tables specific to each visitor.
- Optional Clerk development credentials enable sign-in. Optional Alpha Vantage access provides unadjusted daily closes. The app shows the observation date and withholds unavailable quotes.
- The portfolio edition adds isolated visitor sessions, a Windows launcher, personal ticker tracking, request limits and an eight-table startup recovery check.

## Verification

The [GitHub workflow](.github/workflows/verify.yml) checks the source manifest, builds the Docker image, runs tests against disposable PostgreSQL and checks demo login, permissions and logout. The Phase 1 Windows run passed 64 automated tests. Provider tests use offline fixtures.

To run the build and tests locally from the repository root, use `docker build --progress=plain -t tracker Portfolio`. The Windows launcher expects an unchanged release. After intentional source edits, review and stage changes before regenerating the manifest with `node refresh-manifest.cjs`.

Keep credentials, personal data and backups outside the repository. The preview is intended for local testing.
