# Chesscito web typography

Play, Learn and Full share the typography in `apps/web/src/app/local-fonts.css`. The independently packaged landing app uses its own copy of Fredoka and Rowdies. Each app can build and ship its fonts from its own directory.

| Family | Version in WOFF2 name table | Style and CSS weights | Shipped subsets | CSS variable |
| --- | --- | --- | --- | --- |
| Fredoka | 2.001 | Normal, 400 and 700 from the same variable file per subset, normal stretch | Latin, Latin Extended, Hebrew | `--font-fredoka` |
| Rowdies | 1.000, ttfautohint 1.8.3 | Normal, 300, 400, 700 | Latin, Latin Extended, Vietnamese | `--font-rowdies` |
| Lilita One | 1.002 | Normal, 400 | Latin, Latin Extended | `--font-lilita` |
| Cinzel | Existing local TTF | Existing use and license | Existing distribution | Existing implementation |

The original Next.js build downloaded the WOFF2 web distributions from Google Fonts. The files in this revision are byte-for-byte copies of those emitted files. The CSS preserves the original unicode ranges, the metric-adjusted Arial fallback and `font-display: swap`. Layouts preload the same Latin files as before. The same file provides both Fredoka weights without a second download.

The Google Fonts source catalog publishes these families under SIL Open Font License 1.1. That license permits self-hosting and redistribution with the copyright and license notices included. Both app packages include their applicable notices under `public/fonts`. The Lilita One distribution retains the upstream Reserved Font Name notice.

- [Fredoka source and license](https://github.com/google/fonts/tree/main/ofl/fredoka)
- [Rowdies source and license](https://github.com/google/fonts/tree/main/ofl/rowdies)
- [Lilita One source and license](https://github.com/google/fonts/tree/main/ofl/lilitaone)
- [SIL Open Font License](https://openfontlicense.org/open-font-license-official-text/)

The WOFF2 files add 253,860 bytes across both apps. CSS and notices are additional. This source size includes copies shared by the two independently packaged apps. Each browser loads from its current app origin.
