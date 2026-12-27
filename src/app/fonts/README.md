# Local font assets

These files are from the Google Fonts repository and are licensed under the SIL Open Font License 1.1; each family directory contains its `OFL.txt`.

- Nunito: `google/fonts` `ofl/nunito`, upstream commit `8c6a9bb9732545b9ed53f29ec5e1ab0ff53c4e6f`.
- Alegreya: `google/fonts` `ofl/alegreya`, upstream commit `ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9`. Site header only. `Alegreya-Header.woff2` keeps weights 500 to 700 and the Latin and Vietnamese glyphs.
- Be Vietnam Pro: `google/fonts` `ofl/bevietnampro`, upstream commit `ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9`. Site header only. Converted from TTF to WOFF2, glyphs unchanged.
- Noto Serif: `google/fonts` `ofl/notoserif`, upstream commit `c4a321e123e4d4ff315f57f4e0adf294fe3a95be`.
- Lora: `google/fonts` `ofl/lora`, upstream commit `403b1a66ca2e79f81d749c5299559e168591a4df`.

## How the WOFF2 files were made

`Nunito`, `Noto Serif` and `Lora` were converted from the upstream TTF files above with fontTools 4 and brotli:

- Lora: converted only, glyphs unchanged.
- Nunito: Latin, Vietnamese, punctuation and symbols (U+0000-036F, 1E00-1EFF, 2000-22FF, 25A0-25FF, FB00-FB06). Cyrillic is left out and falls back to the system font.
- Noto Serif: the same ranges plus Greek (U+0370-03FF, 1F00-1FFF) and Cyrillic (U+0400-04FF), weights 400 to 900, normal width.
