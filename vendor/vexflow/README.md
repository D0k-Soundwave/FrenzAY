# VexFlow

The notation and tab drawing. Loaded on first use only, with the `notation` group of files (`src/app.js`), never at start-up. Nothing is fetched from the network: the music font is built into the file.

## Which file, and why

VexFlow 5.11.0, published on the npm registry on 24 November 2026 (the newest release when read on 29 November 2026), MIT licence. Taken unchanged from the package `https://registry.npmjs.org/vexflow/-/vexflow-5.11.0.tgz` (integrity `sha512-/4MhjO8/5Fd/mfBdCYN38gjUbaosuPOqtMas/X/6sc+iBwyTYY45AvakcndLYe9uI/gXFeCjiign2z6CpdnYnQ==`), folder `build/cjs/`.

The package has three classic-script builds (each sets `window.VexFlow`; the `build/esm/` files are modules and cannot be used). Measured on 29 November 2026 from the package above:

| Build | Bytes | Compressed (gzip -9) | Fonts inside |
|---|---|---|---|
| `vexflow.js` | 1,419,362 | 781,688 | Bravura, Petaluma, Gonville and their text fonts |
| `vexflow-bravura.js` | 1,019,145 | 478,978 | Bravura (247,200 bytes of WOFF2) and Academico, regular and bold (22,704 and 23,496 bytes) |
| `vexflow-core.js` | 627,604 | 182,156 | None: `VexFlow.loadFonts` fetches them from a public web address |

`vexflow-core.js` is the smallest, but it draws nothing until its fonts are fetched from the network, which the app never does. `vexflow-bravura.js` is the smallest build that draws from a folder with its font built in, so it is the one used. Its fonts are loaded from the file itself as data, which works from a folder and from a web address alike.

## Files

| File | Bytes | SHA-256 |
|---|---|---|
| `vexflow-bravura.js` | 1,019,145 | `947853b31fa80e2cf6b880777d30d310b37cc58da24b6a9a67bdc2f56ae03d12` |

## Licences, copied unchanged from the package

- `LICENSE.txt`: VexFlow, MIT (Copyright 2023-2026 VexFlow contributors, see `AUTHORS.md`; 2010-2022 Mohit Muthanna Cheppudira).
- `OFL-Bravura.txt`: the Bravura music font, Steinberg Media Technologies GmbH, SIL Open Font License 1.1, Reserved Font Name "Bravura". The font is used unchanged, inside the file as published.
- `OFL-Academico.txt`: the Academico text font, Steinberg Media Technologies GmbH, SIL Open Font License 1.1, Reserved Font Name "Academico". Used unchanged.
- `ISC-structured-clone.md`: `@ungap/structured-clone`, Andrea Giammarchi, ISC licence, bundled inside the VexFlow build.
