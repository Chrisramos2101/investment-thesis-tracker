# Investment Thesis Tracker

**What would change your mind about an investment?** Thesis Tracker gives investors a place to record their reasoning, invite an analyst to challenge it and revisit the decision as evidence changes.

[Product walkthrough](docs/walkthrough.md) · [Business case](docs/case-study.md) · [MIS 360 portfolio](docs/course/README.md) · [Team presentation](docs/course/presentation.pptx?raw=true) · [Architecture](docs/architecture.md)

![Investor dashboard with three theses and simulated daily closes for MSFT, CRM and NOW](docs/images/investor.png)

*The walkthrough uses fictional accounts and simulated prices. The application supports optional Alpha Vantage daily closing prices.*

## One decision, three roles

Clara expects customers to expand their use of ServiceNow. Theo finds evidence that its customer count has grown. Does that mean existing customers are using more of the product?

| Role | What happens next |
| --- | --- |
| [Individual investor](docs/walkthrough.md#investor) | Clara records the assumption, identifies what could disprove it and grants Theo access to this thesis. |
| [Investment analyst](docs/walkthrough.md#analyst) | Theo attaches the evidence and explains why customer growth alone leaves the question open. Clara retains control of the decision. |
| [System administrator](docs/walkthrough.md#administrator) | Morgan manages workspace accounts. The role alone gives Morgan no access to Clara’s private research. |

[See the 100-day chart](docs/walkthrough.md#market-history) · [Trace a requirement to its test](docs/case-study.md#a-requirement-you-can-test)

## Team and portfolio edition

**DePaul University · MIS 360** — Sami Paya, Bilal Sudhir, Cristian Ramos and Ammar Khwaja developed the original project. The [course archive](docs/course/originals/) includes the stakeholder analysis, 14 user stories, process models, data design, C4 diagrams, security review and presentation.

**Cristian Ramos** maintains this edition. His follow-up work includes isolated demo sessions, thesis-specific tickers, market data request limits and database recovery checks. [Project credits](Portfolio/CREDITS.md)

React · TypeScript · Express · PostgreSQL · Docker · [GitHub Actions](https://github.com/Chrisramos2101/investment-thesis-tracker/actions/workflows/verify.yml)
