#!/usr/bin/env bash
# Compares the enforcer's sequential storage layout with the committed baseline (spec ADR 0118).
# The baseline lists no variable: every piece of state lives in ERC-7201 namespaces, the
# enforcer's own pinned by test/QuestVoteEnforcer.layout.t.sol. A difference means a version
# declared storage outside the namespace, which an upgrade could collide with.
#
# Usage, from anywhere: contracts/storage-layout/check.sh (exits 1 and prints the diff on drift).
set -euo pipefail
cd "$(dirname "$0")/.."
diff -u storage-layout/QuestVoteEnforcer.json <(forge inspect QuestVoteEnforcer storageLayout --json)
echo "QuestVoteEnforcer storage layout matches storage-layout/QuestVoteEnforcer.json"
