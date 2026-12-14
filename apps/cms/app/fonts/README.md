# CMS fonts

Byte-identical copies of the public site's self-hosted brand faces
(`apps/site/app/fonts/`, story 6.11's font verdict), so the CMS register of
DESIGN.md renders in the same type (story 8.1): Fira Sans 400/600 for all CMS
text, Fira Sans Extra Condensed 800 for the `heading-section` page H1 only,
and Martian Mono (wdth 87.5, wght 500–600) for metadata. `../brand-fonts.ts`
loads them with `next/font/local`. The two apps do not read each other's
files (AD-2), so the CMS keeps its own copies.

Licences, provenance, subsetting commands and source checksums are in
[`apps/site/app/fonts/README.md`](../../../site/app/fonts/README.md). All
three families use the SIL Open Font License 1.1, with no Reserved Font Name;
each licence ships beside its files here too:

| Files                                                                               | Licence                | Copyright                                             |
| ----------------------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------- |
| `fira-sans-extra-condensed-800.woff2`, `fira-sans-400.woff2`, `fira-sans-600.woff2` | `OFL-fira.txt`         | 2012–2015, The Mozilla Foundation and Telefonica S.A. |
| `martian-mono-500-600.woff2`                                                        | `OFL-martian-mono.txt` | 2021, The Martian Mono Project Authors                |

The files must stay identical to the site's (SHA-256):

| File                                  | SHA-256                                                            |
| ------------------------------------- | ------------------------------------------------------------------ |
| `fira-sans-extra-condensed-800.woff2` | `10f9ec67e35b1db0986cb26a48b4a7ad68c1b62df2b72a7af352751ad54c1fe8` |
| `fira-sans-400.woff2`                 | `0d0bafeb4aaa9122e35f2977f3e80fe78821d859284234d1785e1c553b10815d` |
| `fira-sans-600.woff2`                 | `2d575957fa618d0a18542830c71108c5fd3998819d0bf70e52539154c722a1d1` |
| `martian-mono-500-600.woff2`          | `9d3f74ad0cb422645779420528c9216a58eca4f4af7f7f0f161c220bd8ef2e5d` |
