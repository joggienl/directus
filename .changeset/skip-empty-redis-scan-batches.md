---
'@directus/memory': patch
---

Skipped empty Redis SCAN batches when clearing the cache to avoid sending UNLINK without keys.
