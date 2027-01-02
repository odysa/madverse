"""Build the addition west of the campus survey: University Avenue, Hilldale and Sheboygan Avenue.
Run from the repository root. See tests/hilldale-references.md for the inputs.
python3 scripts/hilldale.py osm.json lidar-folder [west north south]
"""
import gzip
import json
import random
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
import laspy
import numpy as np
import pyproj
import shapely as S
from rasterio.features import rasterize
from rasterio.fill import fillnodata
from rasterio.transform import Affine
from scipy.ndimage import gaussian_filter, maximum_filter, median_filter
from shapely.geometry.polygon import orient
from grid import project

EAST = -3584
WEST, NORTH, SOUTH = map(int, sys.argv[3:6]) if len(sys.argv) > 3 else (-5760, -128, 768)
PAD = 12            # metres of lidar kept around the rectangle
STEP = 4            # metres between the stored elevation samples
LAKE = 259.04       # the lake level of scripts/compile.py
rect = S.box(WEST, NORTH, EAST, SOUTH)
x0, z0 = WEST-PAD, NORTH-PAD
w, h = EAST+PAD-x0, SOUTH+PAD-z0

# --- Lidar on a 1 m grid, with the filters of scripts/cloud.py ---
ground = np.zeros((h+1, w+1), np.float32)
count, canopy, roofs = (np.zeros_like(ground) for _ in range(3))
to_geo = pyproj.Transformer.from_crs(3857, 4326, always_xy=True)
for f in sorted(Path(sys.argv[2]).glob('*.laz')):
    block = laspy.read(f, laz_backend=laspy.LazBackend.Lazrs)
    x, z = project(*to_geo.transform(np.array(block.x), np.array(block.y)))
    x, z = np.rint(x-x0).astype(int), np.rint(z-z0).astype(int)
    y, kind = np.array(block.z, np.float32), np.array(block.classification)
    match = (x >= 0) & (x <= w) & (z >= 0) & (z <= h) & (y > 230) & (y < 405)
    g = match & (kind == 2)
    np.add.at(ground, (z[g], x[g]), y[g])
    np.add.at(count, (z[g], x[g]), 1)
    for grid, code in ((canopy, 5), (roofs, 6)):
        r = match & (kind == code)
        np.maximum.at(grid, (z[r], x[r]), y[r])
ground /= np.maximum(count, 1)
print('ground cells measured', round(float((count > 0).mean()), 3))
ground = fillnodata(ground, mask=(count > 0).astype('uint8'), max_search_distance=90, smoothing_iterations=2)
assert ground.min() > 230, 'hole in the terrain'
ground = gaussian_filter(median_filter(ground, size=3), 1.07)-LAKE
canopy = np.maximum(canopy-LAKE-ground, 0)
roofs -= LAKE

def alt(x, z):
    return float(ground[min(h, max(0, round(z)-z0)), min(w, max(0, round(x)-x0))])

