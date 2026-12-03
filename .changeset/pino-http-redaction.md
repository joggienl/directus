---
'@directus/api': patch
'@directus/extensions': major
'@directus/types': major
---

Updated Pino to 10 and pino-http to 11. Enabled compatibility with opt-in diagnostics-channel log capture and made HTTP log redaction consistent across output formats without modifying the original headers or query data.

**Migration**: If your extension installs Pino separately as a peer of `@directus/types` or `@directus/extensions`, align it with Pino 10.4.0. Extensions that only use the logger supplied by Directus do not need to install Pino.
