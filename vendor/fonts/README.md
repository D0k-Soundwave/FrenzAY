# Fonts

The interface's three fonts, loaded from this folder by `src/ui/fonts.css`. Nothing is fetched from the network.

All three are under the SIL Open Font License, Version 1.1. Each licence was read at the font's own source on 15 November 2026 and is copied, unchanged, beside the files as `OFL.txt`. None of the three declares a Reserved Font Name, so the reduced files may keep the fonts' names.

| Font | Authors and source | Licence read at | Files (weights) |
|---|---|---|---|
| Inter | The Inter Project Authors, https://github.com/rsms/inter | `LICENSE.txt` in that repository | `inter/`: 400, 500, 600, 700 |
| JetBrains Mono | The JetBrains Mono Project Authors, https://github.com/JetBrains/JetBrainsMono | `OFL.txt` in that repository | `jetbrains-mono/`: 400, 600 |
| Space Grotesk | The Space Grotesk Project Authors, https://github.com/floriankarsten/space-grotesk | `OFL.txt` in that repository | `space-grotesk/`: 600, 700 |

## Where the files came from

The files are WOFF2, upright, Latin letters only (the Latin part as Google Fonts divides these fonts), one file per weight. They were taken unchanged on 15 November 2026 from the Fontsource packages, which repackage the Google Fonts builds of the fonts above:

| Package | Version | Font build |
|---|---|---|
| `@fontsource/inter` | 5.3.0 | Google Fonts v20 |
| `@fontsource/jetbrains-mono` | 5.3.0 | Google Fonts v24 |
| `@fontsource/space-grotesk` | 5.3.0 | Google Fonts v22 |

| File | Bytes | SHA-256 |
|---|---|---|
| `inter/inter-latin-400-normal.woff2` | 23,664 | `8909904ab6c872eb994093482a88a28eca2cd95912d7b6fecd72103b0dc07edc` |
| `inter/inter-latin-500-normal.woff2` | 24,272 | `f3779f1efccc4bdcdf9c0a02ab95bf6bd092ed09c48c08cedc725889edd1d19f` |
| `inter/inter-latin-600-normal.woff2` | 24,452 | `f9a06e79cd3a2a20951c0f0e28f66dd0e6d3fda73911d640a2125c8fcb78f21a` |
| `inter/inter-latin-700-normal.woff2` | 24,356 | `6f56409fd3d64bb85f7d070bce20749db2d66b6d63cec586cc22d1c761be2491` |
| `jetbrains-mono/jetbrains-mono-latin-400-normal.woff2` | 21,168 | `14425ba9c695763c1547f48a206b7aa60350a33ae23de09f0407877f3fcd89eb` |
| `jetbrains-mono/jetbrains-mono-latin-600-normal.woff2` | 21,860 | `400c6bfda18d5d14acad1c15d6dcb9f8e13c015e7286317e0b9a482539bef147` |
| `space-grotesk/space-grotesk-latin-600-normal.woff2` | 13,284 | `685bbbf69fa616df1ef81847c85fc76be097ddfb3468ff2257be54511ab3130f` |
| `space-grotesk/space-grotesk-latin-700-normal.woff2` | 12,840 | `35f8aec56cfd5cbfdb03cc68733a54a0b05bb3617ffcd5fd332badc0b045ca55` |

Total: 165,896 bytes in eight files. A test checks each file against this table.

Only the weights the design tokens use are here. Other alphabets (Cyrillic, Greek, extended Latin) are not included: text in them is shown in the system's font.
