---
name: ui-design
description: Use when asked to design, build, critique, polish or style a UI, page, component or design system.
---

# UI design packs (on demand)

Front door to four third-party UI design packs (THIRD_PARTY_NOTICES.md in this folder). Each pack's instructions are in `packs/<pack>/SKILL.vendor.md`, so they cost no tokens until you open one here.

**Paths.** "This folder" is the folder that holds this SKILL.md (the skill's base directory). A pack's own text names paths such as `.claude/skills/<pack>/...` or `~/.claude/skills/<pack>/...`: read each as `<this folder>/packs/<pack>/...`, and run its scripts from there. Start a shell launcher with `sh <path>` (for example `sh <this folder>/packs/impeccable/scripts/impeccable context`), not as `<path>` alone: an uploaded skill loses its execute bits, so a direct call fails with "Permission denied".

## Steps

1. Pick the pack from the table (one pack first; open a second only when the task needs it).
2. Read `<this folder>/packs/<pack>/SKILL.vendor.md` and follow it. Where it names another pack's `SKILL.md`, read that pack's `SKILL.vendor.md`.
3. Where a pack asks for one of its agents (`impeccable-asset-producer`, `-documenter`, `-finish-reviewer`, `-manual-edit-applier`, `-motion-reviewer`): start a general-purpose agent and give it the body of `<this folder>/packs/impeccable/agents/<name>.md` as its brief, plus the task.
4. The current repo's own rules win over a pack: its AGENTS.md or CLAUDE.md, its recorded UI decisions, and its rule for approving UI changes.

| Task | Pack |
|---|---|
| Design, redesign, critique, audit, polish or animate a frontend; write DESIGN.md | `impeccable` |
| Styles, palettes, font pairs, UX rules, charts, stack-specific UI advice (searchable data) | `ui-ux-pro-max` |
| shadcn/ui, Tailwind, accessible components, dark mode | `ui-styling` |
| Design tokens, component specs | `design-system` |

## Limits

- Not included: the `design`, `brand`, `banner-design` and `slides` packs (the user's choice, 2026-11-20). Where a pack names one of them, say it is not installed and go on without it.
- Do not install the impeccable hooks or copy a pack into a repo: the packs live only here.
- impeccable's first run downloads its engine from GitHub releases (checked against `packs/impeccable/scripts/engine-checksums.txt`).
