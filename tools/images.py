#!/usr/bin/env python3
"""
IMAGES - responsive copies + blur placeholders for every <img src="media/...">
in index.html.

    python3 tools/images.py

For each image:
  - media/sized/<slug>-<width>.webp at 240/480/960/1440/1920px (never wider
    than the original), skipped when already there
  - a placeholder, inlined as the <img> background while it loads: a tiny
    blurred copy for the covers on the first screen, the average colour for
    the rest (the blurred copies are ~1 KB each and barely compress; with them
    all, the HTML no longer arrives in the first round trip)
  - the <img> tag rewritten: srcset, sizes, width/height, orientation class,
    loading (covers of the first projects eager, the rest lazy), alt (a cover
    with no alt gets its project title: it's the project's button)

src keeps pointing at the original, so the script can run again after adding,
replacing or removing images: media/sized/manifest.json keeps a fingerprint of
each original, so a replaced one (same name, new picture) gets new copies, and
the copies of images no longer on the page are deleted.
Needs cwebp and dwebp (brew install webp / apt install webp); sizes are read
with sips (built into macOS) or, elsewhere, Pillow (pip install pillow).
"""
import base64
import hashlib
import html
import json
import re
import shutil
import subprocess
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / 'index.html'
OUT = ROOT / 'media' / 'sized'
MANIFEST = OUT / 'manifest.json'
WIDTHS = [240, 480, 960, 1440, 1920]
QUALITY = 80
PLACEHOLDER_WIDTH = 24
EAGER_COVERS = 2            # covers of the first N projects load eager, the rest lazy
                            # (the 3rd shows only as a sliver on a phone: lazy keeps it from
                            # competing with the first two)
EAGER_PRIORITY = 2          # covers of the first N projects get fetchpriority="high"
BLUR_COVERS = 2             # covers of the first N projects get a blurred placeholder, the rest a colour

# Displayed width of a cover, as CSS sizes (height is --h-project = 35vw, crop
# is 3:2 or 2:3, so 52.5vw / 23.3vw). Open on mobile the height is 50svh
# (--h-project-open). Change these together with --h-project in index.css.
SIZES = {
    'landscape': ('53vw', '(max-width: 768px) 75vh, 53vw'),
    'portrait': ('24vw', '(max-width: 768px) 34vh, 24vw'),
}
# a project of exactly two landscape images is set to fit the screen (index.css), so ~50vw each
SIZES_PAIR = {'landscape': ('50vw', '(max-width: 768px) 75vh, 50vw')}
# About image: 5 of 12 columns on mobile, full width once tapped (see ABOUT in index.js)
SIZES_ABOUT = ('(max-width: 768px) 42vw, 25vw', '(max-width: 768px) 100vw, 25vw')


def slug(path):
    text = unicodedata.normalize('NFKD', str(Path(path).with_suffix('')))
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-').replace('media-', '', 1)


def dimensions(path):
    if shutil.which('sips'):
        out = subprocess.run(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', str(path)],
                             capture_output=True, text=True, check=True).stdout
        return int(re.search(r'pixelWidth: (\d+)', out)[1]), int(re.search(r'pixelHeight: (\d+)', out)[1])
    from PIL import Image
    with Image.open(path) as image:
        return image.size


def fingerprint(path):
    return hashlib.sha1(path.read_bytes()).hexdigest()[:16]


def cwebp(src, dst, width, quality, extra=()):
    subprocess.run(['cwebp', '-quiet', '-q', str(quality), '-m', '4', *extra,
                    '-resize', str(width), '0', str(src), '-o', str(dst)], check=True)


def widths_for(original_width):
    steps = [w for w in WIDTHS if w < original_width]
    last = min(original_width, WIDTHS[-1])
    return steps + ([last] if last not in steps else [])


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


def average_colour(src, name):
    tmp = OUT / f'.{name}-placeholder.webp'
    cwebp(src, tmp, 1, 90)
    ppm = subprocess.run(['dwebp', '-quiet', str(tmp), '-ppm', '-o', '-'],
                         capture_output=True, check=True).stdout
    tmp.unlink()
    return '#' + ppm[-3:].hex()


def process(src_rel, known):
    src = ROOT / src_rel
    if not src.exists():
        raise SystemExit(f'index.html: {src_rel} not found')
    w, h = dimensions(src)
    name = slug(src_rel)
    fp = fingerprint(src)
    if known not in (None, fp):     # replaced: same name, new picture
        for old in OUT.glob(f'{name}-*.webp'):
            if re.fullmatch(rf'{re.escape(name)}-\d+\.webp', old.name):
                old.unlink()
    sources = []
    for width in widths_for(w):
        dst = OUT / f'{name}-{width}.webp'
        if not dst.exists():
            cwebp(src, dst, width, QUALITY)
        sources.append(f'media/sized/{dst.name} {width}w')
    return {'w': w, 'h': h, 'srcset': ', '.join(sources), 'fingerprint': fp, 'name': name,
            'placeholder': placeholder(src, w, h, name), 'colour': average_colour(src, name)}


