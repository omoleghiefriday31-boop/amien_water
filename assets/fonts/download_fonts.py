#!/usr/bin/env python3
"""
AMIEN Typography Asset Downloader & @font-face Generator
Fetches Google Fonts WOFF2 subsets (latin & latin-ext) locally into `assets/fonts/`
and generates `css/amien-fonts.css` with explicit @font-face rules and font weights.
"""

import os
import re
import urllib.request

ROOT = r"d:\Amienwater"
FONTS_DIR = os.path.join(ROOT, "assets", "fonts")
CSS_OUT = os.path.join(ROOT, "css", "amien-fonts.css")
os.makedirs(FONTS_DIR, exist_ok=True)

GOOGLE_CSS_URL = (
    "https://fonts.googleapis.com/css2?"
    "family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,300;1,400"
    "&family=Inter:wght@500"
    "&family=Manrope:wght@300;400;500;600"
    "&family=Montserrat:wght@400;500;600"
    "&family=Plus+Jakarta+Sans:wght@300;400;500"
    "&display=swap"
)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/128.0.0.0 Safari/537.36"
    )
}


def slugify(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def main():
    req = urllib.request.Request(GOOGLE_CSS_URL, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        css_text = resp.read().decode("utf-8")

    # Parse blocks preceded by /* subset */ comment
    pattern = re.compile(r"/\*\s*([^*]+?)\s*\*/\s*(@font-face\s*\{[^}]+\})", re.MULTILINE)
    matches = pattern.findall(css_text)

    if not matches:
        raise RuntimeError("Failed to parse @font-face blocks from Google Fonts CSS")

    kept_blocks = []
    downloaded = 0

    for subset, block in matches:
        subset_clean = subset.strip().lower()
        # Keep latin and latin-ext subsets for clean international coverage without bloat
        if subset_clean not in ("latin", "latin-ext"):
            continue

        fam_m = re.search(r"font-family:\s*'([^']+)'", block)
        style_m = re.search(r"font-style:\s*([^;]+);", block)
        weight_m = re.search(r"font-weight:\s*([^;]+);", block)
        url_m = re.search(r"url\((https://[^)]+\.woff2)\)", block)

        if not (fam_m and style_m and weight_m and url_m):
            continue

        fam = fam_m.group(1)
        style = style_m.group(1).strip()
        weight = weight_m.group(1).strip()
        font_url = url_m.group(1).strip()

        local_name = f"{slugify(fam)}-{weight}-{style}-{subset_clean}.woff2"
        local_path = os.path.join(FONTS_DIR, local_name)

        f_req = urllib.request.Request(font_url, headers=HEADERS)
        with urllib.request.urlopen(f_req, timeout=20) as f_resp:
            data = f_resp.read()
        with open(local_path, "wb") as out_f:
            out_f.write(data)
        downloaded += 1

        updated_block = block.replace(
            font_url,
            f"../assets/fonts/{local_name}"
        )
        kept_blocks.append(f"/* {fam} {weight} {style} ({subset_clean}) */\n{updated_block}")
        print(f"Downloaded {local_name:50s} ({len(data):,} bytes)")

    # Prepend Neue Haas Grotesk local + self-hosted fallback rule
    # (If a licensed Neue Haas Grotesk .woff2 is placed in assets/fonts/neue-haas-grotesk-500.woff2,
    # it can be referenced directly here ahead of the local/Inter fallback.)
    nhg_rule = """/* ==========================================================================
   AMIEN SELF-HOSTED TYPOGRAPHY (@font-face)
   ========================================================================== */

/* Neue Haas Grotesk — Display 55 Roman (400) for Editorial Headlines */
@font-face {
  font-family: 'Neue Haas Grotesk Display';
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: local('NeueHaasDisplay-Roman'),
       local('Neue Haas Grotesk Display Pro 55 Roman'),
       url('../publicfonts/NeueHaasDisplay-Roman/NeueHaasDisplay-Roman.woff2') format('woff2');
}

@font-face {
  font-family: 'Neue Haas Grotesk';
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: local('NeueHaasDisplay-Roman'),
       local('Neue Haas Grotesk Display Pro 55 Roman'),
       url('../publicfonts/NeueHaasDisplay-Roman/NeueHaasDisplay-Roman.woff2') format('woff2');
}

/* Neue Haas Grotesk — Display 65 Medium (500) for AMIEN Logo & Primary Display Accents */
@font-face {
  font-family: 'Neue Haas Grotesk Display';
  font-style: normal;
  font-weight: 500;
  font-display: swap;
  src: local('NeueHaasDisplay-Mediu'),
       local('Neue Haas Grotesk Display Pro 65 Medium'),
       local('NHaasGroteskDSPro-65Md'),
       local('NeueHaasGroteskDisp-Med'),
       url('../publicfonts/NeueHaasDisplay-Mediu/NeueHaasDisplay-Mediu.woff2') format('woff2');
}

@font-face {
  font-family: 'Neue Haas Grotesk';
  font-style: normal;
  font-weight: 500;
  font-display: swap;
  src: local('NeueHaasDisplay-Mediu'),
       local('Neue Haas Grotesk Display Pro 65 Medium'),
       local('NHaasGroteskDSPro-65Md'),
       local('NeueHaasGroteskDisp-Med'),
       url('../publicfonts/NeueHaasDisplay-Mediu/NeueHaasDisplay-Mediu.woff2') format('woff2');
}
"""

    with open(CSS_OUT, "w", encoding="utf-8") as f:
        f.write(nhg_rule + "\n" + "\n\n".join(kept_blocks) + "\n")

    print(f"\nSaved {downloaded} WOFF2 files and generated {CSS_OUT}")


if __name__ == "__main__":
    main()

