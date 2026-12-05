# Browser / Windows client parity matrix

Browser is the current behaviour and visual reference. Windows is the desktop implementation target. A feature is not parity-complete until both implementations pass shared contract tests and the owner can verify the workflow.

| Feature | Browser reference | Native Windows task | Acceptance evidence |
|---|---|---|---|
| Workspace | Top bar, shelf below, independent left/right panels, viewport, bottom status | Same hierarchy and relative placement | Screenshot review |
| Camera | Orbit, pan, zoom, ortho/isometric presets | Match navigation and presets | Camera transform fixture |
| Heightfield | Float32 document, chunked terrain | Native document and D3D11 chunks | Shared height fixture |
| Core sculpt | Raise/lower/flatten/smooth | Same tools/defaults/sampling | Brush output fixture |
| Alpha masks | Stamp/tile, rotate, repeat, invert | Same grayscale sampler | Mask/stroke fixture |
| Tooltips | Hover/focus/long-press examples | Same ToolDescriptor content | Registry coverage check |
| Material painting | Float32 material weights | Native weight maps/paint commands | Weight-sum fixture |
| PBR | Triplanar albedo, height displacement/bump | D3D11 triplanar material and relief | Known material scene |
| Texture mixer | Planned layer stack and seeded variation | Same algorithm and controls | CPU + shader fixed-seed comparison |
| Displacement bake | Undoable height edit | Same command/undo semantics | Before/after + undo/redo |
| Paths | Editable spline width/shoulder/elevation | Same spline model/inspector | Spline fixture |
| Scatter | Masked paint/erase and variants | Deterministic native placement | Seeded scatter fixture |
| SDF | Add/subtract/smooth, Surface Nets | Native volume chunks/mesher | SDF sign and seam fixtures |
| Persistence | IndexedDB prototype/project import/export | Shared .earth read/write/autosave | Cross-client round-trip |
| Heightmap | 16-bit PNG + metadata | Same range/metadata | Decoder and metadata check |
| GLB/glTF | Browser export | Native exporter/shared library after review | Khronos validator |
| Assets | Fetch-indexed shared library | Same manifest copied to Assets/ | Asset ID/path parity |

Status terms: Reference present, Native in progress, Parity verified, Platform-specific, Not started. Do not mark complete because a UI control exists; verify operation, undo, persistence and export where applicable.
