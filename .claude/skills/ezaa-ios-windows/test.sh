#!/usr/bin/env bash
# Inside Ubuntu (WSL): the iOS unit tests on Linux, without a Mac.
#   test.sh                    every test
#   test.sh --filter <Suite>   only the suites or tests whose name matches
# Tests a copy in TEST_COPY with TEST_ENV set. SwiftUI and other Apple-only frameworks do not exist on
# Linux: Package.swift leaves those targets out when TEST_ENV's variable is set, and a test that needs
# one is behind `#if canImport(...)` and runs only on a Mac. Full log: $TEST_COPY/test.log
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
set -o pipefail
copy_ios "$TEST_COPY/$IOS_DIR" || exit 1
cd "$TEST_COPY/$IOS_DIR" || exit 1
for pair in $TEST_ENV; do export "${pair?}"; done
swift test "$@" 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | tee "$TEST_COPY/test.log" | grep -E '✘|recorded an issue|error:|Test run with|Executed [0-9]+ test|passed after .* seconds\.$' | grep -vE '^✔ Test [a-zA-Z]+[(]' | tail -40
exit "${PIPESTATUS[0]}"
