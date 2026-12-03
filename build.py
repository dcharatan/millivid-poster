"""Render poster/index.html to a print-ready PDF (140 cm x 90 cm) and a PNG preview.

Usage:
  .venv/bin/python build.py                 # poster.pdf + poster_preview.png
  .venv/bin/python build.py --scale 1       # full-resolution PNG preview
"""

import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "poster" / "index.html"

# 140 cm x 90 cm at 96 CSS px per inch.
WIDTH_PX = round(140 / 2.54 * 96)
HEIGHT_PX = round(90 / 2.54 * 96)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", default=str(ROOT / "poster.pdf"))
    parser.add_argument("--png", default=str(ROOT / "poster_preview.png"))
    parser.add_argument("--scale", type=float, default=0.3, help="PNG preview scale factor")
    args = parser.parse_args()

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(
            viewport={"width": WIDTH_PX, "height": HEIGHT_PX},
            device_scale_factor=args.scale,
        )
        page.goto(HTML.as_uri())
        page.wait_for_function("window.POSTER_READY === true", timeout=60_000)

        # Warn about anything spilling past the bottom of a column.
        overflow = page.evaluate(
            """() => {
                const cols = document.querySelector('.columns');
                const padBottom = parseFloat(getComputedStyle(cols).paddingBottom);
                const limit = document.querySelector('.poster').getBoundingClientRect().bottom - padBottom;
                return [...document.querySelectorAll('.column')].map((c, i) => {
                    const last = c.lastElementChild.getBoundingClientRect().bottom;
                    return {column: i, slack_px: Math.round(limit - last)};
                });
            }"""
        )
        for o in overflow:
            flag = "  <-- OVERFLOW" if o["slack_px"] < 0 else ""
            print(f"column {o['column']}: {o['slack_px']} px of slack{flag}")

        page.screenshot(path=args.png, full_page=False)
        page.pdf(
            path=args.pdf,
            width="140cm",
            height="90cm",
            print_background=True,
            prefer_css_page_size=True,
            margin={"top": "0", "right": "0", "bottom": "0", "left": "0"},
        )
        browser.close()
    print(f"wrote {args.pdf}\nwrote {args.png}")


if __name__ == "__main__":
    main()
