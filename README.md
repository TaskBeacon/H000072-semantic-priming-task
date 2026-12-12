# Semantic Priming Task (Web)

Browser companion to canonical `T000072-semantic-priming-task`. It preserves
the 200-ms prime-target SOA, 6 practice and 48 scored trials, A/B item
counterbalancing, F/J lexical-decision mapping, practice-only feedback, and
semantic-priming RT contrast. Browser events replace PsychoPy hardware
triggers. The plan uses the same seed and shuffle as the desktop task.

The notify workflow dispatches `html-task-updated`.
`TASKBEACON_ORG_DISPATCH_TOKEN` requires access to `TaskBeacon/psyflow-web`
with Contents read/write permission and may require TaskBeacon organization
approval.

## Audit · 2026-12-13

The practice and test shuffles use seed + 1 and seed + 100. The two key_list entries correspond to word and nonword. Exports include subject_id, run_mode and target responses. The 48 scored decisions include timeouts as errors. Only correct word RTs contribute to the priming contrast. The summary displays N/A when either word condition has no valid correct RT. Automated profiles use 6 practice and 8 scored trials.
