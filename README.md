# Investment Thesis Tracker

[![Verify Thesis Tracker](https://github.com/Chrisramos2101/investment-thesis-tracker/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/Chrisramos2101/investment-thesis-tracker/actions/workflows/verify.yml)

**DePaul University · MIS 360 Finance team** · Portfolio edition maintained by Cristian Ramos

An investor remembers buying a stock six months ago. Can they still explain **what they expected, what could prove them wrong, and which evidence changed their mind**?

Thesis Tracker keeps the original case, assumptions, risks, sources and revisions in one record. Investors can ask an analyst to add evidence while keeping control of the decision.

[Explore the three roles](#one-case-three-roles) · [Read the business case](docs/case-study.md) · [See the architecture](docs/architecture.md) · [Course portfolio](docs/course/README.md) · [Run locally](#run-locally)

![Clara’s investor dashboard with two active theses and one under review](docs/images/investor.png)

*The local demo uses fictional accounts. These screenshots show the app without a market data key, so prices are unavailable.*

## One case, three roles

**1. Individual investor** · Clara opens the ServiceNow thesis. She records an assumption about workflow automation, identifies a risk and gives Theo permission to add evidence. She keeps the right to revise the case, change its status and revoke access.

**2. Investment analyst** · Theo can read the Salesforce and Microsoft cases. On ServiceNow, the **Contribute** permission also lets him attach research. He can explain why a filing challenges Clara’s assumption without rewriting it.

![Theo’s dashboard showing View on two theses and Contribute on ServiceNow](docs/images/analyst.png)

**3. System administrator** · Morgan manages account roles and workspace access. That authority alone grants no access to private theses. In the demo, three fixed personas and two editable sample accounts let visitors explore the distinction.

![Morgan’s People and access screen showing the five demo accounts](docs/images/admin.png)

## From the classroom to the portfolio

**Original team** · Sami Paya, Bilal Sudhir, Cristian Ramos and Ammar Khwaja

The team developed the investment journal, research workflow, access model and market integration for MIS 360. The course work included stakeholder analysis, process models, architecture, privacy analysis and a final presentation.

[Explore the team’s 14 user stories and process diagrams](docs/course/README.md) · [Download the final presentation](docs/course/presentation.pptx?raw=true)

**Portfolio work** · I maintain this edition with isolated visitor sessions, a Windows launcher, thesis-specific ticker tracking, request limits and an eight-table recovery check. [Team credits and development acknowledgments](Portfolio/CREDITS.md)

## Run locally

1. On Windows, install Node.js 24 and start Docker Desktop in Linux container mode.
2. Extract a clean copy of the repository and run **Start.cmd**. The first build downloads dependencies and runs the tests.
3. For a first run without credentials, press Enter at both optional setup prompts. Open [the local preview](http://127.0.0.1:5181) and select **Try the demo**.
4. Switch roles to follow the case above. Demo sessions last up to 20 minutes. Use fictional data. Run **Stop.cmd** to stop the preview.

[Windows configuration and encrypted backup guide](START-HERE.txt) · [Build and verification](docs/architecture.md#verification)

## Implementation and scope

React and TypeScript provide the interface. Express enforces permissions. PostgreSQL stores private test records separately from temporary visitor tables. Clerk development accounts and Alpha Vantage daily closes are optional local integrations.

Prices are unadjusted historical observations. The journal supports research and review. It offers no trading, price predictions or personalized financial advice.
