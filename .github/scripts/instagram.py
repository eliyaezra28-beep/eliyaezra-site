"""Copy the newest Instagram posts into the site, once a day (run by .github/workflows/instagram.yml).

Writes assets/data/ig.json and assets/img/ig/<id>.webp; the homepage section "מהאינסטגרם" reads them.
The pictures are served from the site itself, so a visit never loads anything from Instagram.

The token: the repo secret IG_TOKEN is a token made in the Meta app "eliyaezra site" (Instagram API with Unified
Login). Such a token works only on graph.facebook.com, with the account id instead of "me", and is not renewed here.
"""
import json, os, sys, urllib.parse, urllib.request
from datetime import datetime, timezone
from io import BytesIO
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
API = os.environ.get('IG_API', 'https://graph.facebook.com')
ACCOUNT = '17841403607511117'      # the Instagram account eliyaezraofficial
SECRET = os.environ.get('IG_TOKEN', '').strip()
DATA = os.path.join(ROOT, 'assets', 'data', 'ig.json')
IMG = os.path.join(ROOT, 'assets', 'img', 'ig')
KEEP, W, H = 8, 600, 750          # 8 newest posts, 4:5 pictures like the Instagram grid


def get(path, **q):
    url = f'{API}/{path}?{urllib.parse.urlencode(q)}'
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)


def main():
    if not SECRET:
        print('IG_TOKEN is not set yet: nothing to do'); return
    me = get(ACCOUNT, fields='username', access_token=SECRET)
    posts = get(f'{ACCOUNT}/media', fields='id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp',
                limit=20, access_token=SECRET).get('data', [])
    os.makedirs(IMG, exist_ok=True)
    items = []
    for p in posts:
        src = p.get('thumbnail_url') if p.get('media_type') == 'VIDEO' else p.get('media_url')
        if not src or not p.get('permalink'):
            continue
        out = os.path.join(IMG, p['id'] + '.webp')
        if not os.path.exists(out):
            try:
                with urllib.request.urlopen(src, timeout=30) as r:
                    im = Image.open(BytesIO(r.read())).convert('RGB')
            except Exception as e:
                print('skipped', p['id'], e); continue
            s = max(W / im.width, H / im.height)            # cover 600x750, cut from the centre
            im = im.resize((max(W, round(im.width * s)), max(H, round(im.height * s))), Image.LANCZOS)
            x, y = (im.width - W) // 2, (im.height - H) // 2
            im.crop((x, y, x + W, y + H)).save(out, 'WEBP', quality=78, method=6)
        kind = 'reel' if p.get('media_type') == 'VIDEO' else 'album' if p.get('media_type') == 'CAROUSEL_ALBUM' else 'photo'
        cap = ' '.join((p.get('caption') or '').split())
        items.append({'id': p['id'], 'url': p['permalink'], 'img': f'/assets/img/ig/{p["id"]}.webp', 'type': kind,
                      'date': p.get('timestamp', '')[:10], 'alt': cap[:140]})
        if len(items) == KEEP:
            break
    keep = {i['id'] + '.webp' for i in items}
    for f in os.listdir(IMG):                                 # pictures of posts no longer among the newest
        if f not in keep:
            os.remove(os.path.join(IMG, f))
    data = {'account': me.get('username', ''), 'items': items}
    old = json.load(open(DATA)) if os.path.exists(DATA) else None
    if data != old:
        os.makedirs(os.path.dirname(DATA), exist_ok=True)
        json.dump(data, open(DATA, 'w'), ensure_ascii=False, indent=1)
        print(len(items), 'posts written, newest', items[0]['date'] if items else '-')
    else:
        print('no new posts')


if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as e:
        print('Instagram answered', e.code, e.read().decode(errors='replace')[:400]); sys.exit(1)