def clean_up(info):
    # sized copies of images that are no longer on the page
    used = {i['name'] for i in info.values()}
    removed = 0
    for path in OUT.glob('*.webp'):
        m = re.fullmatch(r'(.+)-\d+\.webp', path.name)
        if m and m[1] not in used:
            path.unlink()
            removed += 1
    return removed


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    page = PAGE.read_text()
    tags = list(re.finditer(r'(?P<indent>[ \t]*)<img\s[^>]*?src="(?P<src>media/[^"]+)"[^>]*>', page))
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    srcs = list(dict.fromkeys(t['src'] for t in tags))
    with ThreadPoolExecutor(max_workers=8) as pool:
        info = dict(zip(srcs, pool.map(process, srcs, [manifest.get(s) for s in srcs])))
    removed = clean_up(info)
    MANIFEST.write_text(json.dumps({s: info[s]['fingerprint'] for s in sorted(info)}, indent=1) + '\n')

    projects = [(m.start(), m['id'], int(m['n'] or 1)) for m in
                re.finditer(r'<div id="(?P<id>[^"]+)" class="project"(?: data-number-desktop="(?P<n>\d+)")?', page)]
    titles = {pid: re.search(r'<h3>(.*?)</h3>', page[pos:])[1] for pos, pid, _ in projects}
    about_at = re.search(r'<\w+ id="about"', page).start()
    count = {}

    def project_at(pos):
        return [p for p in projects if p[0] < pos][-1]

    # the projects of exactly two images, both landscape (see SIZES_PAIR)
    orientations = {}
    for t in tags:
        if t.start() < about_at:
            i = info[t['src']]
            orientations.setdefault(project_at(t.start())[1], []).append(i['h'] > i['w'])
    pairs = {pid for pid, portrait in orientations.items() if len(portrait) == 2 and not any(portrait)}

    def rewrite(m):
        src, indent = m['src'], m['indent']
        i = info[src]
        alt = re.search(r'\salt="([^"]*)"', m[0])
        alt = alt[1] if alt else ''
        orientation = 'portrait' if i['h'] > i['w'] else 'landscape'
        pad = indent + '     '
        attrs = [f'src="{src}"']
        blurred = False

        if m.start() > about_at:
            attrs += [f'width="{i["w"]}" height="{i["h"]}" loading="lazy" decoding="async"',
                      f'sizes="{SIZES_ABOUT[0]}" data-sizes-open="{SIZES_ABOUT[1]}"']
        else:
            pos, pid, cover_n = project_at(m.start())
            count[pid] = count.get(pid, 0) + 1
            is_cover = count[pid] == cover_n
            rank = [p[1] for p in projects].index(pid)
            closed, opened = (SIZES_PAIR if pid in pairs else SIZES).get(orientation, SIZES[orientation])
            if is_cover and not alt:
                alt = titles[pid]
            blurred = is_cover and rank < BLUR_COVERS
            # covers are .launcher from the start, so a click lands before index.js
            # arrives (see the script at the end of index.html)
            attrs[0] += f' class="{"launcher " if is_cover else "hidden "}is-{orientation}"'
            # The first covers: fetched first, decoded in step with the page (async decoding
            # can leave them out of the first frames), and timed (elementtiming) so the
            # script loader at the end of index.html waits until they're on screen
            if is_cover and rank < EAGER_PRIORITY:
                loading = 'loading="eager" fetchpriority="high" elementtiming="cover"'
            elif is_cover and rank < EAGER_COVERS:
                loading = 'loading="eager" decoding="async"'
            else:
                loading = 'loading="lazy" decoding="async"'
            attrs += [f'width="{i["w"]}" height="{i["h"]}" {loading}',
                      f'sizes="{closed}" data-sizes-open="{opened}"']
        attrs[0] += f' alt="{alt}"'
        attrs += [f'srcset="{i["srcset"]}"',
                  f'style="background-image: url(&quot;{html.escape(i["placeholder"], quote=False)}&quot;)"'
                  if blurred else f'style="background-color: {i["colour"]}"']
        return indent + '<img ' + ('\n' + pad).join(attrs) + '>'

    PAGE.write_text(re.sub(r'(?P<indent>[ \t]*)<img\s[^>]*?src="(?P<src>media/[^"]+)"[^>]*>', rewrite, page))
    print(f'{len(tags)} images, sized copies in {OUT.relative_to(ROOT)}'
          + (f', {removed} unused copies deleted' if removed else ''))


if __name__ == '__main__':
    main()
