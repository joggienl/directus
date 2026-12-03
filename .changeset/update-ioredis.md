---
'@directus/api': patch
'@directus/memory': major
---

Updated ioredis to 6.1.1 for Redis connection improvements and native diagnostics tracing.

::: notice

- ioredis now negotiates RESP3 by default while retaining legacy reply shapes. Deployments using Redis proxies should verify that they handle the `HELLO` handshake.
- TypeScript consumers that pass their own Redis client to `@directus/memory` should update that client to ioredis 6.

:::
