# archimedes-skills

The one source of the account skills. Edit a skill here, then upload it to claude.ai again.

This folder is not in `.claude-plugin/marketplace.json`, on purpose. claude.ai syncs a plugin from GitHub only from a private repository, and only an organization admin can add it. This repository is public. So the skills reach claude.ai by upload, one zip per skill. A local plugin install as well would load each skill two times.

## Skills

| Skill | Use |
|---|---|
| audit | A slow run against its baseline; the full audit |
| round-standard | Writing, changing or reviewing a test round (go.md, intake) for any app |
| cleanroom | A clean-room check or rebuild of a module (asked only) |
| data-change | Before a write to live data or a large query |
| deeper-version | A deeper version of a task prompt (asked only) |
| delegate | Briefs, parallel agents, merging a worker |
| grill-me | An interview before a large plan or design |
| handoff | Pause, resume, handoff, archive, session title |
| instructions | Text a person reads and acts on |
| pages-and-tools | Pages and tools a person opens and uses |
| ship | Commit, push, PR and merge in a repo with no `deliver` skill |
| skill-quality | Before a new or changed skill is called done |
| sme-perspective | An adversarial expert audit (asked only) |
| spec | A spec before a build |
| turn-summary | The status line and report at the end of a work turn |
| ui-design | The look of a UI, with 4 third-party design packs (see its `THIRD_PARTY_NOTICES.md`; each pack folder has its `LICENSE`) |
| where-to-save | Where a deliverable goes |

Repo-specific skills (personal-data, verify, deliver, round, app-ui and others) stay in their repositories.

## Upload a changed skill

1. Make the zip. The skill folder must be at the top of the zip:

   ```bash
   cd archimedes-skills/skills && zip -r /tmp/audit.zip audit
   ```

2. Open https://claude.ai/customize/skills/yours. If an old copy is there, open it and choose **...** > **Delete**. Then upload the zip.
