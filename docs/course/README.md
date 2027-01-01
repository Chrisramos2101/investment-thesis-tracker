# MIS 360 · From requirements to a working journal

[Project overview](../../README.md) · [Business case](../case-study.md) · [Current architecture](../architecture.md) · [Final presentation](presentation.pptx?raw=true)

**DePaul University · Group 7**  
Sami Paya, Bilal Sudhir, Cristian Ramos and Ammar Khwaja

How can an analyst challenge a decision while the investor keeps control of it? The team split sharing into two permissions. **View** lets the analyst read one case. **Contribute** adds the ability to attach evidence. The investor decides whether that evidence warrants a revision.

## Follow one decision through the system

| User story | Design decision | How to check it |
| --- | --- | --- |
| US-01 and US-02 · Create and revisit a case | Keep the reasoning, assumptions and risks together | [Follow the investor flow](design/create.png) |
| US-03 and US-04 · Share and enforce access | Check permissions on the individual thesis | [Inspect the permission tests](../../Portfolio/artifacts/api-server/src/routes/thesis-permissions.integration.test.ts) |
| US-05 and US-08 · Contribute and organize evidence | Attach a source and summary to a specific case | [Compare the analyst flow](design/share.png) with the [research route](../../Portfolio/artifacts/api-server/src/routes/research.ts) |
| US-06 · Preserve revision history | Record changes so the owner can revisit a decision | Open a demo thesis, revise the reasoning and inspect Revision History |
| US-14 · Handle provider failure | Keep the journal usable when a price is missing | [Review the provider and quota checks](../../Portfolio/qa/phase1.test.mjs) |

## Course submissions

The team mapped seven stakeholder groups and prioritized 14 stories. Four were essential, five were desirable and three were optional. Two were excluded from scope, automated trade recommendations and trade execution.

| Item | Team material |
| --- | --- |
| 1–2 · Requirements | [Stakeholder map](requirements/stakeholders.docx) · [Prioritized backlog and acceptance criteria](requirements/backlog.docx) |
| 3–4 · Data and process | [Domain and process analysis](models/domain-and-process.docx) · [Entity relationship diagram](models/entities.drawio) · [Both BPMN workflows](models/processes.drawio) |
| 5–6 · Architecture | [Decisions](architecture/decisions.docx) · [C4 context](architecture/context.drawio) · [Containers](architecture/containers.drawio) · [Components](architecture/components.drawio) |
| 7–8 · Controls | [Security and privacy analysis](security/privacy-and-security.docx) |
| 9 · Design | [Build brief](design/build-brief.md) · [Design report](design/report.doc) · [Create a thesis](design/create.png) · [Share and contribute](design/share.png) |
| Final presentation | [Download the 11-slide team presentation](presentation.pptx?raw=true) |

## Process redesign

The team modeled a manual process in which the investor searched separate files and reconciled emailed feedback. In the proposed workflow, the application checks permissions at the point of contribution. A denied contribution leaves the investor’s saved thesis intact.

[View the original manual process](models/before.png) · [View the data model](models/entities.png)

![Proposed workflow with investor, analyst and system swimlanes](models/after.png)

## Where the design evolved

![Team C4 Level 3 component diagram](architecture/components.png)

The classroom model groups access, thesis management and research in one application. The diagram explores a future event bus. The portfolio app processes research writes synchronously. The early data model includes a password hash field. Optional account sign-in in this edition uses Clerk. Visitors can try the three roles in a temporary session without entering credentials.

These files document the course design. See the [running system and verification guide](../architecture.md) for current behavior. The public copies use shorter filenames and omit author metadata from standard Office properties. Slide 8 directs readers to this repository because the classroom demo has retired. The team’s original submissions remain in the course repository.
