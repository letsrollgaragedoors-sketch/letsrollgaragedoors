"""Builds js/search-index.json for the site search (pages + zip codes).

Run from the repo root after pages are added, renamed or edited:
    python tools/build_search_index.py
The zip map is read from each city page's own text, plus EXTRA_ZIPS below
for Austin zip codes that no single city page lists.
"""
import re, json, glob, html, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

SKIP = {'404.html'}
CITY_NOT = {'garage-door-repair-austin.html', 'garage-door-repair-cost-austin.html'}
GUIDES = {
    'garage-door-austin-heat-humidity', 'garage-door-insulated-doors-austin', 'garage-door-maintenance-tips-austin',
    'garage-door-manual-release-austin', 'garage-door-sensor-alignment-austin', 'garage-door-spring-warning-signs-austin',
    'smart-garage-door-openers-austin', 'when-to-replace-garage-door-austin', 'what-breaks-garage-doors-austin-by-season',
    'garage-door-wont-open-close-austin', 'garage-door-troubleshooting-austin', 'garage-door-repair-cost-austin', 'blog',
}
SERVICES = {
    'emergency-garage-door-repair-austin', 'garage-door-cable-repair-austin', 'garage-door-installation-austin',
    'garage-door-opener-repair-austin', 'garage-door-repair-austin', 'garage-door-roller-replacement-austin',
    'garage-door-spring-repair-austin', 'garage-door-tune-up-austin', 'off-track-garage-door-repair-austin',
    'same-day-garage-door-service-austin', 'liftmaster-garage-door-openers-austin', 'liftmaster-599', 'services',
}
NAMES = {'index': 'Home', 'service-areas': 'Service Areas', 'services': 'Services', 'blog': 'Blog', 'gallery': 'Our Work',
         'about': 'About Us', 'coupons': 'Deals', 'giveaway': 'Holiday Giveaway', 'giveaway-rules': 'Giveaway Rules',
         'privacy-policy': 'Privacy Policy', 'warranty-terms': 'Warranty Terms'}

# zip codes for parts of Austin and nearby areas we serve that no city page lists on its own
EXTRA_ZIPS = {
    '78701': 'garage-door-repair-austin', '78705': 'garage-door-repair-austin', '78712': 'garage-door-repair-austin',
    '78719': 'garage-door-repair-austin', '78742': 'garage-door-repair-austin',
    '78751': 'garage-door-repair-north-austin', '78752': 'garage-door-repair-north-austin',
    '78756': 'garage-door-repair-north-austin', '78726': 'garage-door-repair-north-austin',
    '78754': 'garage-door-repair-east-austin', '78617': 'garage-door-repair-east-austin',
    '78736': 'garage-door-repair-south-austin', '78737': 'garage-door-repair-south-austin',
    '78732': 'garage-door-repair-lakeway', '78630': 'garage-door-repair-cedar-park',
}


def rd(p):
    return open(p, encoding='utf8').read()


def text(s):
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s))).strip()


def meta(s, name):
    m = re.search(r'<meta name="%s" content="([^"]*)"' % name, s)
    return html.unescape(m.group(1)).strip() if m else ''


pages, zips, labels = [], {}, {}
for f in sorted(glob.glob('*.html')):
    if f in SKIP:
        continue
    slug = f[:-5]
    s = rd(f)
    if re.search(r'name="robots" content="[^"]*noindex', s):
        continue
    title = text(re.search(r'<title>(.*?)</title>', s, re.S).group(1))
    title = re.split(r'\s+\|\s+', title)[0].strip()
    h1m = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
    h1 = text(h1m.group(1)) if h1m else title
    is_city = f.startswith('garage-door-repair-') and f not in CITY_NOT
    kind = 'Service area' if is_city else 'Guide' if slug in GUIDES else 'Service' if slug in SERVICES else 'Page'
    name = NAMES.get(slug) or (re.sub(r'^Garage Door Repair\s+', '', title).replace(', TX', '').replace(' TX', '').strip() if is_city else title)
    if is_city:
        labels[slug] = name
    kw = meta(s, 'keywords')
    areas = []
    for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        try:
            d = json.loads(m.group(1))
        except Exception:
            continue
        for n in (d.get('@graph', [d]) if isinstance(d, dict) else []):
            if n.get('@type') == 'HomeAndConstructionBusiness':
                areas = [a.get('name', '') for a in n.get('areaServed', []) if isinstance(a, dict)]
    h2 = [text(x) for x in re.findall(r'<h2[^>]*>(.*?)</h2>', s, re.S)][:12]
    h3 = [text(x) for x in re.findall(r'<h3[^>]*>(.*?)</h3>', s[s.index('<main'):s.index('</main>')], re.S)][:30]  # job titles, FAQ questions
    if not is_city:
        areas = []  # service pages list every town in their schema; keep towns searchable on their own page only
    pages.append({'u': '/' if slug == 'index' else '/' + f, 't': name, 'k': kind, 'd': meta(s, 'description')[:170],
                  'w': ' | '.join([h1, kw, ' '.join(areas), ' '.join(h2), ' '.join(h3)]).lower()})
    if is_city:
        body = s[s.index('<main'):s.index('</main>')]
        for z in set(re.findall(r'\b(7[68]\d{3})\b', text(body))):
            zips.setdefault(z, f)

for z, page in EXTRA_ZIPS.items():
    zips.setdefault(z, page + '.html' if not page.endswith('.html') else page)

zmap = {}
for z, f in sorted(zips.items()):
    slug = f[:-5]
    label = labels.get(slug, 'Austin')
    zmap[z] = [label, '/' + f]
out = {'pages': pages, 'zips': zmap}
os.makedirs('js', exist_ok=True)
json.dump(out, open('js/search-index.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('pages:', len(pages), '| zip codes:', len(zmap), '| bytes:', os.path.getsize('js/search-index.json'))
by = {}
for z, (label, u) in zmap.items():
    by.setdefault(label, []).append(z)
for label in sorted(by):
    print('  %-14s %s' % (label, ' '.join(by[label])))
