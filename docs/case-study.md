# From scattered research to a reviewable decision

[Project overview](../README.md) · [System design](architecture.md)

An investor keeps a spreadsheet of positions, a browser folder of filings and a note explaining why each company looked promising. At review time, the latest price is easy to find. The assumption behind the original decision is buried, and a collaborator’s edits can blur who made the call.

## How the process changes

| Stage | Earlier workflow | Thesis Tracker |
| --- | --- | --- |
| Record | Write a rationale in a separate note | Save the case, assumptions, risk severity and what to monitor together |
| Investigate | Exchange links in messages | Attach evidence to a specific thesis with a source type and summary |
| Collaborate | Share an editable document | Choose View or Contribute for each collaborator and thesis |
| Revisit | Reconstruct changes from memory | Compare the current case with its revision history and update the status |

## A requirement you can test

As an investor, I want an analyst to challenge my reasoning while I retain control of the investment case.

| Scenario | Expected result | Evidence |
| --- | --- | --- |
| Theo opens a View-only thesis | He can read the thesis but cannot add evidence | [Permission tests](../Portfolio/artifacts/api-server/src/routes/thesis-permissions.integration.test.ts) |
| Clara grants Contribute | Theo can submit a research note. Only Clara can edit the risk and status | [Research route](../Portfolio/artifacts/api-server/src/routes/research.ts) |
| Clara revokes access | Subsequent requests for the thesis are denied | [Permission tests](../Portfolio/artifacts/api-server/src/routes/thesis-permissions.integration.test.ts) |
| Morgan manages accounts | Administrator status alone gives no right to read Clara’s private work | [Access rules](../Portfolio/artifacts/api-server/src/lib/user-access.ts) |
| A visitor resets a demo | Other visitors retain their own session data | [Two-browser test](../Portfolio/qa/visitors.test.mjs) |

## Example review

Suppose the ServiceNow case depends on customers expanding their use of automated workflows. Theo finds a filing that reports more customers but says little about usage among existing customers. He records that distinction in a research note. Clara can move the thesis to Under Review and specify what evidence would resolve the question.

The important design choice is that **adding evidence and changing a decision are separate actions**. One can be delegated without giving away the other.

## Evaluation

The Windows validation run passed 64 automated tests. The recovery check compared all eight application tables after a temporary restore. These checks establish functional behavior. To evaluate business value, a future usability study could measure time to locate the original assumption and the proportion of reviews supported by a source.

[Explore the team’s original requirements, diagrams and presentation](course/README.md)
