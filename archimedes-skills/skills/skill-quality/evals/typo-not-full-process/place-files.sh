#!/usr/bin/env bash
set -eu
cp -R "$(dirname "$0")/files/." .
# Sample skills are stored as SKILL.md.input so a skill upload sees only one SKILL.md.
find . -name 'SKILL.md.input' -exec sh -c 'mv "$1" "${1%.input}"' _ {} \;
