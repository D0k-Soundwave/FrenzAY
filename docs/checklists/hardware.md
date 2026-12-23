# Hardware test checklist (M7.3)

Run for every release candidate. Record results in the release PR.

## ZX Spectrum 128K / +2 / +3
- [ ] .tap (game-safe) loads from tape/TZXDuino/DivMMC and plays automatically
- [ ] .tap (showcase) plays; faster rate audible and stable
- [ ] Sound matches the app (side-by-side listen) on 5 golden fixtures
- [ ] No crash on BREAK/reset during playback

## Pentagon (or ZEsarUX Pentagon mode)
- [ ] .tap / .ay play at 1.75 MHz tuning when exported for Pentagon

## ZX Spectrum Next
- [ ] .nex runs from SD card
- [ ] All 3 chips audible; AY and YM modes correct; stereo per chip correct
- [ ] DAC samples play (v2)

## Tape files (FMT-028)
- [x] .tap plays correctly on the Next (accelerated), the MiSTer and Spectaculator (D0k, 7 December 2026)
- [x] .tzx plays correctly on the Next (accelerated), the MiSTer and Spectaculator (D0k, 7 December 2026)

## Emulators
- [ ] Fuse, ZEsarUX, CSpect play the same exports identically
- [ ] Ay_Emul / ZXTune play .ay, .ym, .psg, .pt3 exports
- [ ] Vortex Tracker opens .pt3 exports; Arkos Tracker / Furnace open their exports (v2)

## Devices running the app (docs/14-responsive-ui.md)
- [ ] Real iPad (Safari): tablet layout, touch keyboard, long-press menu, pen drawing, audio starts after the first tap
- [ ] Real Android tablet (Chrome): same checks
- [ ] Real Android phone (Chrome): phone layout, note pad, mixer sheet, export downloads the files
- [ ] Rotate each device mid-playback: position, selection and open sheet are kept
- [ ] From the downloaded folder on each device (nothing installed): the app opens with the network off and autosave works
