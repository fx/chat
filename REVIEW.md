# PR Review

## Task Cross-Reference

Cross-reference every PR against task lists in `docs/changes/` and `docs/tasks.md`. If the PR completes work tracked in those files, the task checkboxes MUST be updated in this same PR. Request changes if missing.

## Default Cell Width

`@fx-/chat-lines`' default cell width (`packages/lines/src/width.ts`) deliberately mirrors `string-width` 8.3.0, the measure `@fx-/chat-ink` lays out by, including its edge cases (such as treating a cluster longer than 50 code units as a non-emoji). The agreement tests are the contract; do not flag a behaviour `string-width` shares.
