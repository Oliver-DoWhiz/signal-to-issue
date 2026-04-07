# Signal-to-Issue

Signal-to-Issue is a self-hosted product intelligence wedge for open-source teams.
It turns messy feedback into clustered demand, evidence-backed feature briefs, and
GitHub-ready issue drafts.

## Why this repo exists

Maintainers and tiny product teams collect feedback everywhere:

- GitHub issues
- GitHub discussions
- support tickets
- customer interviews
- Discord and Slack threads

Most teams never get from that chaos to a clean roadmap without a lot of manual
copying, deduping, and rewriting. This project attacks that exact problem with a
sharp open-source wedge:

1. Import feedback in one place
2. Collapse repeated requests
3. Preserve evidence and source links
4. Export maintainer-ready GitHub issues

## Current MVP

- Import JSON, CSV, or plain text feedback dumps
- Detect repeated requests and cluster them into product themes
- Score themes by frequency, role weight, and votes
- Generate feature briefs and GitHub-ready issue markdown
- Export the full report as Markdown or JSON
- Ship with a demo dataset so the value is visible immediately

## Product direction

See [ROADMAP.md](./ROADMAP.md) for the staged build plan.

The current version focuses on the local analysis loop because that is the fastest
way to prove demand in public:

- it is easy to demo
- it is easy to self-host
- it makes the "before vs after" value obvious

## Local development

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Quality checks

```bash
npm test
```

The app is intentionally dependency-free, so there is no install step.

## Recommended next features

- GitHub import and publish flow
- Slack and Discord ingestion
- weekly digest generation
- persistent saved workspaces
- GitHub App authentication

## License

MIT
