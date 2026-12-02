# Job Hunt Copilot

A local-first assistant for two problems in a job search: **deciding whether a role fits takes too long**,
and **applications and follow-ups get lost**.

Paste a job post or recruiter message. It extracts the requirements, checks each one against your resume,
shows the evidence and gaps, drafts a reply, **waits for your approval**, and tracks the follow-up date.
Nothing is sent anywhere: the models run on your own machine.

> Proof of concept, built for the Build at Damco challenge.

## How it works

```mermaid
flowchart LR
  UI[React] -->|REST, polling| API[NestJS]
  API --> G[LangGraph workflow]
  G --> O[Ollama: qwen3.5:9b + nomic-embed-text]
  G --> PG[(PostgreSQL + pgvector)]
  API --> PG
```

```mermaid
flowchart TD
  S([paste text]) --> E[extract requirements]
  E -->|invalid output, up to 3 tries| E
  E -->|still invalid| M([manual entry])
  E -->|not about a job| N([stop])
  E --> R[retrieve resume snippets per requirement]
  R --> J[judge each requirement and verify the quote in code]
  J --> C[score in plain code]
  C --> D[draft reply from verified evidence]
  D --> H{{pause: you edit, approve or reject}}
  H -->|approve| T([save to tracker with follow-up date])
  H -->|reject| X([nothing saved])
```

PostgreSQL holds three things: application data (TypeORM), resume embeddings (`vector(768)`),
and LangGraph checkpoints, so a paused or failed run continues where it stopped.

## Design decisions and tradeoffs

| Decision | Why | Cost / what would change my mind |
|---|---|---|
| Local models via Ollama | Resume and recruiter messages stay private; free | Weaker than large hosted models. The provider is isolated in `llm.service.ts` |
| LangGraph, not one prompt | Needs retries, a human pause that survives restarts, and resume after failure | More moving parts. A straight pipeline would not need it |
| One model call per requirement | Small models are more reliable on narrow questions | Latency grows with the number of requirements |
| Code verifies each quote | Blocks invented evidence | Can reject a true match if the model paraphrases |
| Score computed in code | Repeatable and explainable | Simple weights: must-have 2, nice-to-have 1, partial half |
| pgvector, exact search | One database; a resume is only a few dozen rows | Add an HNSW index if the corpus grows |
| Polling, background runs | Simple, and slow inference never holds a request open | Use server-sent events or a queue for multiple users |
| Raw SQL for vectors | TypeORM has no vector column type | One table sits outside the entity model |

## Failure behaviour

| Failure | What happens |
|---|---|
| Ollama down or slow | Run is marked failed with the reason; **Retry** continues from the last checkpoint |
| Model returns invalid JSON | Up to 3 extraction attempts, then manual entry. An invalid judgement counts as missing |
| Model cites evidence that is not there | Downgraded to "missing" and labelled in the UI |
| Instructions hidden in a pasted message | Treated as data; claims still need a real resume quote; nothing can be sent |
| Same text pasted twice / same company and role | Blocked with a link to the earlier run / warning on review |
| Not a job message | Stops after extraction |
| Scanned PDF with no text | Rejected with an explanation; the old resume is kept |
| API restarts mid-run | Run becomes retryable; paused reviews stay paused |
| Double click on approve | Atomic state change; only one application is created |

## What does not work yet

- **Quote checks prove the words exist, not that they support the claim.** In testing, "4+ years of
  experience with Node.js" was marked met using a sentence about 5 years of web development that never
  mentions Node.js. "Strong PostgreSQL skills" was also accepted from a skills list alone.
- **The draft reply is not fact-checked.** It is told to use only verified evidence, but it can still
  overstate (for example "strong proficiency"). Read it before using it.
- Prompt injection is reduced, not solved. One sample attack failed in testing; that is not proof.
- No accuracy benchmark yet: the behaviour above comes from a few made-up samples.
- No login, Gmail integration, job-site scraping, OCR or deployment. These were cut to keep the
  scope to the two problems above.
- Single user, one resume. Re-uploading replaces it.
- The default draft text ends with "[Your name]" for you to fill in.

## Setup (Windows)

### Prerequisites

| Install | Notes |
|---|---|
| [Node.js](https://nodejs.org/en/download) 26 or newer | Includes npm |
| [PostgreSQL](https://www.postgresql.org/download/windows/) 19 | Running, with a superuser login (default `postgres`) to create the database and enable pgvector |
| [Git](https://git-scm.com/downloads/win) | Used to clone this repository and the pgvector source |
| [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/) | Select the C++ workload; needed to compile pgvector |
| [Ollama](https://ollama.com/download) | Running locally |

pgvector is not downloaded separately: step 1 below builds and installs it.

Tested on a 12 GB NVIDIA laptop GPU only; weaker hardware is untested and will likely be slower.
The first model call can take over a minute while the model loads.

### Non-default install paths

The scripts assume PostgreSQL 19 in `C:\Program Files\PostgreSQL\19` and Build Tools version 18.
If yours differ, set these before step 1 (adjust the paths):

```powershell
$env:PGROOT = 'D:\PostgreSQL\19'
$env:VCVARS = 'D:\BuildTools\VC\Auxiliary\Build\vcvars64.bat'
```

For step 4, pass the PostgreSQL `bin` folder: add `-PgBin 'D:\PostgreSQL\19\bin'` to the `setup-db.ps1` command.

### Steps

Run these from the repository folder.

```powershell
# 1. pgvector (administrator terminal)
.\scripts\build-pgvector.bat

# 2. models
ollama pull qwen3.5:9b
ollama pull nomic-embed-text

# 3. configuration: then set DB_PASSWORD in .env
Copy-Item .env.example .env

# 4. install, create database and tables
npm install
powershell -ExecutionPolicy Bypass -File scripts\setup-db.ps1
npm run migrate

# 5. run the API and web app together, then open http://localhost:5173
npm run dev          # or separately: npm run dev:api / npm run dev:web
```

Upload a resume (try `samples/resume.txt`, a fictional person), then paste `samples/job-backend.txt`.

## Tests

```powershell
npm test                        # unit tests: graph routing and retries, evidence check, scoring, duplicates
node scripts/smoke-test.mjs     # end to end with the real model; REPLACES the stored resume with the sample
```

## Security notes

The API listens on loopback only and rejects foreign `Host` headers and cross-site writes.
There is no authentication, so do not expose it to a network. `.env` and personal files are git-ignored.
