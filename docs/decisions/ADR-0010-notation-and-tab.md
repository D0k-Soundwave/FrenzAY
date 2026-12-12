# ADR-0010: Notation and tab views using VexFlow

**Status:** Accepted (Guitar Pro import is a later option).

**Context:** The owner wants music notation and guitar/bass tab for writing songs, with switching between display modes. Rendering engraved notation from scratch is a large job. Libraries checked (November 2026):
- **VexFlow** (MIT): renders standard notation and guitar tablature to SVG/Canvas; no input or playback, which suits us because our engine plays the song.
- **alphaTab** (MPL-2.0): renders notation and tab, reads Guitar Pro, MusicXML and Capella, and has its own synthesiser. Larger (about 680 KB minified), and it wants to own the score model and playback.
- **abcjs** (MIT): renders ABC notation, with string tablature; built around the ABC text format.

**Decision:**
1. Use **VexFlow** for drawing notation and tab. Our own `src/notation/` modules build the score from the song model (timing, spelling, beaming, frets), so the song stays the single source of truth.
2. Write our own MusicXML reader/writer.
3. Guitar Pro import later, either via alphaTab's importer (MPL-2.0 is allowed for the app at file level; keep its files unmodified or publish changes to them) or our own reader. Decide when the feature is scheduled.
4. Fonts: VexFlow's music fonts (Bravura/Petaluma, SIL Open Font License) are credited in THIRD_PARTY_NOTICES and the About screen.

**Consequences:**
- Notation and tab are app features only; nothing from VexFlow ends up in exported music.
- `THIRD_PARTY_NOTICES.md` gains VexFlow and the fonts; the licence test checks them once they are in `package.json`.
- Requirements NOT-001 to NOT-012 and roadmap tasks M4.8–M4.10 added.
