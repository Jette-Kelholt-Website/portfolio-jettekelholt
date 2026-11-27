#!/usr/bin/env python3
"""
BUILD - run after editing assets/css/*.css or an inline <script> in index.html
or 404.html, and last after tools/content.py and tools/images.py (the content).

    python3 tools/build.py            write index.html, _headers, llms.txt
    python3 tools/build.py --check    exit 1 if any of them is out of date
                                      (the git pre-commit hook runs this)

  - CSS: assets/css/*.css, minified, into the <style> between the
    build:css comments in index.html. Inline CSS lets the page paint as soon
    as the HTML arrives instead of waiting for five stylesheets.
  - CSP: the sha256 of every inline <script> in index.html and 404.html, into the
    script-src of the Content-Security-Policy in _headers. A script whose hash
    isn't there is blocked by the browser.
  - llms.txt: a Markdown summary of the site for AI agents and LLMs
    (https://llmstxt.org), from the projects and the about section.

The .css files stay the source; 404.html still links them.
"""
import base64
import hashlib
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / 'index.html'
PAGES_WITH_SCRIPTS = [PAGE, ROOT / '404.html']
HEADERS = ROOT / '_headers'
LLMS = ROOT / 'llms.txt'
SITE = 'https://jettekelholt.com/'
CSS = ['zero.css', 'fonts.css', 'flickity.min.css', 'index.css', 'mobile.css']


# CSS --------------------------------------------------------------------------

def minify(css):
    css = re.sub(r'/\*(?!!).*?\*/', '', css, flags=re.S)  # keeps /*! license banners */
    css = re.sub(r'\s+', ' ', css)
    css = re.sub(r'\s*([{};,>])\s*', r'\1', css)
    css = re.sub(r':\s+', ':', css)
    return css.replace(';}', '}').strip()


def absolute_urls(css, css_file):
    # url('../fonts/x') is relative to the .css file; inlined, it would be relative to the page
    def fix(m):
        url = m[2]
        if re.match(r'^(data:|https?:|/)', url):
            return m[0]
        resolved = (css_file.parent / url).resolve().relative_to(ROOT)
        return f"url({m[1]}/{resolved.as_posix()}{m[1]})"
    return re.sub(r'''url\((['"]?)([^'")]+)\1\)''', fix, css)


def inline_css(page):
    files = [ROOT / 'assets' / 'css' / name for name in CSS]
    css = ''.join(minify(absolute_urls(f.read_text(), f)) for f in files)
    block = re.compile(r'(<!-- build:css.*?-->\s*<style>).*?(</style>)', re.S)
    if not block.search(page):
        raise SystemExit('index.html: no <!-- build:css --> <style> block')
    return block.sub(lambda m: m[1] + css + m[2], page), len(css)


# CSP --------------------------------------------------------------------------

def csp_headers(page):
    scripts = re.findall(r'<script>(.*?)</script>', page, re.S)
    for other in PAGES_WITH_SCRIPTS[1:]:
        scripts += re.findall(r'<script>(.*?)</script>', other.read_text(), re.S)
    hashes = ["'sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() + "'"
              for s in scripts]
    headers = HEADERS.read_text()
    line = re.search(r'^(\s*Content-Security-Policy:.*script-src )([^;]*)(;.*)$', headers, re.M)
    if not line:
        raise SystemExit('_headers: no Content-Security-Policy with script-src')
    sources = [s for s in line[2].split() if not s.startswith("'sha256-")] + hashes
    return headers[:line.start()] + line[1] + ' '.join(sources) + line[3] + headers[line.end():], len(hashes)


# llms.txt ---------------------------------------------------------------------

def text(fragment):
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', fragment))).strip()


def item_text(p):
    # a <span> date at the end reads 'Seamless, Triangolo (18 September to ...)';
    # at the start, '2024: Sense of urgency, Glasgow'
    p = p.strip()
    p = re.sub(r'^<span>(.*?)</span>\s*', lambda m: text(m[1]) + ': ', p, flags=re.S)
    p = re.sub(r'\s*<span>(.*?)</span>$', lambda m: ' (' + text(m[1]) + ')', p, flags=re.S)
    return text(p)


def llms(page):
    description = html.unescape(re.search(r'<meta name="description"\s+content="([^"]+)"', page)[1])
    projects = []
    for m in re.finditer(r'<div id="(?P<id>[^"]+)" class="project"', page):
        left = re.search(r'<div class="col-Left">(.*?)</div>', page[m.end():], re.S)[1]
        title = text(re.search(r'<h2>(.*?)</h2>', left, re.S)[1])
        details = [text(p) for p in re.findall(r'<p>(.*?)</p>', left, re.S)]
        projects.append(f'- [{title}]({SITE}#{m["id"]}): ' + '. '.join(details))

    about = page[re.search(r'<\w+ id="about"', page).start():]
    statement = text(re.search(r'<p data-nosnippet>(.*?)</p>', about, re.S)[1])
    lists = []
    for heading, body in re.findall(r'<h3>(.*?)</h3>(.*?)</div>', about, re.S):
        items = []
        for p in re.findall(r'<p>(.*?)</p>', body, re.S):
            link = re.search(r'<a\s[^>]*href="([^"]+)"[^>]*>(.*?)</a>', p, re.S)
            item = item_text(p)
            if link:
                item = item.replace(text(link[2]), f'[{text(link[2])}]({html.unescape(link[1])})', 1)
            items.append('- ' + item)
        lists.append(f'### {text(heading)}\n\n' + '\n'.join(items))

    contact = [f'- [{text(label)}]({html.unescape(href)})' for href, label in
               re.findall(r'<a href="([^"]+)">(.*?)</a>', re.search(r'<div class="contact">(.*?)</div>', about, re.S)[1])]

    return f"""# Jette Kelholt

> {description}

This is a one-page portfolio. Each work opens at its own address ({SITE}#<work>); the about section is at {SITE}#about. The mailing list form is at the bottom of the about section.

{statement}

## Works

{chr(10).join(projects)}

## About

- [About, exhibitions and contact]({SITE}#about)

{chr(10).join(contact)}

{(chr(10) * 2).join(lists)}
""", len(projects)


def main():
    page, css_size = inline_css(PAGE.read_text())
    headers, hashes = csp_headers(page)
    llms_txt, works = llms(page)
    outputs = {PAGE: page, HEADERS: headers, LLMS: llms_txt}

    if '--check' in sys.argv:
        stale = [p.name for p, content in outputs.items() if not p.exists() or p.read_text() != content]
        if stale:
            print('Out of date, run python3 tools/build.py: ' + ', '.join(stale))
            sys.exit(1)
        print('Build is up to date')
        return

    for path, content in outputs.items():
        path.write_text(content)
    print(f'{css_size} bytes of CSS inlined, {hashes} script hash(es) in _headers, {works} works in llms.txt')


if __name__ == '__main__':
    main()
