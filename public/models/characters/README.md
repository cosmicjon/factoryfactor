# Character GLB assets

Shared worker base mesh. Role and sector variants are created at runtime by tinting the named `role_tint` mesh region; do not export a separate full mesh for every role color.

Use world scale, bottom-centred origin, +Z forward and fewer than 800 triangles. Name animated parts `arm` and `leg` where applicable. Keep skin/clothing materials simple for the CPU Canvas fallback.

Expected file: `worker.glb`.
