# MIS 360 — Investment Thesis Tracker

The **Investment Thesis Tracker** is a decision-support application designed to help individual investors preserve, review, and revisit the reasoning behind their investment decisions.

Investment research is often scattered across browser tabs, articles, notes, spreadsheets, and other applications. Over time, an investor may remember the position they took but lose the assumptions, risks, evidence, and reasoning that originally supported the decision.

Thesis Tracker brings that information into one structured record where investors can document an investment thesis, organize supporting research, track assumptions and risks, review revision history, and selectively collaborate with analysts.

> **Reason → Test → Revisit**

## Live Prototype

**Thesis Tracker:** https://thesis-tracker.replit.app/

The published classroom prototype demonstrates the role-based workflows described in this repository for the **Individual Investor, Investment Analyst, and System Administrator**.

The application includes seeded classroom personas and sample investment theses for demonstration purposes.

## Prototype Preview

### Individual Investor

![Individual Investor Dashboard](images/investor-dashboard.png)

Individual investors can create, review, revise, and share investment theses while maintaining ownership of the underlying investment reasoning.

### Investment Analyst

![Investment Analyst Research Evidence](images/analyst-research.png)

Authorized analysts can review shared theses and, when granted **Contribute** access, add Research Evidence. Thesis reasoning, assumptions, risks, status, and sharing settings remain owner-controlled.

### System Administrator

![System Administrator People and Access](images/admin-people-access.png)

System administrators manage application roles and workspace access without automatically gaining access to investors' private thesis content.

## Core Features

- Create, review, update, and archive investment theses
- Document thesis reasoning, assumptions, risks, severity, and mitigation
- Organize supporting Research Evidence from multiple source types
- Maintain revision history as investment reasoning changes
- Grant collaborators **View** or **Contribute** access
- Enforce role-based and thesis-level access controls
- Separate administrative account management from private investment content
- Retrieve reference market data from an external market-data provider
- Preserve private-by-default investment research
- Support classroom demonstration through controlled seeded personas

## User Roles

### Individual Investor

The primary user and owner of an investment thesis. Investors can create and revise theses, manage assumptions and risks, add research, change thesis status, review revision history, and control collaborator access.

### Investment Analyst

An authorized collaborator. **View** access is read-only. **Contribute** access allows the analyst to add Research Evidence without changing the owner's reasoning, assumptions, risks, status, or sharing settings.

### System Administrator

Manages users, application roles, and workspace access. Administrator privileges do not automatically grant access to private investment theses.

## Architecture

The application follows a **modular monolith** architecture with three primary modules:

- **User & Access Management**
- **Investment Thesis Management**
- **Research Management**

The prototype uses a single PostgreSQL database while preserving separation between domain responsibilities through distinct namespaces:

- `user_access_management.*`
- `investment_thesis_management.*`
- `research_management.*`

### C4 Level 3 Component Diagram

![Investment Thesis Tracker C4 Level 3 Component Diagram](images/c4-level-3.png)

Protected reads and writes use synchronous permission checks so authorization is determined before private thesis data is returned or changed.

The architecture also identifies a potential future `ResearchAdded` event through an internal event bus. The current prototype does **not** claim an implemented asynchronous event bus; research workflows currently execute synchronously.

## Access-Control Design

Theses are **private by default**.

The thesis owner explicitly controls collaboration:

**Owner → View / Contribute**

- **View:** collaborator can read the authorized thesis
- **Contribute:** collaborator can also add Research Evidence
- Collaborators cannot change thesis ownership, reasoning, assumptions, risks, status, or sharing permissions
- System administrators manage accounts without unrestricted access to private thesis content

This design supports collaboration while preserving clear ownership of investment reasoning.

## Research Evidence

Research Evidence can include:

- Articles
- Regulatory filings
- Earnings calls
- Company reports
- Market observations
- Industry reports
- Other supporting sources

External source URLs are optional. When provided, the application accepts HTTP/HTTPS URLs while preventing unsafe link schemes.

## Project Scope

Thesis Tracker is a **research and decision-support system**.

It does **not**:

- Provide personalized financial advice
- Predict stock prices
- Generate automated buy or sell recommendations
- Automatically execute investment trades

Its purpose is to help users preserve and evaluate their own investment reasoning as evidence changes over time.

## Design Principles

**Private by default** — investment reasoning remains controlled by the thesis owner.

**Least privilege** — users receive only the access required for their role.

**Clear domain boundaries** — user/access, thesis, and research responsibilities remain separated within the modular monolith.

**Traceable reasoning** — assumptions, risks, evidence, and revisions create a record of how an investment case changes over time.

## Course Portfolio

This repository contains the major MIS 360 project artifacts, including:

- Portfolio Items 1–2 — stakeholders, user stories, and requirements
- Portfolio Items 3–4 — process modeling
- Portfolio Items 5–6 — system architecture and C4 diagrams
- Portfolio Items 7–8 — security and privacy analysis
- Portfolio Item 9 — design brief and final report
- Final MIS 360 presentation

## Team Members

- Sami Paya
- Bilal Sudhir
- Cristian Ramos
- Ammar Khwaja

---

**DePaul University · MIS 360**
