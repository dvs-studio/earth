# Landscaper 3D — Sky & Cloud Environment System

**Owner status:** Approved active scope (2026-12-08). **Volumetric clouds are explicitly excluded.**  
**Implementation status:** Browser source implementation is staged; automated build and viewport QA remain pending. Native Windows/D3D11 parity is not implemented in this pass.

## 1. Primary environment mode switch

Exactly one primary sky mode is active at a time. Switching mode hides the previous primary renderer rather than compositing multiple sky renderers.

- **Six-Face Cube Skybox:** Six square faces in +X, −X, +Y, −Y, +Z, −Z order.
- **Blender-Style Left Cross:** One pre-stitched 4×3 image, with the conventional middle row and top/bottom cells. An assignment modal allows face mapping and per-face 90° rotation.
- **HDRI / Panorama:** Equirectangular image panorama and Radiance HDR data. LDR imagery is interpreted as sRGB; HDR data remains linear.
- **Procedural Atmospheric Sky:** Three.js atmospheric Sky renderer with turbidity, Rayleigh and Mie controls.
- **Custom Gradient:** Independently adjustable horizon, zenith and nadir colours.
- **Space / Starfield:** Procedural starfield background with adjustable intensity.

The master Setting skySystemEnabled disables the visible sky renderer, imported background, cloud planes and environment sun light. It does not disable terrain/material rendering or the separate baseline scene lights.

## 2. Left-cross cube-map assignment workflow

1. Import an image using the Blender Left Cross mode.
2. Auto-fit the default 4×3 grid.
3. Adjust horizontal/vertical offsets and cell width/height to fit image margins.
4. Right-click a grid cell and assign Front, Back, Left, Right, Top or Bottom.
5. Rotate individual assigned faces by 0°, 90°, 180° or 270°.
6. Review missing/duplicate face warnings. Apply is unavailable until each cube face is assigned exactly once.
7. Preview the resulting cube background in the viewport.

The imported source image and assignment metadata are retained in project EnvironmentSettings. Validate orientation against a labelled six-face test image before declaring this complete.

## 3. Flat procedural cloud layers

Clouds use flat GPU shader planes with procedural fBm formations; no volumetric simulation, ray marching or voxel cloud storage is part of this system.

The current renderer supports up to three independent cloud layers. Each layer has:
- Type: Cumulus, Stratus or Cirrus.
- Visibility, coverage, opacity, scale and softness.
- Altitude and independent cloud speed.
- Wind direction.
- Optional imported tileable cloud texture; clearing the imported image returns to procedural noise.

Imported environment and cloud images are embedded in project data. The UI limits each individual image import to 16 MB. This is a source-file limit, not a guarantee of low project size; several imported images can increase project save size and memory consumption. Texture loading must be disposed on replacement and project close.

## 4. Environment animation

Cloud motion is integrated into the existing **Animation Controls** section within the Environment inspector, alongside the existing Water Animation toggles. It is not exposed as a separate toolbar system or competing animation panel. The shared control group has:
- Master Environment Animation toggle.
- Cloud Animation sub-toggle.
- Day/Night Sun Cycle sub-toggle.
- Independent per-layer cloud speeds and wind directions.
- Sun cycle speed.

When no environment animation is active, the viewport render loop should not stay awake solely for the sky.

## 5. Sun and atmosphere

The Environment inspector exposes sun azimuth/elevation, colour and intensity. The procedural atmosphere controls turbidity, Rayleigh and Mie coefficients/direction. The sun's light contribution and background appearance must be validated separately in cube/HDRI modes: a static imported background must not be falsely described as a physically relit HDRI.

## 6. Performance rules

- No volumetric cloud implementation.
- Use shader-generated cloud fields and only the configured visible layers.
- Load imported images asynchronously; reject oversized input; dispose replaced textures.
- Avoid duplicate background renderers and duplicate copies of source textures.
- Keep environment animation frame updates conditional on enabled animation.
- Validate on integrated-GPU/mobile devices with cloud layers disabled, one layer, and all layers.
- Measure texture memory and project size for embedded images. Do not claim instances or textures consume zero memory.

## 7. Acceptance gates

- All six primary sky modes switch exclusively without stale previous backgrounds.
- Six-face and left-cross cube orientations match a labelled reference cube.
- Left-cross importer rejects missing/duplicate assignments and saves/reopens the applied mapping. Live preview while the modal draft is being edited remains an explicit follow-up.
- HDRI and LDR panorama colour-space handling is correct.
- Gradient and space controls update live.
- Flat cloud layers support noise and imported seamless image textures, with per-layer settings.
- Cloud and sun animation are controlled from the shared Environment Animation group.
- Settings master disable hides the complete sky/cloud environment and restores the selected mode when re-enabled.
- No volumetric cloud code or UI is introduced.
- GitHub build/lint/engine tests pass; browser save/reopen, responsive and visual QA are recorded.
- Native Windows parity is separately marked pending until its D3D11 implementation exists.
