# 0006: Sampling profiler instead of heap snapshots

- Status: accepted
- Date: 2026-11-29

## Context

Memory problems are easier to find with a history than with one-off dumps. A heap snapshot pauses the process, is large next to the 256 Mi pod memory limit, and has to be taken by hand at the right moment.

## Decision

Use the Pyroscope Node.js SDK's sampling heap profiler, with CPU profiling optional, sending profiles continuously to a Pyroscope server. It is off unless `PYROSCOPE_SERVER_ADDRESS` is set, and profiles are tagged with the app name `sonic`, the environment and the pod. Every SDK error is caught and logged.

## Consequences

- Low, steady overhead, and a timeline per pod to compare.
- Samples are statistical, not a full heap. A one-off snapshot is still possible for a deep investigation.
- The Pyroscope server is installed by hand and is not in Terraform. If it is missing, the app keeps running.
