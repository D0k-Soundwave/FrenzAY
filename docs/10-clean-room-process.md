# 10 Clean-room process for players

Our Z80 and Next players are written by us so they can be released as 0BSD and embedded in exports with no conditions. Existing players (Vortex Tracker II PT3 player by S.V. Bulba, Arkos Tracker players, WYZ player) may be used as **reference for behaviour only**.

## Roles
- **Spec writer:** may study existing players, their source, documentation and behaviour. Produces specifications only.
- **Implementer:** writes player code from the specifications. Must not read the source of existing players.

Run the spec writer and the implementer as **separate sessions**. The implementer session must not be given, or fetch, the source of existing players. Record which session did what in `docs/specs/CLEAN_ROOM_LOG.md`.

## Steps
1. **Specify** (`docs/specs/<player>-spec.md`): data formats, per-frame processing order, effect semantics, timing, note tables (as formulas and verified values), edge cases. Prose and tables only, no code or pseudo-code transcribed from the original.
2. **Implement** in `src/players/<player>/` from the spec, with SPDX `0BSD` headers.
3. **Black-box compare:** run reference player and ours on the same songs in the Z80 emulator; capture AY register writes per frame; diff. Fix differences by updating the spec (spec writer) and code (implementer).
4. **Record:** keep the spec history, the comparison results and the log.
5. **Credit:** courtesy line in the About screen, e.g. "PT3 playback compatible with the Vortex Tracker II player by S.V. Bulba". Nothing is added to exported music.

## Never
- Copy, translate (e.g. to JS) or closely paraphrase existing player code.
- Paste original source into the implementer's context.
- Reuse original labels, comments or code structure beyond what the format itself dictates.

## Note tables
Numeric tables that the PT3 format requires for compatibility are generated from formulas and verified by comparing playback output, not copied from source files.
