"""Download the 2017 lidar tiles that scripts/hilldale.py reads.
python3 scripts/hilldale-lidar.py lidar-folder [west north south]
Finished files stay in the folder, so an interrupted run can continue.
"""
import json
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from pyproj import Transformer

BASE = 'https://usgs-lidar-public.s3.amazonaws.com/WI_DaneCo_2017/'
DEPTH = 10          # about one ground return per square metre
PAD = 12            # as in scripts/hilldale.py
folder = Path(sys.argv[1])
folder.mkdir(parents=True, exist_ok=True)
west, north, south = map(int, sys.argv[2:5]) if len(sys.argv) > 2 else (-5760, -128, 768)

def cache(name):
    path = folder/name.split('/')[-1]
    part = path.with_name(path.name+'.part')
    for attempt in range(4):
        if path.exists():
            break
        # curl uses the certificates of the system.
        if subprocess.run(['curl', '-fsS', '-m', '60', '-o', part, BASE+name]).returncode == 0:
            part.rename(path)
        elif attempt == 3:
            sys.exit('Could not download '+name)
        else:
            time.sleep(attempt+1)
    return path

mercator = Transformer.from_crs(4326, 3857, always_xy=True).transform
corner = lambda x, z: mercator(x/81440-89.4, 43.077-z/111100)
x0, y0 = corner(west-PAD, south+PAD)
x1, y1 = corner(-3584+PAD, north-PAD)
bounds = json.loads(cache('ept.json').read_text())['bounds']

def find(key='0-0-0-0'):
    for name, points in json.loads(cache('ept-hierarchy/'+key+'.json').read_text()).items():
        depth, i, j, k = map(int, name.split('-'))
        size = (bounds[3]-bounds[0])/(1 << depth)
        x, y, z = bounds[0]+i*size, bounds[1]+j*size, bounds[2]+k*size
        if depth > DEPTH or x > x1 or x+size < x0 or y > y1 or y+size < y0 or z > 400 or z+size < 240:
            continue
        if points < 0:
            yield from find(name)
        elif points:
            yield 'ept-data/'+name+'.laz'

tiles = sorted(set(find()))
with ThreadPoolExecutor(8) as pool:
    files = list(pool.map(cache, tiles))
print(len(files), 'tiles', round(sum(f.stat().st_size for f in files)/1e6, 1), 'MB')
