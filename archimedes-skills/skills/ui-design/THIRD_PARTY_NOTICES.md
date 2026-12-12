# Third-party notices

`SKILL.md` in this folder is the user's own front door. Everything under `packs/` comes from third-party packages; their licenses apply.

| Folder | Package (version) | Source | License |
|---|---|---|---|
| `packs/impeccable/` (its agents in `agents/`) | impeccable (4.10.0), from `npx impeccable install --providers=claude --project --yes` | https://github.com/pbakaus/impeccable | Apache-2.0 |
| `packs/ui-ux-pro-max/`, `design-system/`, `ui-styling/` | ui-ux-pro-max-cli (2.15.0), from `npx ui-ux-pro-max-cli init --ai claude` | https://www.npmjs.com/package/ui-ux-pro-max-cli | MIT (`ui-styling/LICENSE.txt` has its own) |

Built 2026-11-20. Changes from the installers' output: each pack's `SKILL.md` is renamed `SKILL.vendor.md` (so only the front door is listed), the impeccable agents moved from `.claude/agents/` to `packs/impeccable/agents/`, the impeccable hooks (`.claude/settings.local.json`) are not included, and the installer's `design`, `brand`, `banner-design` and `slides` packs are left out.

To update: run both installers in an empty folder, copy `.claude/skills/<pack>/` of the four packs above to `packs/<pack>/`, rename each `SKILL.md` to `SKILL.vendor.md`, move `.claude/agents/impeccable-*.md` to `packs/impeccable/agents/`, change the versions above, and upload the zip again.
