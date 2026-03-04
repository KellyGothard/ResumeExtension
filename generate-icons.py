#!/usr/bin/env python3
"""
One-time script: generates solid-color PNG icons for the Resume Fit extension.
Uses only Python stdlib (struct + zlib) — no Pillow required.
Color: indigo #6366f1
"""
import struct
import zlib
import os

def make_png(width, height, r, g, b):
    def chunk(name, data):
        c = struct.pack('>I', len(data)) + name + data
        return c + struct.pack('>I', zlib.crc32(name + data) & 0xFFFFFFFF)

    signature = b'\x89PNG\r\n\x1a\n'
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    ihdr = chunk(b'IHDR', ihdr_data)

    raw_rows = b''
    for _ in range(height):
        raw_rows += b'\x00' + bytes([r, g, b] * width)

    compressed = zlib.compress(raw_rows, 9)
    idat = chunk(b'IDAT', compressed)
    iend = chunk(b'IEND', b'')

    return signature + ihdr + idat + iend

# Indigo #6366f1
R, G, B = 0x63, 0x66, 0xf1

icons_dir = os.path.join(os.path.dirname(__file__), 'icons')
os.makedirs(icons_dir, exist_ok=True)

for size in [16, 48, 128]:
    path = os.path.join(icons_dir, f'icon{size}.png')
    with open(path, 'wb') as f:
        f.write(make_png(size, size, R, G, B))
    print(f'Created {path}')

print('Done.')
