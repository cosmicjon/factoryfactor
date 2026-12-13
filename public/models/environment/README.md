# Environment GLB assets

Static, optimized GLB files for modular floor, wall, dock and pallet-rack pieces.

Required export contract: real-world scene units (1 unit = 1 floorPlan metre), origin at the bottom-face centre (0, 0, 0), front toward +Z, at most 800 triangles per asset, solid materials or one shared palette texture. Animated parts use named nodes such as `arm`; color regions use `sector_tint`.

Expected files: `floor-module.glb`, `wall-module.glb`, `dock.glb`, `pallet-rack.glb`.
