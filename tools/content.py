#!/usr/bin/env python3
"""
CONTENT - writes the projects and the about section into index.html from the
files in content/, edited with Pages CMS (the forms are set in .pages.yml) or
by hand.

    python3 tools/content.py

Then run tools/images.py (srcset, sizes, placeholders of the <img> tags written
here) and tools/build.py. The GitHub Action (.github/workflows/build.yml) runs
all three after every content change.

  sitemap.xml             its date is set to today whenever the page changes
  content/site.json       page title, description, share-image text and the
                          structured data for search engines (the
                          share image itself is resized by tools/images.py)
  content/projects.json   the projects, in page order
  content/about.json      portrait, name, contact, statement and the four lists

Only what's between the <!-- content:... --> comments in index.html is
written: edit the content files, not those parts of the page.

A project's images are a plain list of paths (the CMS shows them as a grid of
thumbnails); 'image_descriptions' pairs some of them with their alt text; 'cover' is the number of the home-page image and 'credits' the
caption under the last image.

List items are plain fields (title, link, place, date) so the CMS can show
their titles in the collapsed list.

Rich text (project texts) arrives as HTML from the CMS editor; only
paragraphs, links, bold, italic and underline are kept (headings and list
items become paragraphs, images and tables are dropped), so a paste from
elsewhere can't bring its styling or scripts into the page.
"""
import datetime
import html
import json
import re
import unicodedata
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / 'index.html'
PROJECTS = ROOT / 'content' / 'projects.json'
ABOUT = ROOT / 'content' / 'about.json'
SITE = ROOT / 'content' / 'site.json'
SITEMAP = ROOT / 'sitemap.xml'
URL = 'https://jettekelholt.com/'

# the four lists of the about section, top to bottom, and where their dates go
LISTS = [('on_view', 'after'), ('upcoming', 'after'), ('studies', 'before'), ('exhibitions', 'before')]


def esc(s):
    return html.escape(str(s or '').strip(), quote=False)


def attr(s):
    return html.escape(str(s or '').strip(), quote=True)


def media_path(src):
    # the CMS writes the public path (/media/...); the page uses media/... (relative)
    return str(src or '').strip().lstrip('/')


def slug(text):
    text = unicodedata.normalize('NFKD', str(text)).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')


def indent(block, spaces):
    pad = ' ' * spaces
    return '\n'.join(pad + line if line else line for line in block.split('\n'))


# Rich text --------------------------------------------------------------------

