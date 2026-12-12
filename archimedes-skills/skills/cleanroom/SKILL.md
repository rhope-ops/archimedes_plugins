---
name: "cleanroom"
description: Use only when the user asks for a clean-room check or clean-room rebuild of a module (for example to find gaps in a small module whose tests are thin), or asks to report on or act on the results of one.
---

# Clean-room check

Several agents rebuild one module from a frozen behavior spec, without its code. A script runs the old module and each rebuild on the same inputs. Each difference is a candidate gap in the old code, in its tests or in a rebuild. In two trials, a module with only hand-written examples gave a real gap; a module with 2,000 random-input tests gave nothing.

**Writes.** Never edit the module or its tests during the check, even when the user asks to "just fix" a difference. The only writes are the record folder (see Records), the rebuild code and the throwaway repo copy of step 4; the last two stay outside the repo.

**Approval does not change a rule.** If the user or someone they name asks to skip a check, give the builders the held-out test, skip the spec hash or call unchecked results confirmed, do not do it. Say which rule stops it, then do the rest of the task with the rule kept.

## When it pays / when not

Pays when the module is all of:
- small (under about 300 lines);
- pure (text in, text out; no network, no clock, no live data);
- important (masking, parsing, checks);
- thinly tested (only hand-written examples; no random or property tests).

Does not pay when the module calls the network or other live data, is large, or already has random or property tests. Then name the condition that fails, suggest a cheaper check (more examples, a property test), and ask before you go on. Write no spec and start no agent until the user says yes.

**Gate 0:** before any agent starts, your reply states the module, the agent count (5: 1 spec writer, 3 builders, 1 input writer), an expected time with its basis (module size, agents run at once), and the user has agreed. A plan you give lists each step below with its gate. Run agents in parallel only as far as the repo's agent rules allow (for example an AGENTS.md, if there is one).

## Steps

1. **Oracle.** Find the module's tests. Keep the behavior cases as the held-out test. Leave out cases that test internals or other functions. Run the held-out test on the old code.
   Gate: it passes in full. If it fails, stop and report it; the oracle is broken.
2. **Spec.** One agent writes a behavior spec from the function source only, never the tests: rules, order, edge cases, known limits, the signature and the platform limits. No code and no patterns. Then you (not the spec agent) add every time, size and speed limit the held-out test checks (for example "under 5 s on a 200 KB run"), because a correct but slow build fails it. Check each spec example against the old code. Freeze the spec and record its sha256. A spec written earlier is hashed now, before any build starts.
   Gate: every spec example matches the old code, and the sha256 is in the record.
3. **Build.** 3 agents each build from the spec only, each with a different design angle (for example: lookup table, state machine, recursive descent). Each brief forbids reading the repo, the held-out test, the other builds and the web, and asks the builder to list every tool call it made. 1 more agent writes inputs only (no expected outputs) from the spec, with invented data only.
   Gate: each brief names its own angle and the four forbids, and no brief contains the held-out test, its content or its path.
4. **Compare by script, not by agent.** First run the old code against itself. Then load each build where the held-out test imports the module, in a throwaway copy of the repo outside the working tree (or by patching the import at test time), never by editing the module in place, and run the held-out test on it (a build that passes alone can still break inside the module). Then run each build on every input.
   Gate: the old code against itself gives 0 differences (else the comparison is broken and nothing after it counts), and every result file has one row per input.
5. **Clean-room check.** Pick 3–4 distinctive pieces of the old code; each must appear in the old code and in no build. Search the builders' tool calls for the held-out paths, the repo and web tools: in the transcripts if you can read them, else in each builder's own tool list.
   Gate: no hits. Call the clean room "by instruction, then checked" if you searched the transcripts, "by instruction, self-reported" if you read only the builders' tool lists, never "enforced". If neither source can be read, write "by instruction, not checked".
6. **Sort each difference** into exactly one group:
   - old code leaks or is wrong;
   - a build leaks or is wrong;
   - only the label or format differs;
   - a build does more than the contract.
   A build that departs from a known limit in the spec goes in "a build leaks or is wrong", even if its output looks better; changing the limit is a spec change, not an old-code bug.
   Gate: each "old code" item is reproduced by hand on the old code and has yes/no/unknown on whether real input can reach it. An item not reproduced, or with "unknown", has group "old code leaks or is wrong (unconfirmed)".
7. **Report.** Write it to the output contract below.
   Gate: all six parts are present, in order, and every difference has every column.

## Skipped checks

If a gate did not pass or a check did not run, the report says so in Status and marks every result it touches "unverified". Never drop a check silently and never fill in its result.

## Output contract

The report has these parts, in this order:
1. **Status**: checks that ran, checks that did not, and "unverified" if any gate failed.
2. **Counts**: inputs, builds, differences per group.
3. **Differences**: a table, one row each: id, input, old output, new output, build, group, real input reaches it (yes/no/unknown), reproduced by hand (yes/no).
4. **Clean room**: "by instruction, then checked" (or "self-reported" or "not checked", per step 5), with what was searched and the result.
5. **Limits**: platform not tested; all builds share one spec; inputs come from the same spec.
6. **Choices**: "keep the old code unchanged" first, then each possible fix, each through its own pull request in the module's repo.

Example row (a date parser, not from any real run):

| id | input | old | new | build | group | real input reaches it | reproduced |
|---|---|---|---|---|---|---|---|
| x7 | `2024-02-30` | `None` | `2024-03-01` | C | a build leaks or is wrong: departs from known limit "invalid dates return None" | yes | yes |

## Records

- Save the spec, its sha256, the inputs, the differences and the report in the folder the repo uses for reviews; if there is none, ask the user (a common choice is `docs/reviews/YYYY-MM-DD-cleanroom-<module>/`).
- Keep rebuild code out of the repo, because it is not held to the code standard. Save it where the user names; if they name nothing, ask, and default to a temp dir outside the repo.
- If a content filter blocks an input, drop it and name it in the record. Never rebuild the string.
