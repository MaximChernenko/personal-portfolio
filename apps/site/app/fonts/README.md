# Brand fonts

The four self-hosted WOFF2 files of the accepted font verdict (story 6.11,
`_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/font-verdict.md`).
`../brand-fonts.ts` loads them with `next/font/local`; two of them also exist
unpacked for the link preview cards ([below](#link-preview-cards)). They are a one-off output, not a build
step: regenerate them only with the commands below, and update this file.

## Licences

All three families use the SIL Open Font License 1.1, with no Reserved Font
Name. Each licence ships beside its files:

| Files                                                                               | Licence                | Copyright                                             |
| ----------------------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------- |
| `fira-sans-extra-condensed-800.woff2`, `fira-sans-400.woff2`, `fira-sans-600.woff2` | `OFL-fira.txt`         | 2012–2015, The Mozilla Foundation and Telefonica S.A. |
| `martian-mono-500-600.woff2`                                                        | `OFL-martian-mono.txt` | 2021, The Martian Mono Project Authors                |

The licence texts are the `OFL.txt` files of the source folders at the source
commits below (Fira Sans and Fira Sans Extra Condensed have byte-identical
licences). The files are subset and, for Martian Mono, instanced: both are
permitted modifications under OFL 1.1.

## Provenance

Sources are the [`google/fonts`](https://github.com/google/fonts) repository
builds, downloaded from `raw.githubusercontent.com/google/fonts/<commit>/<path>`.

| File                                  | Source path @ commit                                                                                           | Version | Source SHA-256                                                     | Source bytes |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------ | -----------: |
| `fira-sans-extra-condensed-800.woff2` | `ofl/firasansextracondensed/FiraSansExtraCondensed-ExtraBold.ttf` @ `a8eaa3ebfc21d9c4b7d830a84ce7ba2f16eec1e1` | 4.203   | `056cad28b3697bf0a093eb49e55d02e873b1de1eb4ed64467c8c80b10c6750e9` |      498,256 |
| `fira-sans-400.woff2`                 | `ofl/firasans/FiraSans-Regular.ttf` @ `ed7143b8f0c9587f9dcfbcdf5b34ec1a7bc07fca`                               | 4.203   | `c29556a2719bf613ef3d5e070e40d903a8965d9c081beca1375dc1e6e0f93c23` |      456,996 |
| `fira-sans-600.woff2`                 | `ofl/firasans/FiraSans-SemiBold.ttf` @ `ed7143b8f0c9587f9dcfbcdf5b34ec1a7bc07fca`                              | 4.203   | `db0321f83eb3e9f527b8af384a1b3fefdc1039cf2b06fd39b3f61492bda9561c` |      489,028 |
| `martian-mono-500-600.woff2`          | `ofl/martianmono/MartianMono[wdth,wght].ttf` @ `1386d6284a09c9c25d8c1db08717d6e42a44867d`                      | 1.000   | `c3467843ec1c2574b05fbcfd7147c7bfbcf63ddca8fc2bcb9d117f1bfb1b22e7` |      148,460 |

The licences come from `ofl/firasansextracondensed/OFL.txt` and
`ofl/firasans/OFL.txt` (identical) and `ofl/martianmono/OFL.txt` at the same
commits.

## Output files

| File                                  | Face                                             |   Bytes | SHA-256                                                            |
| ------------------------------------- | ------------------------------------------------ | ------: | ------------------------------------------------------------------ |
| `fira-sans-extra-condensed-800.woff2` | Fira Sans Extra Condensed 800 (preloaded)        |  51,536 | `10f9ec67e35b1db0986cb26a48b4a7ad68c1b62df2b72a7af352751ad54c1fe8` |
| `fira-sans-400.woff2`                 | Fira Sans 400                                    |  47,712 | `0d0bafeb4aaa9122e35f2977f3e80fe78821d859284234d1785e1c553b10815d` |
| `fira-sans-600.woff2`                 | Fira Sans 600                                    |  50,700 | `2d575957fa618d0a18542830c71108c5fd3998819d0bf70e52539154c722a1d1` |
| `martian-mono-500-600.woff2`          | Martian Mono, wdth 87.5, wght 500–600 (variable) |  23,100 | `9d3f74ad0cb422645779420528c9216a58eca4f4af7f7f0f161c220bd8ef2e5d` |
| **Total**                             |                                                  | 173,048 |                                                                    |

Each file covers Latin, Latin Extended-A, Cyrillic (the full Ukrainian
alphabet), ʼ, « », №, ₴ and general punctuation. `OS/2.fsType` is 0
(installable).

## Link preview cards

`og/` holds two of the files above as plain TrueType, because the renderer of
the link preview cards (`../og-card.tsx`, story 18.1) reads no WOFF2. They are
read during the build and never served. Same glyphs, same licence
(`OFL-fira.txt`).

| File                                   | Unpacked from                         |   Bytes | SHA-256                                                            |
| -------------------------------------- | ------------------------------------- | ------: | ------------------------------------------------------------------ |
| `og/fira-sans-400.ttf`                 | `fira-sans-400.woff2`                 | 143,844 | `46bee8a47d5b4740de0c27b826cbc47b5c4b22d718ba7a0614f2bf138d3bf1ad` |
| `og/fira-sans-extra-condensed-800.ttf` | `fira-sans-extra-condensed-800.woff2` | 157,020 | `ea0bd37f17b45abe9b4aaa54e2ae643006cfee546459bac25339bb37e068750e` |

After regenerating either WOFF2 file, unpack it again and update the table.
`../og-card.test.tsx` fails when their characters differ from the list in
`../card-text.ts`, which decides what a card may show.

```sh
ft fonttools ttLib.woff2 decompress -o og/<name>.ttf <name>.woff2
```

## Commands

Generated on 2026-11-10 with fontTools 4.60.1 and brotli 1.2.1 (Python 3.15.2,
run through `uvx` 0.13.6), from the source TTFs above after checking their
SHA-256:

```sh
ft() { uvx --from 'fonttools[woff]==4.60.1' "$@"; }

# Martian Mono: fix the width at 87.5, keep weight 500–600 variable.
ft fonttools varLib.instancer MartianMono[wdth,wght].ttf wdth=87.5 wght=500:600 \
  -o martian-mono-instance.ttf

# Every face (input → output as in the tables above).
ft pyftsubset <input>.ttf \
  --unicodes="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD,U+0100-017F,U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116,U+20B4" \
  --layout-features='*' --name-IDs='*' --name-languages='*' --notdef-outline \
  --flavor=woff2 --output-file=<output>.woff2
```

The output is 224 bytes (0.13%) smaller in total than the verdict's
measurement run, with the same commands, sources and coverage. The verdict
did not record its brotli version, so the cause of the difference was not
established.
