# ADR-0007: Load-and-play exports with Game-safe and Showcase profiles

**Status:** Accepted (8 Nov 2026)

**Decision:** All processing (allocation, optimisation, conversions) happens in the app; exports contain our player plus baked data and run with no extra steps. Two profiles: Game-safe (50 Hz, low CPU) and Showcase (faster rates, digidrums, Next SID voice). Unsupported features fall back to the nearest equivalent with a substitution report.

**Consequences:** Players stay simple; the PC side carries the complexity; player tests verify every profile.
