# A research review in Thesis Tracker

[Overview](../README.md) · [Decision workflow](case-study.md) · [System design](architecture.md)

These screenshots follow fictional users in the portfolio app. The market panels use simulated daily observations supplied to the browser for this walkthrough.

## Investor

Clara opens the ServiceNow thesis. The original reasoning, collaborators and revision history appear together, so she can see who has access and when the case changed.

![ServiceNow thesis with reasoning, collaborators and revision history](images/detail.png)

### Test the assumption

Clara records the assumptions behind the case. Each risk pairs a severity with something she can monitor. A reviewer can return to those specific conditions at the next earnings report.

![Assumptions, risks, severity and monitoring notes](images/risks.png)

### Choose what to share

Clara can grant View or Contribute on this case. Changing an analyst’s access leaves ownership with Clara.

![Investor managing sharing permissions on the ServiceNow case](images/share.png)

## Analyst

Theo sees different permissions for different companies. He can read Microsoft and Salesforce and contribute research on ServiceNow.

![Analyst dashboard with View and Contribute permissions and three simulated quotes](images/analyst.png)

Theo drafts a note asking for renewal and usage data. He can add that research while the investor controls the thesis, risks, status and sharing settings.

![Analyst drafting an evidence note about adoption and renewals](images/research.png)

## Market history

The dashboard and the history chart show the same closing price for NOW. The daily percentage compares the last two closes. The chart gives context for the review, while the evidence addresses the business question.

![ServiceNow chart showing 100 simulated daily observations and the latest close](images/history.png)

The portfolio app requests unadjusted daily closes when Alpha Vantage is configured. It withholds unavailable prices. The simulated series in these images is a demonstration fixture and does not represent actual returns.

## Administrator

Morgan can change the role or workspace access of the editable sample accounts. Three fixed personas keep the demonstration repeatable. Thesis owners manage sharing separately.

![Administrator reviewing five fictional accounts in People and access](images/admin.png)

[Explore the team’s process diagrams](course/README.md#process-redesign) · [Return to the overview](../README.md)
