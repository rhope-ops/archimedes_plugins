---
name: audit
description: Use when a run is slower than baseline, before adding a baseline or repeated process, on an audit-due signal, or before release.
---

# Slow runs and the full audit

The project's audit-due signal, if it has one, points here. If the project has its own audit rules (a `PROJECT.md` beside this skill, or the project instructions), they override this file. Two procedures: a slow run (one operation slower than its baseline: read only that section), and the full audit.

## A slow run

A slowdown that nobody looks at grows: agents add steps, and each one seems small. So each repeatable process compares its time with a baseline, and a slowdown starts this section. Warn only: a slowdown never fails a check.

### Where times are compared

The project lists its repeatable processes and their baselines (the check lanes, the session start, a hook), with the baseline file. Slower means both: over a relative limit (default +25%) and over an absolute limit (default 0.5 s), per timing. The second limit stops noise on a step of 0.1 s.

### Steps

1. Confirm. Get 3 runs of the slow process. A run the hook makes next counts as one: do not run a lane by hand that the hook runs next. A slowdown in 1 of 3 runs is noise (a shared CPU): say so in the report and stop.
2. Find the cause. List what changed since the baseline: `git log --stat <baseline commit>..HEAD -- <files of the slow step>`. Profile the slow step (`time`, `python3 -X importtime`, `python3 -m cProfile -s cumtime`) and name the top 3 costs. Compare with a scratch worktree at the baseline commit (`git worktree add <scratch dir> <commit>`).
3. Fix the cause. A skipped test, a removed check or a raised limit is not a fix.
4. Prove it. Give the median of 3 runs before and after, the command and the machine (cores) in the report.
5. Record a baseline in the baseline file, in the same branch as the fix.

When the cause is spread over many files (layers of small additions), stop and propose the full audit (below) to the user.

### Record a baseline

- Check lanes: run the full lane 3 times and record the median wall time and step timings in the baseline file.
- Commit the change to the baseline file, with the before and after numbers, the 3 run times and the machine (`nproc` cores) in the commit message.
- Record only on a quiet machine: a run while other agents or lanes share the CPU is not a measurement. When a lane gains or loses a step, record its baseline again in the same pull request.
- A new baseline after a fix, or for a new step, is routine. A slower baseline with no fix (accepting the cost) needs the user's approval: propose it to the user, with the numbers.

### Time a new repeatable process

- A command people or hooks run: add a timing with its command to the baseline file, then record it.
- An agent procedure (deliver, a review, an audit): write its phase times in the report. A review or an audit lists its hand steps in its report, and a step that a script could do gets a proposal for a script; use the same test against the latest report of the same kind.

## The full audit

The full periodic audit (bloat, drift and assumptions) is in `full-audit.md` beside this file. Read it only when the user asks for the full audit, says yes to an audit-due signal, or before a release. When the signal says the audit is due, tell the user and ask.
