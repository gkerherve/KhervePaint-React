# KhervePaint-React — GPL-3.0-or-later. See LICENSE.
"""The Python app's example schematics as JSON shape lists, one file each.

    cd ../KhervePaint && QT_QPA_PLATFORM=offscreen .venv/bin/python \
        ../KhervePaint-React/scripts/library/export_examples.py ../KhervePaint-React/public/examples
"""
import json, os, re, sys
sys.path.insert(0, os.getcwd())
from PyQt5.QtWidgets import QApplication
app = QApplication([])
from khervepaint.examples import EXAMPLES, PAGE_W, PAGE_H, PAGE_DPI
out = sys.argv[1]
index = []
for category, name, build in EXAMPLES:
    slug = re.sub(r"[^a-z0-9]+", "-", name.split("—")[0].strip().lower()).strip("-")
    with open(os.path.join(out, slug + ".json"), "w") as f:
        json.dump({"width": PAGE_W, "height": PAGE_H, "dpi": PAGE_DPI, "specs": build()}, f, separators=(",", ":"), ensure_ascii=False)
    index.append([slug, name, category])
print(json.dumps(index, ensure_ascii=False))
