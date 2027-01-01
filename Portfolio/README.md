# Thesis Tracker Classic

Local preview of the MIS 360 team investment research journal. See [team credits](CREDITS.md).
The Windows instructions are in START-HERE.txt beside the Portfolio folder.

The React client and Express API share one loopback origin. The original Clerk forms
support development accounts. The separate three-role demo uses temporary PostgreSQL
tables per visitor. Demo access is disabled in the account bundle. A market quote or
history request that would have returned simulated values returns HTTP 503 instead.

The Docker build runs qa/build.mjs and qa/check.mjs. The latter uses a disposable
database and offline provider fixtures. The launcher runs qa/smoke.mjs against
the local preview after startup. This package is for local use only.