class RichText(HTMLParser):
    """HTML from the editor -> paragraphs of text with a, em/i, strong/b, u, br."""
    INLINE = {'em', 'i', 'strong', 'b', 'u'}
    BLOCK = {'p', 'div', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'tr', 'pre'}
    SKIP = {'script', 'style', 'template', 'iframe', 'object', 'svg'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.paragraphs, self.current, self.open, self.skipping = [], [], [], 0

    def end_paragraph(self):
        for tag in reversed(self.open):
            self.current.append(f'</{tag}>')
        self.open = []
        text = re.sub(r'\s+', ' ', ''.join(self.current)).strip()
        text = re.sub(r'^(<br>\s*)+|(\s*<br>)+$', '', text)
        if re.sub(r'<[^>]+>', '', text).strip():
            self.paragraphs.append(text)
        self.current = []

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skipping += 1
        elif self.skipping:
            return
        elif tag in self.BLOCK:
            self.end_paragraph()
        elif tag == 'br':
            self.current.append('<br>')
        elif tag in self.INLINE:
            self.current.append(f'<{tag}>')
            self.open.append(tag)
        elif tag == 'a':
            href = (dict(attrs).get('href') or '').strip()
            if re.match(r'^(https?:|mailto:|#|/)', href):
                self.current.append(f'<a href="{attr(href)}">')
                self.open.append('a')

    def handle_endtag(self, tag):
        if tag in self.SKIP:
            self.skipping = max(0, self.skipping - 1)
        elif self.skipping:
            return
        elif tag in self.BLOCK:
            self.end_paragraph()
        elif tag in self.open:
            while self.open:
                last = self.open.pop()
                self.current.append(f'</{last}>')
                if last == tag:
                    break

    def handle_data(self, data):
        if not self.skipping:
            self.current.append(html.escape(data, quote=False))


def rich_paragraphs(value):
    parser = RichText()
    parser.feed(str(value or ''))
    parser.close()
    parser.end_paragraph()
    return parser.paragraphs


# Projects ---------------------------------------------------------------------

def load_projects():
    projects, seen = [], set()
    for n, p in enumerate(json.loads(PROJECTS.read_text()).get('projects') or [], 1):
        title = str(p.get('title') or '').strip()
        images = [media_path(i) for i in p.get('images') or [] if media_path(i)]
        if not title or not images:
            print(f'content/projects.json: project {n} ({title or "no title"}) has no '
                  f'{"images" if title else "title"}, left out')
            continue
        anchor = slug(p.get('anchor') or title) or f'project-{n}'
        while anchor in seen:
            anchor += '-2'
        seen.add(anchor)
        projects.append({**p, 'title': title, 'images': images, 'id': anchor})
    return projects


def cover_index(project):
    # 'cover' counts from 1; a missing or out-of-range number means the first image
    try:
        n = int(float(project.get('cover'))) - 1
    except (TypeError, ValueError):
        return 0
    return n if 0 <= n < len(project['images']) else 0


def image_alts(p):
    # 'image_descriptions': an image picked from the project's own and its text
    # (a cover with none gets the project title, in tools/images.py)
    alts = {}
    for d in p.get('image_descriptions') or []:
        image, text = media_path(d.get('image')), ' '.join(str(d.get('text') or '').split())
        if not image or not text:
            continue
        if image not in p['images']:
            print(f'content/projects.json: {p["title"]}: the description of {image} '
                  f'is for an image that is not in the project, left out')
            continue
        alts[image] = text
    return alts


def render_project(p):
    title = esc(p['title'])
    cover = cover_index(p)
    alts = image_alts(p)
    cells = []
    last = len(p['images']) - 1
    for n, image in enumerate(p['images']):
        caption = esc(p.get('credits')) if n == last else ''
        vert = (f'    <div class="vert-title" aria-hidden="true">\n'
                f'        <h3>{title}</h3>\n'
                f'    </div>\n') if n == cover else ''
        cells.append(f'<div class="carousel-cell">\n{vert}'
                     f'    <figure>\n'
                     f'        <img src="{attr(image)}" alt="{attr(alts.get(image))}">\n'
                     f'        <figcaption>{caption}</figcaption>\n'
                     f'    </figure>\n'
                     f'</div>')

    # one line each on the page, even if typed over several lines in the text box
    details = [' '.join(str(p.get(k) or '').split()) for k in ('materials', 'place', 'year')]
    details = [d for d in details if d]
    left = '\n'.join([f'<h2>{title}</h2>'] + [f'<p>{esc(d)}</p>' for d in details])

    right = '\n'.join(f'<p>{t}</p>' for t in rich_paragraphs(p.get('text')))
    right = f'\n    <div class="col-Right">\n{indent(right, 8)}\n    </div>' if right else ''

    return (f'<div id="{p["id"]}" class="project" data-number-desktop="{cover + 1}">\n'
            f'    <div class="main-carousel">\n'
            + indent('\n'.join(cells), 8) + '\n'
            f'    </div>\n\n'
            f'    <div class="project-text">\n'
            f'        <div class="col-Left">\n'
            + indent(left, 12) + '\n'
            f'        </div>{right}\n'
            f'    </div>\n'
            f'</div>')


def render_index(projects):
    return '\n'.join(f'<a href="#{p["id"]}">\n    <h2>{esc(p["title"])}</h2>\n</a>' for p in projects)


# About ------------------------------------------------------------------------

def render_portrait(about):
    return f'<img src="{attr(media_path(about.get("portrait")))}" alt="{attr(about.get("portrait_alt"))}">'


def render_about_left(about):
    contact = []
    if str(about.get('email') or '').strip():
        contact.append(f'<a href="mailto:{attr(about["email"])}">{esc(about["email"])}</a>')
    handle = str(about.get('instagram') or '').strip().lstrip('@')
    if handle:
        contact.append(f'<a href="https://www.instagram.com/{attr(handle)}/">@{esc(handle)}</a>')
    statement = '\n'.join(esc(line) for line in str(about.get('statement') or '').splitlines() if line.strip())
    return (f'<div>\n'
            f'    <h2 id="about-name">{esc(about.get("name"))}</h2>\n'
            f'    <span class="about-born">{esc(about.get("born"))}</span>\n'
            f'</div>\n'
            f'<div class="contact">\n'
            + indent('\n'.join(contact), 4) + '\n'
            f'</div>\n\n'
            f'<!-- data-nosnippet: Google shows the meta description instead of this paragraph -->\n'
            f'<p data-nosnippet>\n'
            + indent(statement, 4) + '\n'
            f'</p>')


def render_item(item, dates):
    # "title, place": the title is the link when there is one
    title, link, place = esc(item.get('title')), str(item.get('link') or '').strip(), esc(item.get('place'))
    if not title:
        return None
    if re.match(r'^(https?:|mailto:)', link):
        title = f'<a href="{attr(link)}">{title}</a>'
    text = f'{title}, {place}' if place else title
    date = esc(item.get('date'))
    if not date:
        return f'<p>{text}</p>'
    return f'<p><span>{date}</span> {text}</p>' if dates == 'before' else f'<p>{text} <span>{date}</span></p>'


def render_about_right(about):
    blocks = []
    for key, dates in LISTS:
        section = about.get(key) or {}
        items = [i for i in (render_item(item, dates) for item in section.get('items') or []) if i]
        if not items:
            continue
        blocks.append(f'<div>\n'
                      f'    <h3>{esc(section.get("heading"))}</h3>\n'
                      + indent('\n'.join(items), 4) + '\n'
                      f'</div>')
    return '\n'.join(blocks)


# Head -------------------------------------------------------------------------

def render_meta(site, about):
    # title and description for search results; the og: copies for link previews
    title = ' '.join(str(site.get('title') or about.get('name') or '').split())
    description = ' '.join(str(site.get('description') or '').split())
    lines = [f'<title>{esc(title)}</title>',
             f'<meta name="description" content="{attr(description)}">',
             f'<meta property="og:title" content="{attr(title)}">',
             f'<meta property="og:site_name" content="{attr(about.get("name") or title)}">',
             f'<meta property="og:description" content="{attr(description)}">']
    alt = ' '.join(str(site.get('share_image_alt') or '').split())
    if alt and site.get('share_image'):
        lines.append(f'<meta property="og:image:alt" content="{attr(alt)}">')
    return '\n'.join(lines)


def plain(s):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', str(s or ''))).split())


def render_schema(site, about, projects):
    # schema.org Person with the works: what Google can show about Jette
    person = {'@context': 'https://schema.org', '@type': 'Person',
              'name': plain(about.get('name')), 'url': URL}
    if site.get('job_title'):
        person['jobTitle'] = plain(site['job_title'])
    if site.get('description'):
        person['description'] = plain(site['description'])
    born = plain(about.get('born'))
    year = re.search(r'\b(\d{4})\b', born)
    if year:
        person['birthDate'] = year[1]
    place = re.sub(r'[,\s]*\b\d{4}\b[,\s]*', ' ', born).strip(' ,')
    if place:
        person['birthPlace'] = {'@type': 'Place', 'name': place}
    if about.get('email'):
        person['email'] = 'mailto:' + plain(about['email'])
    schools = [{'@type': 'CollegeOrUniversity', 'name': plain(s['name']),
                **({'url': s['link'].strip()} if (s.get('link') or '').strip() else {})}
               for s in site.get('studied_at') or [] if (s.get('name') or '').strip()]
    if schools:
        person['alumniOf'] = schools[0] if len(schools) == 1 else schools
    same = []
    if about.get('instagram'):
        same.append('https://www.instagram.com/' + plain(about['instagram']).lstrip('@').strip('/') + '/')
    same += [u.strip() for u in site.get('other_profiles') or [] if (u or '').strip()]
    if same:
        person['sameAs'] = same
    works = []
    for p in projects:
        work = {'@type': 'VisualArtwork', 'name': plain(p['title']), 'url': f'{URL}#{p["id"]}'}
        if p.get('year'):
            work['dateCreated'] = plain(p['year'])
        if p.get('materials'):
            work['artMedium'] = plain(p['materials'])
        work['image'] = URL + quote(media_path(p['images'][cover_index(p)]))
        works.append(work)
    if works:
        person['workExample'] = works
    data = json.dumps(person, indent=4, ensure_ascii=False).replace('</', '<\\/')
    return '<script type="application/ld+json">\n' + data + '\n</script>'


def update_sitemap():
    # the page changed: tell search engines when
    today = datetime.date.today().isoformat()
    s = SITEMAP.read_text()
    SITEMAP.write_text(re.sub(r'<lastmod>[^<]*</lastmod>', f'<lastmod>{today}</lastmod>', s, count=1))


# Page -------------------------------------------------------------------------

def fill(page, name, block, spaces):
    marker = re.compile(rf'(<!-- content:{name} [^>]*-->\n).*?(\n[ \t]*<!-- /content:{name} -->)', re.S)
    if not marker.search(page):
        raise SystemExit(f'index.html: no <!-- content:{name} --> block')
    return marker.sub(lambda m: m[1] + indent(block, spaces) + m[2], page, count=1)


def render(page):
    projects = load_projects()
    if not projects:
        raise SystemExit('content/projects.json: no project with a title and images')
    about = json.loads(ABOUT.read_text())
    site = json.loads(SITE.read_text())
    page = fill(page, 'meta', render_meta(site, about), 4)
    page = fill(page, 'schema', render_schema(site, about, projects), 4)
    page = fill(page, 'index', render_index(projects), 20)
    page = fill(page, 'works', '\n\n'.join(render_project(p) for p in projects), 16)
    page = fill(page, 'portrait', render_portrait(about), 20)
    page = fill(page, 'about', render_about_left(about), 16)
    page = fill(page, 'shows', render_about_right(about), 16)
    return page, len(projects)


def main():
    before = PAGE.read_text()
    page, count = render(before)
    if page != before:
        PAGE.write_text(page)
        update_sitemap()
    print(f'{count} projects and the about section written into index.html')


if __name__ == '__main__':
    main()
