# ADR-0011: Product name is FrenzAY

**Status:** Accepted

## Context

Sky owns the Sinclair and ZX Spectrum trademarks, so "ZX" can't be in the product name. The owner's tools are named after Transformers, especially Soundwave's cassettes. He wanted a short, professional name with "AY" worked in as a pun.

## Decision

The product name is **FrenzAY**, from Frenzy, the Soundwave cassette, with the "y" swapped for "AY". The name is case-sensitive and is always written `FrenzAY`. Spelling and usage rules are in `docs/16-name-and-brand.md`.

## Consequences

- Repo, folders, files and identifiers use `FrenzAY`. The npm package name is `frenzay`, the only exception, because npm rejects capitals.
- App root `aria-label="FrenzAY"`, and the e2e tests match the name in the identity file.
- No Hasbro or Sky logos or artwork are used anywhere.
- The app does not depend on the name: it lives in one identity file (NFR-009, `docs/16-name-and-brand.md`).
