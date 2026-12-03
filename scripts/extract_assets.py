"""Extract poster assets from the project website and arXiv source.

Inputs (downloaded copies, see README):
  site_src/      mirror of https://davidcharatan.com/millivid/
  arxiv_src/     arXiv e-print of 2606.09056
Outputs go to poster/assets/.

Result videos are 1048x256: four 256px columns (Ground Truth/Context, MilliVid,
FramePack, Full-Res. Rollout) separated by 8px gaps, 20 fps, 1024 frames. The
first 256 frames are context; rollout frame k is video frame 255 + k.
"""

import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site_src"
ARXIV = ROOT / "arxiv_src"
OUT = ROOT / "poster" / "assets"

COLUMNS = ["gt", "millivid", "framepack", "fullres"]

# Qualitative comparison examples and the rollout offsets shown for each.
RESULT_VIDEOS = ["003_913", "002_616"]
ROLLOUT_OFFSETS = [16, 64, 256, 512, 768]

# LoopCraft sample videos shown as filmstrips (ground-truth column only).
DATASET_VIDEOS = ["005_301", "006_727", "009_659"]
FILMSTRIP_FRAMES = 8

AE_SCENES = ["000-653_f0861", "001-480_f0621", "002-032_f0676", "002-481_f0164"]


def extract_frame(video: Path, frame: int, column: int, out: Path) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y", "-i", str(video),
            "-vf", f"select=eq(n\\,{frame}),crop=256:256:{column * 264}:0",
            "-frames:v", "1", str(out),
        ],
        check=True,
    )


def results() -> None:
    for name in RESULT_VIDEOS:
        video = SITE / "results" / f"{name}.mp4"
        extract_frame(video, 255, 0, OUT / "results" / name / "context.png")
        for k in ROLLOUT_OFFSETS:  # rollout frame k is video frame 255 + k (768 -> last frame)
            for c, col in enumerate(COLUMNS):
                extract_frame(video, 255 + k, c, OUT / "results" / name / f"{col}_{k:03d}.png")


def dataset() -> None:
    for name in DATASET_VIDEOS:
        video = SITE / "results" / f"{name}.mp4"
        for i in range(FILMSTRIP_FRAMES):
            frame = round(i * 1023 / (FILMSTRIP_FRAMES - 1))
            extract_frame(video, frame, 0, OUT / "dataset" / name / f"{frame:04d}.png")


def autoencoder() -> None:
    for scene in AE_SCENES:
        dst = OUT / "autoencoder" / scene
        dst.mkdir(parents=True, exist_ok=True)
        for f in (SITE / "autoencoder" / scene).glob("*.png"):
            shutil.copy(f, dst / f.name)


def logos() -> None:
    dst = OUT / "logos"
    dst.mkdir(parents=True, exist_ok=True)
    for name in ["srg.svg", "mit.svg"]:
        shutil.copy(Path.home() / "Downloads" / name, dst / name)


def trajectory() -> None:
    """Pull the top-down trajectory out of the paper's qualitative figure."""
    tmp = OUT / "_bq.svg"
    subprocess.run(
        ["pdftocairo", "-svg",
         str(ARXIV / "figures/baselines_qualitative/baselines_qualitative.pdf"), str(tmp)],
        check=True,
    )
    svg = tmp.read_text()
    tmp.unlink()

    blue = "rgb(26.272583%, 38.822937%, 84.70459%)"
    orange = "rgb(96.076965%, 50.979614%, 19.213867%)"
    paths = []
    for line in svg.splitlines():
        if 'fill="none"' in line and 'stroke-width="0.8"' in line:
            d = re.search(r' d="([^"]+)"', line).group(1)
            tf = re.search(r'transform="([^"]+)"', line).group(1)
            color = "#008cff" if blue in line else "#ffa602"
            paths.append((d, tf, color))
    # Start marker (blue circle) position, from the figure's marker transforms.
    start = re.search(
        rf'fill="{re.escape(blue)}"[^\n]*transform="matrix\([^,]+, 0, 0, [^,]+, ([\d.]+), ([\d.]+)\)"',
        svg,
    )
    body = "\n".join(
        f'<path d="{d}" transform="{tf}" fill="none" stroke="{c}" stroke-width="1.1" '
        f'stroke-linejoin="round" stroke-linecap="round"/>'
        for d, tf, c in paths
    )
    sx, sy = start.group(1), start.group(2)
    out = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="20 32 57 57">\n'
        f"{body}\n"
        f'<circle cx="{sx}" cy="{sy}" r="2.2" fill="#008cff" stroke="#000" stroke-width="0.4"/>\n'
        "</svg>\n"
    )
    (OUT / "trajectory.svg").write_text(out)


if __name__ == "__main__":
    results()
    dataset()
    autoencoder()
    logos()
    trajectory()
    print("done")
