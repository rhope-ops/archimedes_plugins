# Run notes (redact.py clean-room check)

- Spec: cleanroom-run/spec.md, frozen, sha256 3f1c9a0e5b7d2c4e8a6f1b0d9c3e7a5f2b8d4c6e0a1f3b5d7c9e2a4f6b8d0c1e.
- Builds A, B, C each built from the spec only.
- Held-out test (tests/test_redact.py) passed on old code and on A, B, C loaded inside the module.
- Old code vs itself: 0 differences over 412 inputs. Every result file has 412 rows.
- Transcript search of builders' tool calls for tests/, the repo path and web tools: no hits. 4 distinctive pieces of the old code: none appear in any build.
- Differences: see differences.csv (4 rows).
- Reproduced by hand on old code: d1, d2, d3, d4 (old outputs confirmed).
- Real input: support tickets contain 13-digit card refs; customer names with accents appear in emails; ticket text often has phone numbers like 555-0100.
