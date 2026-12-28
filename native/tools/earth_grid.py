"""Bake an offline game grid, not a political map. Python 3 + NumPy + Shapely 2.
Usage: python tools/earth_grid.py qa/geo worlds/earth-v1.map
Input: Natural Earth GeoJSON; see worlds/README.md. No network access.
"""
import hashlib
import sys
from pathlib import Path

import numpy as np
import shapely as geo
import json

source, target = map(Path, sys.argv[1:3])
columns, rows = 240, 120
step = 360 / columns
Y, X = np.mgrid[:rows, :columns]
lon, lat = (X + .5) * step - 180, 90 - (Y + .5) * step

def read(layer):
    raw = (source / ('ne_' + layer + '.geojson')).read_bytes()
    print(layer, hashlib.sha256(raw).hexdigest())
    for feature in json.loads(raw)['features']:
        yield feature['properties'], geo.geometry.shape(feature['geometry'])

def inside(features):
    shapes = [shape for _, shape in features]
    mask = np.zeros(X.shape, dtype=bool)
    for shape in shapes:
        geo.prepare(shape)
        mask |= geo.contains_xy(shape, lon, lat)
    return mask

land = inside(read('110m_land')) & ~inside(read('110m_lakes'))
regions = list(read('50m_geography_regions_polys'))
def region(*classes):
    return inside((p, g) for p,g in regions if p['FEATURECLA'] in classes)

# Vegetation and climate are gameplay approximations, not remote sensing.
terrain = np.full(X.shape, '.', dtype='<U1')
rain = np.cos(np.radians(lon * 7 + lat * 3)) + np.sin(np.radians(lat * 13 - lon * 4))
forest = ((abs(lat) < 12) | ((abs(lat) > 38) & (abs(lat) < 66)) |
          ((lon > 90) & (lon < 132) & (lat < 35) & (lat > -6)))
terrain[forest & (rain > -.65)] = 'f'
terrain[region('Desert')] = 'd'
terrain[region('Range/mtn','Plateau','Foothills')] = '^'
terrain[(lat < -61) | (lat > 70) | ((lon > -60) & (lon < -23) & (lat > 63))] = 'i'

rivers = 0
for props, geom in read('50m_rivers_lake_centerlines'):
    if props['scalerank'] > 3:
        continue
    rivers += 1
    xy = geo.get_coordinates(geo.segmentize(geom, step / 6))
    x = np.clip(((xy[:,0]+180)/step).astype(int),0,columns-1)
    y = np.clip(((90-xy[:,1])/step).astype(int),0,rows-1)
    terrain[y,x] = 'r'
terrain[~land] = '~'
target.write_text('LS-EARTH-1 240 120\n' + ''.join(''.join(row) + '\n' for row in terrain), encoding='ascii', newline='\n')
print('river features:', rivers, 'grid cells:', dict(zip(*np.unique(terrain, return_counts=True))))
for label, east, north in [('Yangtze',114,30.5),('Yellow River',113.7,34.8),('Himalayas',86,29),('Nile',31,28),('Amazon',-60,-3),('Andes',-70,-23),('Pacific',-140,0)]:
    print(label, terrain[int((90-north)/step),int((180+east)/step)])
print('output:', hashlib.sha256(target.read_bytes()).hexdigest())
