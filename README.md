# MilliVid NeurIPS 2026 poster (140 cm × 90 cm)

```
poster/index.html    content + layout
poster/style.css     page size, typography, column layout
poster/poster.js     data-driven figures (rollout grids, token pyramids, plots, image grids)
poster/data/         plot + rollout data copied from the project website
poster/assets/       extracted frames, autoencoder images, logos, trajectory, Inter font
build.py             HTML -> poster.pdf (+ poster_preview.png); reports per-column slack
scripts/extract_assets.py   regenerates poster/assets from site_src/ and arxiv_src/
```

Build:

```
.venv/bin/python build.py
```

`build.py` prints how many px of slack each column has before the bottom margin; negative means overflow.
Swap the qualitative example via `data-video` on `#qual` in `index.html` (any video in `RESULT_VIDEOS`).

Setup:

```
python3 -m venv .venv
.venv/bin/pip install playwright
.venv/bin/python -m playwright install chromium
```

`poster/assets/` is tracked in git, so building doesn't need the original sources. To regenerate the
assets, first download them (both are git-ignored):

- `site_src/`: a mirror of https://davidcharatan.com/millivid/ (`autoencoder/`, `results/*.mp4`,
  `plots/`, `strategies/`)
- `arxiv_src/`: the extracted e-print of https://arxiv.org/abs/2606.09056

then run `.venv/bin/python scripts/extract_assets.py` (needs `ffmpeg` and `pdftocairo`; it copies the logos from `~/Downloads/srg.svg` and `~/Downloads/mit.svg`).

`poster/viewer.html` shows the poster at physical size on a 14" MacBook Pro (see the notes in the file).
