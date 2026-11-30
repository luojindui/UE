"""Generate a zoomed, numbered tileset image so a vision model can label each tile.

Usage:
    python label_tiles.py <tilemap.png> <out.png>
"""
import sys
from PIL import Image, ImageDraw

def main():
    src_path = sys.argv[1]
    out_path = sys.argv[2]

    TILE = 16
    SP = 1
    COLS = 12
    ROWS = 11
    SCALE = 5
    CELL = TILE * SCALE          # 80px per tile
    PAD = 4
    LABEL_H = 18

    src = Image.open(src_path).convert("RGBA")

    out_w = PAD + COLS * (CELL + PAD)
    out_h = PAD + ROWS * (CELL + LABEL_H + PAD)
    out = Image.new("RGBA", (out_w, out_h), (50, 50, 55, 255))
    draw = ImageDraw.Draw(out)

    for r in range(ROWS):
        for c in range(COLS):
            gid = r * COLS + c + 1          # 1-based, row-major (Tiled firstgid=1)
            sx = c * (TILE + SP)
            sy = r * (TILE + SP)
            tile = src.crop((sx, sy, sx + TILE, sy + TILE)).resize((CELL, CELL), Image.NEAREST)
            ox = PAD + c * (CELL + PAD)
            oy = PAD + r * (CELL + LABEL_H + PAD)
            out.paste(tile, (ox, oy))
            draw.text((ox, oy + CELL + 2), str(gid), fill=(255, 220, 60, 255))

    out.save(out_path)
    print(f"saved {out_path} ({out.size[0]}x{out.size[1]})")

if __name__ == "__main__":
    main()
