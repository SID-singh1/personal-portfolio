# Regenerates public/og.png (link-preview image) and public/apple-touch-icon.png.
# Usage (from the repo root, Windows fonts): python scripts/make_og_image.py public
# Update the text/stats below when profile.js changes.
import sys, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
out = sys.argv[1]
F = 'C:/Windows/Fonts/'
def f(name, size): return ImageFont.truetype(F + name, size)
W, H = 1200, 630
S = 2  # supersample
img = Image.new('RGB', (W*S, H*S), '#09090b')
d = ImageDraw.Draw(img)
# dot grid
for y in range(0, H*S, 24*S):
    for x in range(0, W*S, 24*S):
        d.ellipse([x, y, x+2*S, y+2*S], fill='#16161a')
# glow
glow = Image.new('RGB', (W*S, H*S), '#000000')
gd = ImageDraw.Draw(glow)
gd.ellipse([-200*S, -420*S, 900*S, 260*S], fill='#0b3b45')
gd.ellipse([800*S, 300*S, 1500*S, 900*S], fill='#14212e')
glow = glow.filter(ImageFilter.GaussianBlur(160*S))
img = Image.blend(img, Image.composite(glow, img, glow.convert('L').point(lambda v: 255)), 0.55)
d = ImageDraw.Draw(img)

# network (right side)
layers = [7, 6, 5, 4, 3]
x0, x1, yc, span = 850, 1120, 215, 270
pts = []
for li, n in enumerate(layers):
    x = x0 + (x1 - x0) * li / (len(layers) - 1)
    pts.append([(x, yc - span/2 + span*(i+0.5)/n) for i in range(n)])
for li in range(len(layers)-1):
    for a in pts[li]:
        for b in pts[li+1]:
            d.line([a[0]*S, a[1]*S, b[0]*S, b[1]*S], fill='#1d2a30', width=S)
path = [pts[0][3], pts[1][2], pts[2][2], pts[3][1], pts[4][1]]
for a, b in zip(path, path[1:]):
    d.line([a[0]*S, a[1]*S, b[0]*S, b[1]*S], fill='#22d3ee', width=3*S)
for li, layer in enumerate(pts):
    for (x, y) in layer:
        on = (x, y) in path
        col = ('#34d399' if li == len(pts)-1 else '#22d3ee') if on else '#2a2f36'
        r = 7 if on else 5
        d.ellipse([(x-r)*S, (y-r)*S, (x+r)*S, (y+r)*S], fill=col)
mono = f('consola.ttf', 17*S)
d.text((x0*S, (yc+span/2+18)*S), 'teacher 95.1%  →  student 97.9%', font=mono, fill='#8a8f98')
d.text((x0*S, (yc+span/2+46)*S), 'distilled + INT8 · 2.9 MB', font=mono, fill='#5b6068')

# pill
px, py = 72, 70
pill = f('consola.ttf', 19*S)
txt = 'Open to full-time roles · Bengaluru · remote'
tw = d.textlength(txt, font=pill) / S
d.rounded_rectangle([px*S, py*S, (px+tw+52)*S, (py+38)*S], radius=19*S, fill='#0b1f18', outline='#1f5f47', width=S)
d.ellipse([(px+18)*S, (py+15)*S, (px+26)*S, (py+23)*S], fill='#34d399')
d.text(((px+36)*S, (py+8)*S), txt, font=pill, fill='#6ee7b7')

d.text((70*S, 132*S), 'Siddhant Singh', font=f('segoeuib.ttf', 92*S), fill='#ffffff')
d.text((74*S, 250*S), 'AI/ML & Backend Engineer', font=f('segoeuisl.ttf', 44*S), fill='#67e8f9')
tag = f('segoeui.ttf', 25*S)
d.text((74*S, 322*S), 'I make models small and fast enough to run on a phone,', font=tag, fill='#c4c4c8')
d.text((74*S, 356*S), 'and build the production backends around them.', font=tag, fill='#c4c4c8')

# stats
stats = [('Samsung R&D', 'AI/ML research intern'), ('97.9%', 'on-device · 2.9 MB'), ('1837', 'LeetCode · 700+ solved'), ('8.99', 'CGPA · B.Tech CSE, VIT')]
bx, by, bw, bh, gap = 72, 446, 252, 112, 12
for i, (v, l) in enumerate(stats):
    x = bx + i*(bw+gap)
    d.rounded_rectangle([x*S, by*S, (x+bw)*S, (by+bh)*S], radius=12*S, fill='#0e0e12', outline='#26262b', width=S)
    d.text(((x+20)*S, (by+18)*S), v, font=f('consolab.ttf', 34*S), fill='#ffffff')
    d.text(((x+20)*S, (by+68)*S), l, font=f('segoeui.ttf', 19*S), fill='#9a9aa2')

img = img.resize((W, H), Image.LANCZOS)
img.save(out + '/og.png', optimize=True)

# apple-touch-icon 180 + favicon png 32
ic = Image.new('RGB', (180*4, 180*4), '#09090b')
idr = ImageDraw.Draw(ic)
idr.rounded_rectangle([40*4, 40*4, 140*4, 140*4], radius=16*4, outline='#22d3ee', width=7*4, fill='#0a1620')
idr.ellipse([76*4, 76*4, 104*4, 104*4], fill='#22d3ee')
for a, b in [((90, 14), (90, 40)), ((90, 140), (90, 166)), ((14, 90), (40, 90)), ((140, 90), (166, 90))]:
    idr.line([a[0]*4, a[1]*4, b[0]*4, b[1]*4], fill='#22d3ee', width=7*4)
ic.resize((180, 180), Image.LANCZOS).save(out + '/apple-touch-icon.png', optimize=True)
print('done')
