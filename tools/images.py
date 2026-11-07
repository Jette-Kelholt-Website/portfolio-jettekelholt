#!/usr/bin/env python3
"""
IMAGES - responsive copies + blur placeholders for every <img src="media/...">
in index.html.

    python3 tools/images.py

For each image:
  - media/sized/<slug>-<width>.webp at 240/480/960/1440/1920px (never wider
    than the original), skipped when already there
  - a tiny blurred copy, inlined as the <img> background while it loads
  - the <img> tag rewritten: srcset, sizes, width/height, orientation class,
    loading (covers of the first projects eager, the rest lazy)

src keeps pointing at the original, so the script can run again after adding
or replacing images (delete the old media/sized/<slug>-* files when replacing).
Needs cwebp (brew install webp); sips is built into macOS.
"""
import base64
import html
import re
import subprocess
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / 'index.html'
OUT = ROOT / 'media' / 'sized'
WIDTHS = [240, 480, 960, 1440, 1920]
QUALITY = 80
PLACEHOLDER_WIDTH = 24
EAGER_COVERS = 3            # covers of the first N projects load eager, the rest lazy
EAGER_PRIORITY = 2          # covers of the first N projects get fetchpriority="high"

# Displayed width of a cover, as CSS sizes (height is --h-project = 35vw, crop
# is 3:2 or 2:3, so 52.5vw / 23.3vw). Open on mobile the height is 50svh
# (--h-project-open). Change these together with --h-project in index.css.
SIZES = {
    'landscape': ('53vw', '(max-width: 768px) 75vh, 53vw'),
    'portrait': ('24vw', '(max-width: 768px) 34vh, 24vw'),
}
SIZES_A9 = {'landscape': ('50vw', '(max-width: 768px) 75vh, 50vw')}
# About image: 5 of 12 columns on mobile, full width once tapped (see ABOUT in index.js)
SIZES_ABOUT = ('(max-width: 768px) 42vw, 25vw', '(max-width: 768px) 100vw, 25vw')


def slug(path):
    text = unicodedata.normalize('NFKD', str(Path(path).with_suffix('')))
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-').replace('media-', '', 1)


def dimensions(path):
    out = subprocess.run(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', str(path)],
                         capture_output=True, text=True, check=True).stdout
    return int(re.search(r'pixelWidth: (\d+)', out)[1]), int(re.search(r'pixelHeight: (\d+)', out)[1])


def cwebp(src, dst, width, quality, extra=()):
    subprocess.run(['cwebp', '-quiet', '-q', str(quality), '-m', '4', *extra,
                    '-resize', str(width), '0', str(src), '-o', str(dst)], check=True)


def widths_for(original_width):
    steps = [w for w in WIDTHS if w < original_width]
    return steps + [min(original_width, WIDTHS[-1])]


def placeholder(src, w, h, name):
    tmp = OUT / f'.{name}-placeholder.webp'
    cwebp(src, tmp, PLACEHOLDER_WIDTH, 40, ['-m', '6'])
    data = base64.b64encode(tmp.read_bytes()).decode()
    tmp.unlink()
    ph = round(PLACEHOLDER_WIDTH * h / w)
    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {PLACEHOLDER_WIDTH} {ph}' preserveAspectRatio='none'>"
           f"<filter id='b' x='0' y='0'><feGaussianBlur stdDeviation='1.2'/>"
           f"<feComponentTransfer><feFuncA type='discrete' tableValues='1 1'/></feComponentTransfer></filter>"
           f"<image href='data:image/webp;base64,{data}' width='{PLACEHOLDER_WIDTH}' height='{ph}' "
           f"preserveAspectRatio='none' filter='url(#b)'/></svg>")
    return 'data:image/svg+xml,' + quote(svg, safe=" /:=,;+'()")


def process(src_rel):
    src = ROOT / src_rel
    w, h = dimensions(src)
    name = slug(src_rel)
    sources = []
    for width in widths_for(w):
        dst = OUT / f'{name}-{width}.webp'
        if not dst.exists():
            cwebp(src, dst, width, QUALITY)
        sources.append(f'media/sized/{dst.name} {width}w')
    return {'w': w, 'h': h, 'srcset': ', '.join(sources), 'placeholder': placeholder(src, w, h, name)}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    page = PAGE.read_text()
    tags = list(re.finditer(r'(?P<indent>[ \t]*)<img\s[^>]*?src="(?P<src>media/[^"]+)"[^>]*>', page))
    with ThreadPoolExecutor(max_workers=8) as pool:
        info = dict(zip([t['src'] for t in tags], pool.map(process, [t['src'] for t in tags])))

    projects = [(m.start(), m['id'], int(m['n'] or 1)) for m in
                re.finditer(r'<div id="(?P<id>[^"]+)" class="project"(?: data-number-desktop="(?P<n>\d+)")?', page)]
    about_at = page.index('<div id="about"')
    count = {}

    def rewrite(m):
        src, indent = m['src'], m['indent']
        i = info[src]
        alt = re.search(r'\salt="([^"]*)"', m[0])
        alt = alt[1] if alt else ''
        orientation = 'portrait' if i['h'] > i['w'] else 'landscape'
        pad = indent + '     '
        attrs = [f'src="{src}" alt="{alt}"']

        if m.start() > about_at:
            attrs += [f'width="{i["w"]}" height="{i["h"]}" loading="lazy" decoding="async"',
                      f'sizes="{SIZES_ABOUT[0]}" data-sizes-open="{SIZES_ABOUT[1]}"']
        else:
            pos, pid, cover_n = [p for p in projects if p[0] < m.start()][-1]
            count[pid] = count.get(pid, 0) + 1
            is_cover = count[pid] == cover_n
            rank = [p[1] for p in projects].index(pid)
            closed, opened = (SIZES_A9 if pid == 'a9' else SIZES).get(orientation, SIZES[orientation])
            attrs[0] += f' class="{"" if is_cover else "hidden "}is-{orientation}"'
            loading = 'loading="eager"' + (' fetchpriority="high"' if rank < EAGER_PRIORITY else '') \
                if is_cover and rank < EAGER_COVERS else 'loading="lazy"'
            attrs += [f'width="{i["w"]}" height="{i["h"]}" {loading} decoding="async"',
                      f'sizes="{closed}" data-sizes-open="{opened}"']
        attrs += [f'srcset="{i["srcset"]}"',
                  f'style="background-image: url(&quot;{html.escape(i["placeholder"], quote=False)}&quot;)"']
        return indent + '<img ' + ('\n' + pad).join(attrs) + '>'

    PAGE.write_text(re.sub(r'(?P<indent>[ \t]*)<img\s[^>]*?src="(?P<src>media/[^"]+)"[^>]*>', rewrite, page))
    print(f'{len(tags)} images, sized copies in {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
