# MIS 360 · From requirements to a working journal

[Project overview](../../README.md) · [Business case](../case-study.md) · [Current architecture](../architecture.md) · [Final presentation](presentation.pptx?raw=true)

**DePaul University · Group 7**  
Sami Paya, Bilal Sudhir, Cristian Ramos and Ammar Khwaja

How can an analyst challenge a decision while the investor keeps control of it? The team split sharing into two permissions. **View** lets the analyst read one case. **Contribute** adds the ability to attach evidence. The investor decides whether that evidence warrants a revision.

## Follow one decision through the system

| User story | Design decision | How to check it |
| --- | --- | --- |
| US-01 and US-02 · Create and revisit a case | Keep the reasoning, assumptions and risks together | [Follow the investor flow](originals/Items_9_Design_Brief_and_Report/flow-1-Create_and_maintain_an_investment_thesis.png) |
| US-03 and US-04 · Share and enforce access | Check permissions on the individual thesis | [Inspect the permission tests](../../Portfolio/artifacts/api-server/src/routes/thesis-permissions.integration.test.ts) |
| US-05 and US-08 · Contribute and organize evidence | Attach a source and summary to a specific case | [Compare the analyst flow](originals/Items_9_Design_Brief_and_Report/flow-2-Share_a_thesis_and_contribute_research.png) with the [research route](../../Portfolio/artifacts/api-server/src/routes/research.ts) |
| US-06 · Preserve revision history | Record changes so the owner can revisit a decision | Open a demo thesis, revise the reasoning and inspect Revision History |
| US-14 · Handle provider failure | Keep the journal usable when a price is missing | [Review the provider and quota checks](../../Portfolio/qa/phase1.test.mjs) |

## Course submissions

[Browse all 24 original files](originals/) · [Original team README](originals/README.md) · [Original screenshots](originals/images/)

The archive includes working drafts and editable exports. The classroom Replit demo has retired. Use the presentation below for the updated QR code.

The team mapped seven stakeholder groups and prioritized 14 stories. Four were essential, five were desirable and three were optional. Two were excluded from scope, automated trade recommendations and trade execution.

| Item | Team material |
| --- | --- |
| 1–2 · Requirements | [Stakeholder map](originals/Portfolio_Items_1_and_2/Item%201_Stakeholder%20Map.docx) · [Prioritized backlog and acceptance criteria](originals/Portfolio_Items_1_and_2/Item%202_User%20story%20backlog.docx) |
| 3–4 · Data and process | [Domain and process analysis](originals/Portfolio_Items_3_and_4/Items%203%264_ERD%20%26%20BPMN.docx) · [Entity relationship diagram](originals/Portfolio_Items_3_and_4/Investment_Thesis_ERD.drawio) · [Both BPMN workflows](originals/Portfolio_Items_3_and_4/Investment_Thesis_As_Is_BPMN.drawio) |
| 5–6 · Architecture | [Decisions](originals/Items%205%266_System%20architecture/Items%205%266_System%20architecture.docx) · [C4 context](originals/Items%205%266_System%20architecture/C4%20Level%201.drawio) · [Containers](originals/Items%205%266_System%20architecture/C4%20Level%202.drawio) · [Components](originals/Items%205%266_System%20architecture/C4%20Level%203.drawio) |
| 7–8 · Controls | [Security and privacy analysis](originals/Items%207%268_security_privacy_template/Items%207%5E08_security_privacy_template.docx) |
| 9 · Design | [Build brief](originals/Items_9_Design_Brief_and_Report/build-brief-Group_7.md) · [Design report](originals/Items_9_Design_Brief_and_Report/design-report.doc) · [Create a thesis](originals/Items_9_Design_Brief_and_Report/flow-1-Create_and_maintain_an_investment_thesis.png) · [Share and contribute](originals/Items_9_Design_Brief_and_Report/flow-2-Share_a_thesis_and_contribute_research.png) |
| Final presentation | [Download the 11-slide team presentation](presentation.pptx?raw=true) |

## Process redesign

The team modeled a manual process in which the investor searched separate files and reconciled emailed feedback. In the proposed workflow, the application checks permissions at the point of contribution. A denied contribution leaves the investor’s saved thesis intact.

[View the original manual process](models/before.png) · [View the data model](models/entities.png)

![Proposed workflow with investor, analyst and system swimlanes](models/after.png)

## Where the design evolved

![Team C4 Level 3 component diagram](originals/images/c4-level-3.png)

The classroom model groups access, thesis management and research in one application. The diagram explores a future event bus. The portfolio app processes research writes synchronously. The early data model includes a password hash field. Optional account sign-in in this edition uses Clerk. Visitors can try the three roles in a temporary session without entering credentials.

These files document the course design. See the [running system and verification guide](../architecture.md) for current behavior. Slide 8 of the presentation linked above directs readers to this repository. The complete classroom archive preserves all 24 original files, including their original filenames, Office metadata and historical demo references.