# The two surveys overlap for PAD metres east of the seam.
city = json.loads(gzip.decompress(Path('public/world/campus.gz').read_bytes()))
bx, bz, bX, bZ = city['bounds']
cols = (bX-bx)//2+1
survey = np.cumsum(np.frombuffer(gzip.decompress(Path('public/world/height.gz').read_bytes()), '<i2').reshape(-1, cols), axis=1)/100
rows = range(NORTH, SOUTH+1, 2)
gap = np.array([[alt(x, z)-survey[(z-bz)//2, (x-bx)//2] for x in range(EAST, EAST+PAD-2, 2)] for z in rows])
print('seam against the campus survey, m: median %.3f, 95%% within %.3f, max %.3f' % (
    np.median(gap), np.quantile(abs(gap), .95), abs(gap).max()))

# --- Map features, with the rules of scripts/compile.py ---
osm = json.loads(Path(sys.argv[1]).read_text())

# The game has no bridges here. Where the avenue leaves the ground to cross the
# railroad, it comes down a bank of its own at 6% and climbs again at the end.
SPANS = {30741905, 251091441}
deck = S.line_merge(S.union_all([S.LineString([project(q['lon'], q['lat']) for q in o['geometry']])
                                 for o in osm['elements'] if o['id'] in SPANS and o.get('geometry')]))
if deck.geom_type == 'LineString' and deck.intersects(rect):
    a, c, A, C = (int(round(v)) for v in deck.buffer(26).bounds)
    X, Z = np.meshgrid(np.arange(max(a, x0), min(A, x0+w)+1), np.arange(max(c, z0), min(C, z0+h)+1))
    spot = S.points(X, Z)
    side, run = S.distance(deck, spot), S.line_locate_point(deck, spot)
    ends = [float(ground[round(z)-z0, round(x)-x0]) for x, z in (deck.coords[0], deck.coords[-1])]
    bank = np.maximum(ends[0]-.06*run, ends[1]-.06*(deck.length-run))-.5*np.maximum(side-9, 0)
    near = np.s_[Z[0, 0]-z0:Z[-1, 0]-z0+1, X[0, 0]-x0:X[0, -1]-x0+1]
    ground[near] = np.maximum(ground[near], bank)
seams = [(p[i], p[i+1]) for *_, p in city['roads'] for i in (0, len(p)-2) if p[i] == EAST]

def flat(points, snap=False):
    out = []
    for a, b in points:
        x, z = round(a, 1), round(b, 1)
        if snap and x == EAST and seams:
            near = min(seams, key=lambda p: abs(z-p[1]))
            if abs(near[1]-z) < .35:
                z = near[1]
        if out[-2:] != [x, z]:
            out += [x, z]
    return out

def rings(poly):
    poly = orient(poly, sign=1)
    return [flat(poly.exterior.coords[:-1])]+[flat(r.coords[:-1]) for r in poly.interiors if S.Polygon(r).area > 6]

def polygons(g):
    if g.geom_type == 'Polygon' and not g.is_empty:
        yield g
    elif hasattr(g, 'geoms'):
        for a in g.geoms:
            yield from polygons(a)

def size(v, default):
    a = re.match('[0-9.]+', str(v)) if v is not None else None
    return round(float(a[0])*(.3048 if 'ft' in v or "'" in v else 1), 2) if a else default

def raster(shapes):
    if not shapes:
        return np.zeros_like(ground, 'uint8')
    return rasterize(shapes, out_shape=ground.shape, transform=Affine.translation(x0-.5, z0-.5), dtype='uint8')

def surface(t):
    a, n, l, s = (t.get(k) for k in ('amenity', 'natural', 'leisure', 'surface'))
    if l in ('pitch', 'track'):
        return 7 if t.get('sport') in ('tennis', 'basketball') or l == 'track' else 0
    if n in ('wood', 'scrub') or t.get('landuse') == 'forest':
        return 6
    if l == 'garden':
        return 5
    if a == 'parking' and t.get('parking', 'surface') in ('surface', 'yes', 'lane'):
        return 2
    if t.get('highway') and t.get('area') == 'yes':
        return 3 if s in ('paving_stones', 'bricks', 'brick') else 2 if s == 'asphalt' else 1
    return 0 if t.get('landuse') == 'grass' and s is None else -1

def road(t):
    k = t.get('highway')
    if t.get('railway') == 'rail':
        return 7, 3, 4
    if not k or k in ('construction', 'proposed', 'platform', 'elevator', 'bus_stop', 'corridor') or t.get('area', 'no') != 'no':
        return
    if t.get('indoor') == 'yes' or t.get('tunnel') in ('yes', 'building_passage') or t.get('layer') in ('-1', '-2') or t.get('access') == 'no':
        return
    lanes = size(t.get('lanes'), 0)
    if k in ('tertiary', 'secondary', 'primary', 'trunk'):
        code, width = 1, max(7, (lanes or (2 if k == 'tertiary' else 3))*3.13+.55)
    elif k in ('residential', 'unclassified', 'living_street') or k.endswith('_link'):
        code, width = 2, 5 if t.get('oneway') == 'yes' else 7.45
    elif k == 'service':
        code, width = 3, 3.35 if t.get('service') == 'driveway' else 4.7
    elif 'crossing' in (t.get('footway'), t.get('cycleway')):
        code, width = 5, 2.5
    elif k == 'cycleway' or t.get('bicycle') == 'designated':
        code, width = 4, 3.55
    elif k == 'steps':
        code, width = 6, 2.75
    elif k in ('footway', 'path', 'pedestrian'):
        code, width = (8, 1.75) if k == 'path' else (0, 4.4 if k == 'pedestrian' else 2.3)
    else:
        return
    s = t.get('surface')
    m = 2 if code in (1, 2, 3, 4) else 4 if code == 8 else 1
    if s in ('paving_stones', 'bricks', 'brick', 'sett'):
        m = 3
    elif s in ('dirt', 'gravel', 'compacted', 'ground', 'fine_gravel', 'unpaved'):
        m = 4
    elif s and s.startswith('concrete') and code not in (1, 2):
        m = 1
    elif s == 'asphalt':
        m = 2
    if t.get('width'):
        width = min(30, max(.9, size(t['width'], width)))
    if t.get('name') == 'University Avenue' and code in (1, 2):
        width = max(8, width)
    return code, round(width, 1), m

shapes, lines = [], []
for o in osm['elements']:
    t = o.get('tags', {})
    if o['type'] == 'way':
        p = [project(q['lon'], q['lat']) for q in o['geometry']]
        if len(p) > 1:
            lines.append((o['id'], t, p))
        if len(p) > 3 and p[0] == p[-1]:
            shapes += [(o['id'], t, q) for q in polygons(S.make_valid(S.Polygon(p)))]
    elif o['type'] == 'relation' and t.get('type') == 'multipolygon':
        part = {r: S.union_all([S.make_valid(q) for q in S.polygonize([S.line_merge(S.MultiLineString(
            [[project(q['lon'], q['lat']) for q in m['geometry']] for m in o['members'] if m.get('role') == r and m.get('geometry')]))]).geoms])
            for r in ('outer', 'inner')}
        shapes += [(-o['id'], t, q) for q in polygons(part['outer'].difference(part['inner']))]

# Hilldale's shops are mapped as parts of its long buildings. Two of them are
# also tagged as buildings, and one untagged shop is drawn as a building only.
# The hotel is newer than the lidar. Booking sites list 11 floors, and a street
# photo shows a tower at the west end. The low wing's height is a guess.
HOTEL, TOWER_EDGE, TOWER, WING = 545369207, -4493, 34.7, 7.6
# So are two buildings of Madison Yards without a height on the map. They are
# estimates from street photographs: five decks, and a shop of two tall floors.
NEWER = {1175813037: ('15.5', '5'), 415934753: ('9.2', '2')}
def tenancy(t):
    return 'building:part' in t and 'indoor' not in t and 'leisure' not in t or t.get('leisure') == 'fitness_centre' and 'indoor' not in t
tenants = [(t, p) for _, t, p in shapes if tenancy(t)]
malls = {i: p for i, t, p in shapes if t.get('building') and 'building:part' not in t
         and sum(q.intersection(p).area > .9*q.area for _, q in tenants) > 1}
inner = {i for i, t, p in shapes if t.get('building') and any(i != j and p.intersection(q).area > .9*p.area for j, q in malls.items())}
tenants += [(t, p) for i, t, p in shapes if i in inner and not tenancy(t)]

# A shop mapped only as a point names the unit that it is in.
for o in osm['elements']:
    t = o.get('tags', {})
    if o['type'] == 'node' and t.get('name') and ('shop' in t or 'amenity' in t):
        at = S.Point(project(o['lon'], o['lat']))
        for u, q in tenants:
            if 'name' not in u and u.get('building:part') == ('retail' if 'shop' in t else t['amenity']) and q.distance(at) < 1.5:
                u.update(name=t['name'], **{k: t[k] for k in ('shop', 'amenity') if k in t})

def returns(p, base):
    """Heights of the roof returns over a footprint."""
    a, c, A, C = (int(round(v)) for v in p.bounds)
    a, c = max(a, x0), max(c, z0)
    part = roofs[c-z0:C-z0+1, a-x0:A-x0+1]
    iz, ix = np.where((part > base+2) & (part < base+110))
    return part[iz, ix][S.contains_xy(p, ix+a, iz+c)]-base

def outlines(i, t, p):
    if i == HOTEL:
        a, c, A, C = p.bounds
        return [(i, {**t, 'height': str(y)}, q) for box, y in ((S.box(a, c, TOWER_EDGE, C), TOWER), (S.box(TOWER_EDGE, c, A, C), WING))
                for q in polygons(p.intersection(box))]
    if i in NEWER:
        t = {**t, **dict(zip(('height', 'building:levels'), NEWER[i]))}
    if i not in malls:
        return [(i, t, p)]
    base = max(.25, float(np.median([alt(*q) for q in p.exterior.coords])))
    return [(i, t, q) for q in volumes(p, base)]

def volumes(p, base):
    """Split a mall where its roof steps: the department store, the former cinema and the low shops between them."""
    steps = []
    for _, q in tenants:
        if q.intersection(p).area > .9*q.area:
            y = returns(q, base)
            if len(y) > .3*q.area:
                steps.append((float(np.median(y)), q))
    if not steps or max(y for y, _ in steps)-min(y for y, _ in steps) < 2:
        return [p]
    cut = (max(y for y, _ in steps)+min(y for y, _ in steps))/2
    # Close the slivers between neighbouring shops. What is left belongs to the low part.
    high = [S.union_all([q.buffer(.3, join_style='mitre') for y, q in steps if y > cut]).intersection(p)]
    return [q for s in (high[0], p.difference(high[0])) for q in polygons(s.buffer(-.4, join_style='mitre').buffer(.4, join_style='mitre')) if q.area > 9]

out = {k: [] for k in ('buildings', 'roads', 'areas', 'trees', 'props', 'walls', 'gardens', 'crossings', 'oneway', 'shops')}
blockers, paved, estimated = [], [], []
footprints = []
for i, t, poly in shapes:
    b = t.get('building', '')
    if i in inner or 'building:part' in t:
        continue
    footprints += outlines(i, t, poly)
for i, t, poly in footprints:
    b = t.get('building', '')
    if b and b not in ('no', 'construction', 'roof', 'carport', 'proposed', 'canopy') and t.get('location') != 'underground' and poly.area > 9:
        if not poly.intersects(rect):
            continue
        p = poly.simplify(.32 if poly.area > 850 else .23)
        base = max(.25, float(np.median([alt(*q) for q in p.exterior.coords])))
        found = returns(p, base)
        y = float(np.percentile(found, 46)) if len(found) > max(8, .05*p.area) else 0
        seen, tall = y, size(t.get('height'), 0)
        floors = int(size(t.get('building:levels'), 0))
        storey = 3.23 if b in ('house', 'apartments', 'residential', 'dormitory', 'detached') else 3.96
        if tall:
            y = tall
        elif floors and not floors*2.6 <= y <= floors*5.2+3:
            y = floors*storey+.6
        if not y:
            y = storey*(1 if p.area < 125 or b in ('garages', 'garage', 'shed', 'service') else 2 if p.area < 340 or b == 'house' else 3)+.28
        if not seen:
            estimated.append((i, t.get('name', b), round(y, 1)))
        floors = floors or max(1, min(23, round((y-.4)/storey)))
        out['buildings'].append([i, t.get('name', '') if p.area > 100 else '', b, round(base, 2), round(max(y, 2.8), 2), floors,
                                 rings(p), t.get('building:material') or t.get('building:colour', ''), t.get('roof:shape', '')])
        blockers.append(p.buffer(.55))
        continue
    c = surface(t)
    if c < 0:
        continue
    for p in polygons(poly.intersection(rect)):
        if p.area < 1:
            continue
        p = p.simplify(.12 if c in (1, 3) else .35)
        out['areas'].append([c, rings(p)])
        if c == 5 and p.area < 940:
            out['gardens'].append(rings(p)[0])
        if c in (1, 2, 3, 7):
            paved.append(p.buffer(-.18))

for i, t, p in lines:
    line = S.LineString(p)
    if not line.intersects(rect):
        continue
    if t.get('barrier') in ('wall', 'retaining_wall', 'hedge') and 1 < line.length < 200 and rect.contains(line):
        out['walls'].append([('wall', 'retaining_wall', 'hedge').index(t['barrier']), flat(line.simplify(.17).coords)])
    kind = road(t)
    if not kind:
        continue
    for part in S.get_parts(line.intersection(rect)):
        if part.geom_type != 'LineString' or part.length < .15:
            continue
        p = flat(part.coords, True)
        if len(p) < 4:
            continue
        out['roads'].append([*kind, t.get('name', ''), p])
        index = len(out['roads'])-1
        if kind[0] == 5:
            style = 'no' if t.get('crossing') == 'unmarked' else t.get('crossing:markings')
            style = 'ladder' if style == 'ladder:skewed' else style
            if style in ('lines', 'ladder', 'no'):
                out['crossings'].append([index, style])
        else:
            paved.append(part.buffer(kind[1]*.5+.26))
        # The rule of scripts/oneway.mjs: driveways and parking lots stay out.
        if kind[0] in (1, 2) and t.get('oneway') in ('yes', '-1'):
            single = t['lanes'] == '1' if t.get('lanes') else t['highway'] == 'tertiary'
            out['oneway'].append([index, 1 if t['oneway'] == 'yes' else -1, int(single)])

# --- Shop fronts: where a tenant meets a wall with a walk or street in front ---
# The coordinates lie on the finished outline. src/hilldale-mall.js looks them up there.
walks = S.STRtree([S.LineString(list(zip(r[4][::2], r[4][1::2]))) for r in out['roads'] if r[0] in (0, 1, 2)])
solid = S.union_all([S.Polygon(list(zip(b[6][0][::2], b[6][0][1::2]))) for b in out['buildings']])
for building in out['buildings']:
    if building[0] not in malls:
        continue
    ring = building[6][0]
    points = list(zip(ring[::2], ring[1::2]))
    for (ax, az), (bx, bz) in zip(points, points[1:]+points[:1]):
        long = float(np.hypot(bx-ax, bz-az))
        if long < 1.5:
            continue
        dx, dz = (bx-ax)/long, (bz-az)/long
        at = lambda u, d=0.: (ax+dx*u+dz*d, az+dz*u-dx*d)
        spans = []
        for t, q in tenants:
            on = S.LineString([at(0), at(long)]).intersection(q.buffer(.7, join_style='mitre'))
            us = [(x-ax)*dx+(z-az)*dz for g in S.get_parts(on) if g.geom_type == 'LineString' for x, z in g.coords]
            if us and max(us)-min(us) > 1.9 and S.LineString([at(min(us)+.8), at(max(us)-.8)]).distance(q) < .6:
                spans.append([min(us), max(us), t])
        spans.sort(key=lambda s: s[0]+s[1])
        # The .7 m tolerance makes neighbours overlap. They share the middle.
        for p, q in zip(spans, spans[1:]):
            if p[1] > q[0]:
                p[1] = q[0] = (p[1]+q[0])/2
        if spans:
            spans[0][0] = 0 if spans[0][0] < 1 else spans[0][0]
            spans[-1][1] = long if spans[-1][1] > long-1 else spans[-1][1]
        for u, v, t in spans:
            m = (u+v)/2
            if v-u < .8 or solid.contains(S.Point(at(m, .6))):
                continue
            if len(walks.query(S.LineString([at(m, .5), at(m, 13)]), predicate='intersects')):
                kind = t.get('amenity') or t.get('shop') or t.get('leisure') or ''
                out['shops'].append([building[0], t.get('name', ''), kind, *(round(float(c), 1) for c in (*at(u), *at(v)))])

# --- Trees: surveyed points first, then lidar canopy maxima ---
taken, hard = raster(blockers), raster([p for p in paved if not p.is_empty])
crowns = maximum_filter(canopy, size=7)
used = defaultdict(list)
def dice(x, z):
    # Drawn from the position, so that a wider map leaves the other trees alone.
    return random.Random(f'{x:.1f},{z:.1f}').random()
def plant(x, z, height, found, leaf=0):
    j, k = round(z)-z0, round(x)-x0
    if not (WEST < x < EAST and NORTH < z < SOUTH) or taken[j, k] or (found and hard[j, k]):
        return
    room = min(6.8, max(3.8, height*.29)) if found else 1.15
    a, b = int(x//8), int(z//8)
    for u in range(a-1, a+2):
        for v in range(b-1, b+2):
            if any((x-X)**2+(z-Z)**2 < max(room, H*.26 if found else 0)**2 for X, Z, H in used[u, v]):
                return
    used[a, b].append((x, z, height))
    out['trees'].append([round(float(x), 1), round(float(z), 1), round(float(height), 1), leaf])
fixtures = {'street_lamp', 'traffic_signals', 'stop', 'bus_stop', 'bench', 'bicycle_parking', 'waste_basket'}
for o in osm['elements']:
    if o['type'] != 'node':
        continue
    t, (x, z) = o.get('tags', {}), project(o['lon'], o['lat'])
    if not (WEST < x < EAST and NORTH < z < SOUTH):
        continue
    if t.get('natural') == 'tree':
        height = crowns[round(z)-z0, round(x)-x0]
        plant(x, z, height if 4 <= height <= 31 else 7.8+6.9*dice(x, z), False, int(t.get('leaf_type') == 'needleleaved'))
    for k in ('highway', 'amenity'):
        if t.get(k) in fixtures:
            out['props'].append([t[k], round(x, 1), round(z, 1), size(t.get('direction'), -1)])
peaks = gaussian_filter(maximum_filter(canopy, size=3), 1.4)
zz, xx = np.where((peaks == maximum_filter(peaks, size=9)) & (peaks > 4.3))
for n in np.argsort(peaks[zz, xx])[::-1]:
    v = crowns[zz[n], xx[n]]
    if 4.5 <= v <= 32:
        x, z = x0+int(xx[n]), z0+int(zz[n])
        plant(x, z, v, True, int(dice(x, z) < .079))

# Centimetres above the lake, one row per STEP metres south, delta coded.
grade = np.rint(ground[PAD:PAD+SOUTH-NORTH+1:STEP, PAD:PAD+EAST-WEST+1:STEP]*100).astype(int)
grade[:, 1:] = np.diff(grade, axis=1)
data = dict(bounds=[WEST, NORTH, EAST, SOUTH], step=STEP, grade=grade.tolist(), **out)
text = json.dumps(data, separators=(',', ':'), ensure_ascii=False).encode()
Path('public/world/hilldale.gz').write_bytes(gzip.compress(text, 9, mtime=0))
print({k: len(v) for k, v in out.items()}, 'kinds', Counter(b[2] for b in out['buildings']).most_common(8))
print('heights without a lidar roof', len(estimated), estimated[:20])
print(len(text), 'bytes ->', Path('public/world/hilldale.gz').stat().st_size)
