#!/usr/bin/env python3
"""
IMAGES - responsive copies + blur placeholders for every <img src="media/...">
in index.html.

    python3 tools/images.py

First, each original that needs it is rewritten in place (same name, same
format): turned upright (phone photos are often stored sideways with a 'rotate'
tag the converters ignore), converted to sRGB (Adobe RGB / Display P3 look dull
or off once the profile is dropped) and shrunk to MAX_ORIGINAL px on its long
side, so uploads straight from a camera don't weigh down the repository. An
original that is already upright, sRGB and small enough is left untouched (no
re-compression on every run). Needs Pillow; without it (on a Mac with only
sips) this step is skipped and the GitHub Action does it.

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

Also the share image of content/site.json (og:image, the picture in link
previews): a JPEG of at most 1200px wide at media/sized/share-<slug>-<hash>.jpg
(the hash changes with the picture, so apps that cache previews fetch the new
one), with its og:image tags written between the content:share-image comments.
And its favicon: square PNGs at media/sized/favicon-<hash>-<size>.png and a
web manifest, linked between the content:favicon comments (empty: the icons
in assets/favicon).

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
SITE_JSON = ROOT / 'content' / 'site.json'
SITE_URL = 'https://jettekelholt.com/'
MAX_ORIGINAL = 2560        # long side of an original after an upload, in px
SHARE_WIDTH = 1200          # what Facebook, WhatsApp, LinkedIn... ask for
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


def normalize_original(path):
    """Upright, sRGB, at most MAX_ORIGINAL px. True if the file was rewritten."""
    import io
    from PIL import Image, ImageCms, ImageOps
    with Image.open(path) as image:
        image.load()
        orientation = image.getexif().get(0x0112, 1)
        icc = image.info.get('icc_profile')
        profile = None
        if icc:
            profile = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            if 'srgb' in ImageCms.getProfileDescription(profile).lower().replace(' ', ''):
                profile = None
        needs_rgb = image.mode not in ('RGB', 'RGBA', 'L', 'LA', 'P')
        too_big = max(image.size) > MAX_ORIGINAL
        if orientation in (None, 1) and not profile and not needs_rgb and not too_big:
            return False
        fmt = image.format
        image = ImageOps.exif_transpose(image)
        if profile:
            mode = 'RGBA' if 'A' in image.mode else 'RGB'
            image = ImageCms.profileToProfile(image, profile, ImageCms.createProfile('sRGB'),
                                              outputMode=mode)
        elif needs_rgb:
            image = image.convert('RGB')
        image.thumbnail((MAX_ORIGINAL, MAX_ORIGINAL), Image.LANCZOS)
    # camera metadata (and its GPS position) is dropped with the rest
    if fmt == 'JPEG':
        image.convert('RGB').save(path, 'JPEG', quality=90, optimize=True, progressive=True)
    elif fmt == 'WEBP':
        image.save(path, 'WEBP', quality=90, method=6)
    else:
        image.save(path, fmt or 'PNG', optimize=True)
    return True


def normalize_originals(paths):
    try:
        import PIL  # noqa: F401
    except ImportError:
        print('Pillow not installed: originals left as they are (the GitHub Action shrinks them)')
        return 0
    return sum(normalize_original(ROOT / p) for p in paths if (ROOT / p).exists())


def share_jpeg(src, dst, width):
    if shutil.which('sips'):
        subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '85',
                        '--resampleWidth', str(width), str(src), '--out', str(dst)],
                       capture_output=True, check=True)
        return
    from PIL import Image
    with Image.open(src) as image:
        image = image.convert('RGB')
        image = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
        image.save(dst, 'JPEG', quality=85, optimize=True, progressive=True)


def share_image(page, site):
    src_rel = str(site.get('share_image') or '').strip().lstrip('/')
    lines = []
    keep = None
    if src_rel:
        src = ROOT / src_rel
        if not src.exists():
            raise SystemExit(f'content/site.json: share image {src_rel} not found')
        w, h = dimensions(src)
        width = min(w, SHARE_WIDTH)
        keep = OUT / f'share-{slug(src_rel)}-{fingerprint(src)[:8]}.jpg'
        if not keep.exists():
            share_jpeg(src, keep, width)
        width, height = dimensions(keep)
        lines = [f'<meta property="og:image" content="{SITE_URL}media/sized/{quote(keep.name)}">',
                 '<meta property="og:image:type" content="image/jpeg">',
                 f'<meta property="og:image:width" content="{width}">',
                 f'<meta property="og:image:height" content="{height}">']
    for old in OUT.glob('share-*.jpg'):
        if old != keep:
            old.unlink()
    return fill_head(page, 'share-image', lines)


# the icons in assets/favicon, while the CMS has no favicon
DEFAULT_FAVICON = [
    '<link rel="icon" type="image/png" href="/assets/favicon/jk-favicon-96x96.png" sizes="96x96">',
    '<link rel="shortcut icon" href="/assets/favicon/jk-favicon.ico">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/assets/favicon/jk-apple-touch-icon.png">',
    '<link rel="manifest" href="/assets/favicon/jk-site.webmanifest">',
]
FAVICON_SIZES = [96, 180, 192, 512]     # tab, iPhone home screen, Android/manifest


def square_png(src, dst, size):
    # centre crop to a square, then resize
    if shutil.which('sips'):
        w, h = dimensions(src)
        side = min(w, h)
        tmp = OUT / f'.{dst.stem}-square.png'
        subprocess.run(['sips', '-s', 'format', 'png', '--cropToHeightWidth', str(side), str(side),
                        str(src), '--out', str(tmp)], capture_output=True, check=True)
        subprocess.run(['sips', '-z', str(size), str(size), str(tmp), '--out', str(dst)],
                       capture_output=True, check=True)
        tmp.unlink()
        return
    from PIL import Image, ImageOps
    with Image.open(src) as image:
        ImageOps.fit(image.convert('RGBA'), (size, size), Image.LANCZOS).save(dst, 'PNG', optimize=True)


def favicon(page, site):
    src_rel = str(site.get('favicon') or '').strip().lstrip('/')
    keep = set()
    if not src_rel:
        lines = DEFAULT_FAVICON
    else:
        src = ROOT / src_rel
        if not src.exists():
            raise SystemExit(f'content/site.json: favicon {src_rel} not found')
        name = f'favicon-{fingerprint(src)[:8]}'
        for size in FAVICON_SIZES:
            dst = OUT / f'{name}-{size}.png'
            if not dst.exists():
                square_png(src, dst, size)
            keep.add(dst)
        manifest = json.loads((ROOT / 'assets' / 'favicon' / 'jk-site.webmanifest').read_text())
        manifest['icons'] = [{'src': f'/media/sized/{name}-{s}.png', 'sizes': f'{s}x{s}', 'type': 'image/png'}
                             for s in (192, 512)]
        webmanifest = OUT / f'{name}.webmanifest'
        webmanifest.write_text(json.dumps(manifest, indent=2) + '\n')
        keep.add(webmanifest)
        lines = [f'<link rel="icon" type="image/png" href="/media/sized/{name}-96.png" sizes="96x96">',
                 f'<link rel="apple-touch-icon" sizes="180x180" href="/media/sized/{name}-180.png">',
                 f'<link rel="manifest" href="/media/sized/{name}.webmanifest">']
    for old in list(OUT.glob('favicon-*.png')) + list(OUT.glob('favicon-*.webmanifest')):
        if old not in keep:
            old.unlink()
    return fill_head(page, 'favicon', lines)


def fill_head(page, name, lines):
    marker = re.compile(rf'(<!-- content:{name} [^>]*-->\n).*?(\n[ \t]*<!-- /content:{name} -->)', re.S)
    if not marker.search(page):
        raise SystemExit(f'index.html: no <!-- content:{name} --> block')
    block = '\n'.join('    ' + line for line in lines) or '    '
    return marker.sub(lambda m: m[1] + block + m[2], page, count=1)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    page = PAGE.read_text()
    tags = list(re.finditer(r'(?P<indent>[ \t]*)<img\s[^>]*?src="(?P<src>media/[^"]+)"[^>]*>', page))
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    srcs = list(dict.fromkeys(t['src'] for t in tags))
    site = json.loads(SITE_JSON.read_text()) if SITE_JSON.exists() else {}
    site_images = [str(site.get(k) or '').strip().lstrip('/') for k in ('share_image', 'favicon')]
    shrunk = normalize_originals(srcs + [p for p in site_images if p])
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

    page = re.sub(r'(?P<indent>[ \t]*)<img\s[^>]*?src="(?P<src>media/[^"]+)"[^>]*>', rewrite, page)
    PAGE.write_text(favicon(share_image(page, site), site))
    print(f'{len(tags)} images, sized copies in {OUT.relative_to(ROOT)}'
          + (f', {shrunk} originals made upright/sRGB/smaller' if shrunk else '')
          + (f', {removed} unused copies deleted' if removed else ''))


if __name__ == '__main__':
    main()
