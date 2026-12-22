"""Export KhervePaint's Python symbol libraries as data for the Rust + React app.

    ../KhervePaint/.venv/bin/python scripts/library/export_python.py

Each symbol is built by the Python app's own build_<name>(w, h) at a fixed
size and kept as shape specs (they scale linearly); crystals are kept as
their 3D atoms, bonds and cell edges. GPL-3.0-or-later: see LICENSE.
"""
import json, os, sys, importlib
os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(os.path.dirname(ROOT), "KhervePaint"))
LONG = 240.0          # px of a symbol's longer side

def rnd(o):
    if isinstance(o, float): return round(o, 2)
    if isinstance(o, dict): return {k: rnd(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)): return [rnd(v) for v in o]
    return o

out = {}
for m in "floorplan electrical optics vacuum labware flowchart network pid arrows biology maths".split():
    M = importlib.import_module("khervepaint." + m)
    items = {}
    for _cat, names in M.CATEGORIES:
        for n in names:
            w, h = M.size_mm(n)
            k = LONG / max(w, h)
            items[n] = {"label": M.LABELS[n], "mm": [w, h], "w": round(w * k, 2), "h": round(h * k, 2),
                        "specs": rnd(M.build_specs(n, w * k, h * k))}
    out[m] = {"ref": M.REFERENCE_MM, "categories": [[c, list(n)] for c, n in M.CATEGORIES], "items": items}
dst = os.path.join(ROOT, "src", "core", "symbols", "legacy.json")
json.dump(out, open(dst, "w"), separators=(",", ":"), ensure_ascii=False)
print(dst, os.path.getsize(dst) // 1024, "KB")

from khervepaint import molecules as mo
cr = {}
for cat, names in mo.CRYSTAL_CATEGORIES:
    for n in names:
        d = mo.model_data(n)
        atoms, bonds, edges = d[0], d[1], d[2]
        cr[n] = {"label": mo.LABELS[n], "atoms": rnd(atoms), "bonds": rnd(bonds), "edges": rnd(edges or []), "stack": bool(mo.can_stack(n))}
dst = os.path.join(ROOT, "src", "core", "symbols", "crystals.json")
json.dump({"categories": [[c, list(n)] for c, n in mo.CRYSTAL_CATEGORIES], "items": cr}, open(dst, "w"), separators=(",", ":"), ensure_ascii=False)
print(dst, os.path.getsize(dst) // 1024, "KB")
