# Portfolio 0.3, penthouse test shot

A first look test for the next site. It is not deployed: only `main` publishes, and only the current site.

- `npm install && npm run dev` runs the page.
- `build/` makes the assets with Blender's Python package (`pip install bpy scipy pillow pyarrow s3fs shapely`). The scripts still use the scratch paths they were written with (`/tmp/kl`, `/tmp/mh`).
  Order: `fetch.py`, `hero.py short04`, `painting.py`, `city.py 5632 14`, `grade.py`, `interior.py 1536 20`, `pack.py`, `score.py`.
- City shapes: Overture Maps, © OpenStreetMap contributors (ODbL). Many building heights are estimated. The Petronas Towers, Merdeka 118 and KL Tower are modelled by hand.
- Character: MakeHuman data, CC0, from the `ara3d-data` package. Font: Archivo, OFL. Sound and painting are original.
