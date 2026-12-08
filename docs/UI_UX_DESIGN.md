# Landscaper 3D — UI and visual design direction

**Status:** Proposed design brief for native and browser clients

## 1. Design objective

The UI should feel like a dedicated 3D creative application: a large, calm viewport surrounded by practical tools, layers, inspectors, and scene controls. It should not look like a generic SaaS dashboard, a game HUD, or a collection of unrelated floating cards.

The terrain is the main visual content. Panels exist to make editing understandable and efficient.

## 2. Workspace layout

Proposed desktop arrangement:

    TOP: application menu | project name/save state | workspace switcher | search/help
    LEFT: tool shelf / scene hierarchy / terrain layers
    CENTER: large 3D viewport with contextual overlay controls
    RIGHT: active tool settings / material inspector / object properties
    BOTTOM: timeline or operation history / asset tray / diagnostics

The layout should support docking, resizing, collapsing, tabbing, saved workspace layouts, and panel reset. Keep the viewport central and avoid squashing every control into the upper-left corner.

## 3. Context-sensitive tool shelf

The top or side shelf changes with the active workspace:

- Terrain: raise, lower, flatten, smooth, terrace, noise, stamp, sample.
- Materials: paint, erase, fill, mask, sample, projection.
- Volumetric: add, subtract, smooth volume, remesh, boundary selection.
- Paths: draw, edit spline, width, profile, bank, bridge guide.
- Scatter: paint density, erase, select, distribute, randomise seed.
- Export: select region, LOD preview, material bake, output format.

Do not change the location of core viewport navigation or undo/redo between workspaces.

## 4. Inspector behaviour

The right inspector should show only settings relevant to the selected tool, object, layer, or material. Common controls need consistent labels, units, keyboard entry, slider precision, reset behaviour, and tooltip explanations.

A brush inspector should expose radius, strength, falloff, spacing, target mode, and pressure handling where supported. Image-based brush tools also expose alpha-mask selection, repeatable brush tiles, rotation, repeat count, and invert. Terrain/material brushes may use slope and elevation constraints. Advanced controls can be collapsed but should not be hidden behind unclear icons.

## 5. Visual identity proposal

Use a restrained geological/technical identity:

- Neutral dark or neutral light canvas themes with readable high-contrast text.
- A small accent palette inspired by contour maps, mineral strata, survey markers, and material swatches.
- Reserve strong colours for tool modes, warnings, selection, and data visualisation.
- Use typography with clear numeric legibility for coordinates, sample counts, and parameters.
- Let terrain shading and material previews provide most of the colour.
- Use consistent icon metaphors; pair unfamiliar tools with labels or tooltips.

Do not lock exact colours or fonts before an initial visual prototype. The palette must be tested for contrast and colour-vision accessibility.

## 6. Interaction and feedback

- Keep Undo and Redo immediately accessible.
- Show a clear brush cursor, radius, hit surface, and active mask.
- Distinguish preview from committed edits.
- Provide progress and cancellation for erosion, remeshing, imports, and exports.
- Surface GPU backend, frame time, tile residency, and memory usage in a diagnostics view rather than permanently cluttering the viewport.
- Use predictable keyboard shortcuts with a searchable shortcut map.
- Make destructive layer merges and project conversions explicit and undoable where possible.
- Keep independent tool-shelf and inspector triggers visible in the viewport; do not collapse both panels behind one global toggle.
- Keep the context-sensitive tool shelf below the application bar and horizontally scrollable rather than consuming permanent viewport width.
- Provide a fetch-indexed asset gallery for alpha masks, brush tiles, surface textures, and height maps; show thumbnails, categories, loading, empty, and error states.
- Make touch targets at least 44 CSS pixels where practical. Tool mode uses touch/pen strokes; orbit mode hands gestures to camera navigation. Keep camera presets, including isometric, accessible on narrow screens.
- Avoid hidden hover-only actions on tablet layouts.

## 7. Accessibility and responsive layout

- Keyboard navigation and visible focus indicators.
- Text scaling and high-contrast option.
- Tool state indicated by label/icon as well as colour.
- Accessible names and descriptions for controls.
- Minimum target sizes suitable for touch.
- Responsive tablet mode and a deliberately simplified phone mode for browser viewing/basic edits.
- Test at 320, 768, 1024, 1440, and ultrawide widths.
- Honour reduced-motion preferences.

## 8. AI design workflow

Before writing UI code, the design agent should:

1. Read this brief and identify the active user workflow.
2. Produce a compact design-token proposal: palette, typography, spacing, panel proportions, and interaction rules.
3. Sketch the workspace hierarchy and important responsive states.
4. Build a working interface with real content, not placeholder dashboards.
5. Test keyboard focus, pointer/touch behaviour, panel resizing, empty states, loading, error, and success states.
6. Capture screenshots at relevant sizes and critique against the brief.
7. Remove unnecessary decoration and generic component repetition.

Recommended reusable skill references are listed in docs/RESEARCH_AND_REFERENCES.md. Treat external skills as examples to adapt, not as a replacement for this project’s design brief.


## 9. PBR and relief controls

The materials workspace should offer texture assignment to the active material channel, triplanar world-scale controls, and a separate grayscale height-map slot. Height maps may be previewed as vertex displacement and bump detail; a clearly labelled bake action commits height displacement to document samples and must remain undoable. Make it explicit that a shader preview is not a committed terrain edit.


## 10. Tool help and native/browser parity

Every tool button must have a ToolDescriptor entry containing purpose, when-to-use guidance, one short example, primary controls/modifiers, relevant brush tip and undo/preview behaviour. Use delayed hover on mouse, visible keyboard-focus help, and a 500–650 ms touch long press that opens a help card without activating the tool. A visible info affordance must also open the card; do not make essential information hover-only.

The same tool descriptor content and relative workspace hierarchy should be used in browser and Windows. The native UI uses a customised docking workspace; its tool shelf remains directly below the application bar, with independent left and right panel triggers, dominant viewport, contextual inspector and bottom status/history. Use matching labels, icon metaphors, parameter names, units and defaults.

## 11. Texture mixer workspace

Provide a simple material layer stack rather than a node graph. Show one preview per material pack and map completeness. Keep blend mode, mask source, opacity and texture scale visible; place mask remap, height influence, triplanar sharpness and randomisation settings in a collapsible advanced section. Provide live mask/material preview, solo/enable/reorder, lock seed and randomise seed. See `docs/TEXTURE_LIBRARY_AND_MIXER.md`.


## 12. Floating controls and overlay collision audit — owner-reported defect

The owner reports that some floating viewport buttons currently overlap. Treat this as an open UI defect, not a cosmetic suggestion. The current browser layout contains several independently positioned controls: top-left panel and interaction-mode buttons, a centred view-overlay/camera strip on medium-and-larger viewports, a right-side inspector trigger, a compact mobile camera strip, and transient brush/status feedback. Their independent positioning can collide as the viewport narrows, panels open, labels appear/disappear, or browser safe areas change.

### Required repair

- Inventory every absolutely/fixed-positioned viewport control, including controls rendered by child components and popovers.
- Define non-overlapping layout zones for left controls, centre controls, right controls, bottom camera controls and transient feedback. Use a responsive toolbar row, wrapping/scrolling, or a deliberate secondary row when the available width is insufficient; do not solve collisions by merely reducing hit targets.
- Keep left and right panel triggers independently visible and operable. When a panel overlays the viewport on tablet/phone, its trigger must remain reachable and must not sit underneath the panel.
- Keep the centred camera/view strip out of the left and right control hit areas. Hide nonessential text before controls collide; retain accessible labels and tooltips.
- Keep bottom camera controls clear of the status banner, brush cursor and mobile browser safe-area insets.
- Popovers, help cards and galleries must have deliberate z-order, viewport-bound placement and dismissal behaviour. They must not cover the active brush cursor or trap controls behind themselves.
- Use minimum 44×44 CSS-pixel touch targets where practical; preserve spacing between adjacent targets.
- Respect portrait and landscape orientation, dynamic viewport height, safe-area insets and browser zoom. Do not assume one fixed mobile viewport.
- Avoid adding more floating buttons when an existing toolbar, inspector section or menu can own the action.

### Required visual/interaction review

Capture and inspect screenshots at widths 320, 390, 520, 768, 900, 1024, 1280, 1440 and ultrawide, in both portrait and landscape where applicable. Test with left and right panels independently open/closed and both open, with each workspace selected, and with gallery/help/status overlays visible. Also test keyboard focus, pointer use, touch activation, long-press help and camera gestures. No controls may overlap, be clipped, or become unreachable in any accepted layout. Record screenshots and exact results in the single `docs/DEBUG_LOG.md` and update the parity matrix.

- **2026-12-06 Architectural Repair:** Replaced competing top-left/center/right `position: absolute` viewport overlays in `src/App.tsx` with one docked `flex-wrap` Viewport Controls Bar above the panels and `<main>` canvas wrapper, keeping `>=44px` mobile hit targets and eliminating canvas button collisions across breakpoints. Visual screenshot confirmation in Chromium/device viewports remains required before closing `DBG-0002`.




---

## 13. First-person terrain navigation (FPV)

Add an explicit camera navigation mode independent from the existing Tool/Orbit editing interaction mode:
- Camera toggle: Orbit / FPV; preserve the orbit pose when leaving FPV.
- Desktop: click-to-lock pointer, mouse look, WASD movement, optional run modifier, configurable speed/sensitivity, Escape to release, clamped pitch.
- Touch: visible movement joystick and separate look pad/drag region, with a Mouse/Keyboard versus Touch control selector and responsive portrait/landscape placement.
- Keep navigation input isolated from brush/tool input. FPV is navigation-only and must never paint/sculpt from the same pointer gesture.
- Follow terrain height with configurable eye height; handle slopes, terrain bounds, SDF collision and chunk availability without jitter.
- Provide recenter/reset and accessible help. Preserve camera position/target on return to Orbit.
- Use equivalent labels and movement semantics in native Windows.

## 14. Texture layer stack actions and composite bake

The mixer stack needs explicit Add Layer, Delete, Duplicate and Rename actions. Place actions on the stack header and each layer row with touch-friendly hit areas. Gallery selection must offer assignment to the selected layer or creation of a new layer. Make layer mutations undoable and persistent.

Provide a separate Bake Composite Material command. It evaluates the full material stack into output maps and stores the baked result separately. Preserve the editable source layers by default; only flatten/replace through an explicit confirmed undoable action. Keep this distinct from Bake Relief to Terrain.

## 15. Material randomisation controls

The existing advanced section exposes Anti-Tiling Random amount, seed lock and reroll. Extend it with manual numeric seed entry and deterministic position/offset, rotation and scale variation controls. Keep seed state reproducible and project-persistent. Expose the controls clearly rather than hiding the only randomisation affordance in an obscure collapsed section.

## 16. Water surface readability

Water must read visually as a water surface, not only as transparent reflection. Provide inspector controls for water tint/depth colour, opacity, roughness, reflection, wave/normal scale and speed, with a lightweight fallback. Validate under multiple sun angles and quality tiers. Preserve transparency and reflection while adding visible surface normal variation and depth/shore response.

## 17. Performance diagnostics and quality

Add diagnostics for CPU/GPU frame time, draw calls, triangles, geometry/texture counts, estimated GPU memory, terrain chunk residency, scatter count and cache usage. Provide quality controls for render scale/pixel ratio, shadows, texture filtering and water effects. Keep the viewport responsive on low-spec hardware without silently degrading source assets.


---

## 18. Compact shelf and contextual controls

- Tool shelf visual scale: 65% of current button/icon/font size. Preserve minimum 44px touch hit areas.
- Single tap selects; double tap opens the right contextual N-panel flyout at that tool's controls. Touch-safe double-tap detection must coexist with long-press help.
- Left N-panel has two stacked sections: upper active 3D asset/brush preset selector with context-dependent combinations; lower sample/example-project browser with thumbnails and safe unsaved-work handling.
- Right N-panel opens contextually for the selected tool and supports pin/close.

## 19. Texture export selection

Texture export must support rectangle/lasso pixel selection, add/subtract/intersect, invert/clear, alpha/colour tolerance, select-all, selected-region export and optional crop with preserved UV offset metadata. Do not crop silently. This pixel-selection feature is independent from Material Mixer and per-layer Layer Fill.

## 20. Two-finger temporary Hand override

On touch, defer single-finger brush activation for 800ms. If a second finger arrives during that grace window, cancel pending paint and temporarily override the selected tool with Hand/navigation for two-finger pan/pinch. Restore the exact previous tool only after every finger is released. Never resume painting when one finger remains. Mouse input remains immediate. Remove forced polar/vertical axis lock in orbit; retain world-up and only prevent camera inversion if technically necessary.

## 21. Procedural grass-card editor — ACTIVE (owner clarification 2026-12-08)

The historical request is confirmed, but the owner has identified missing information for the main editor workflow and card-templating technology. Do not design, prototype or implement this editor until the owner supplies those decisions. Existing blade/atlas/output notes are provisional discussion material only, not an approved editor specification. This deferral does not block unrelated vegetation/scatter UI.

## 22. Responsiveness-first optimisation

Optimisation exists to improve perceived speed: brush input latency, sculpt/paint frame pacing, orbit/pan/pinch responsiveness, texture preview, asset loading and UI panel responsiveness. Diagnostics are evidence, not the deliverable. The accepted 1K texture resolution is not itself a bug; profile before changing texture quality.


---

## 2026-12-07 owner settings, cave texturing and startup UI additions

### Settings window

Add a discoverable application Settings window with these owner-requested controls:

| Setting | Control and behaviour |
|---|---|
| Texture optimisation | Checkbox, explicitly off by default. When on, reveal fixed Maximum Texture Width choices (2048 / 1024 / 512 / 256 px). |
| Maximum texture width | Caps only the runtime texture copy, preserving source aspect ratio. It does not resize project layers, paint canvases, UVs, source files or exports. |
| Water Level animation | Not a general Settings control. Separate Wave Animation and Texture Animation toggles live in the Water Level window. Plane mode permits texture animation only; Ocean mode permits independent wave and texture animation. |
| N-panel background opacity | Subtle opacity slider for panel backgrounds only. Text, icons, focus rings and controls remain fully opaque/readable. |

Texture optimisation is opt-in; the user has not prohibited downscaling. The setting must not be confused with a paint-layer size setting. Source assets and original export dimensions remain intact.

### Cave creation and material controls

The New Cave dialog decides initial cave settings, including template/extent/voxel preset, material selection and a cave-specific random seed. New Cave enables its own Material Mixer by default and creates a deterministic but independently randomised starting distribution for each cave.

The same contextual Material Mixer works on the selected active Surface or Cave layer. It selects gallery material/PBR sources, auto-tiles and mixes them across the target layer, and uses domain-specific masks. In Cave mode it offers floor, side wall, ceiling, overhang underside, entrance/rim, tunnel interior and exterior classes, automatic normal/curvature/distance classification and direct viewport picking. It is an operation on the selected layer, not a separate Cave material layer or competing cave-only mixer.

Manual Paint remains the artist's brush-driven colour/paint stack and is distinct from Material Mixer. Both modes use the same shared Surface/Cave layer manager. Preserve undo and domain-specific source payloads, and composite Cave paint over the procedural Sand-to-Clay substrate. At fully transparent paint coverage the base material appears; do not show a checkerboard as the actual surface.

Layer Fill is a per-layer property that scales the contribution of that layer's grayscale displacement source to the single final combined displacement result. It is not a brush or separately painted scalar layer. Preserve existing Cave displacement-detail data through migration as an appropriate grayscale source; do not present its legacy brush controls as the product's Layer Fill.

### Rounded controls and panels

Use a shared rounded-corner design token for every button and N-panel, including nested controls, panel triggers and tool-shelf buttons. Keep the existing 65% visual-scale request for tool buttons/icons/fonts while retaining at least 44×44 px hit targets. N-panel opacity affects only the panel background and must remain subtle enough to preserve readable content over both light and dark viewport regions.

### Startup preloader

Use an animated, branded preloader as an application readiness gate. Show renderer/device detection, preferences, asset manifest, essential assets, project/recovery and shader/scene preparation phases. Do not wait for every optional thumbnail. Provide clear recoverable error and fallback states; respect reduced motion and low-power devices. The main workspace appears only after essential readiness succeeds.

### Animated Ocean interaction model

The Ocean toggle does not open a modifier editor. A randomised seed is chosen once and the material animation advances continuously. The preferred flat-ocean mode keeps the plane geometry and animates its existing material/normal/texture while retaining its current design. Optional richer surface motion is capability-gated and decorative; it must never edit or collide with the landscape. No terrain deformation, fluid simulation or ocean physics.



**Current UI task status:** The complete grass-card main editor/template workflow is active following the owner's 2026-12-08 clarification; no part of its authoring scope remains deferred.


## 2026-12-07 — owner clarification: vegetation layers, shelf sizing and ocean controls

### Tool shelf and Interface Scale
Keep the shelf horizontal in one row and preserve horizontal slide/scroll when width is insufficient. Minimum tool-button size defaults to **60×60 CSS px**, editable in Settings; this supersedes earlier 44px guidance. Add an independent Interface Scale setting that scales panels, labels, icons, controls and spacing coherently without clipping.

### Manual Paint and Material Mixer — distinct tools
Place Manual Paint and Material Mixer as clearly distinct modes with independent contextual inspectors and input routing. Manual Paint shows brush radius, strength, falloff, mask and stroke/channel controls. Material Mixer shows selected active-layer target, gallery sources, automatic tiling/seam reduction, source mix, slope/altitude masks or Cave-specific classification masks, randomisation seed, live preview, Apply and Cancel. Both retain access to the shared layer manager. Do not use a separate Displacement Influence Fill tool.

### Vegetation distribution and layers
Provide whole-field grass distribution (count/density, positive clumping, inverse/negative clumping, position variation, scale/rotation randomisation and exclusion brush) and separate manual spray scatter like rock/GLB scatter. Every grass distribution layer owns its own Particle System window, direct or indirect. Every manually sprayed/placed set has its own independent layer/window. Use collapsible accordion groups by layer type. Layers support visibility, preview, rename, reorder, selection and undoable removal. Hidden layers retain settings and instance data. Instances share mesh/material assets; instance records and GPU buffers still consume memory and must be budgeted.

### Ocean modifier and Water Level controls
The Ocean animation toggle belongs in the **Water Level control window**, not general Settings. The **Ocean modifier** belongs in the modifier stack and controls wave displacement and water-plane subdivision/resolution. Plane mode is flat with no wave-driven subdivision; Ocean mode adds controlled subdivision and physical-looking wave distortion. Add opacity and manual ocean distance radius capped by available Landscaper distance. Diagnose and fix material/UV edge clipping outside the water surface.

### Water and terrain export
Allow the water-level plane to export alongside terrain height data. Optionally close terrain perimeter gaps with a skirt extruded below bottom level; expose downward depth and outward distance independently. Preview and validate closure without modifying source terrain. The owner's phrase “head” is interpreted as “height” (terrain height data).


## 2026-12-07 — final owner correction: Water Level animation and perimeter fill

- Water Level window has two independent toggles: **Wave Animation** and **Texture Animation**. Plane mode remains geometrically flat and permits only texture/material animation. Ocean modifier mode permits both wave and texture animation independently. Neither toggle belongs in general Settings.
- Export terrain height, water plane and clay perimeter fill remain separate components.
- Keep tool shelf horizontal with horizontal scrolling. Minimum button size defaults to 60px and remains editable in Settings; Interface Scale remains independently editable there.
- Vegetation card authoring and distribution are active current implementation scope. See `docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md`.

## 2026-12-07 — Viewport controls slider, split touch/PC FPV, Settings toggles & outward ocean distance

### Viewport Controls Bar horizontal slider
- Arrange the viewport toolbar groups (`Tool / Orbit`, `Cam / FPV`, `Lit PBR / Elev / Slope / Contours / Wire`, `3D / Iso / Top / Front + Chunk Bounds Grid`) inside a single-row left-to-right scrollable track (`.viewport-slider-track`, `overflow-x-auto flex-nowrap`).
- Keep Left N-panel toggle pinned outside the left edge of the slider and right-side Assets + Inspector N-panel toggles pinned outside the right edge so drawer toggles never scroll off-screen.

### FPV navigation — Touchscreen vs Desktop/PC
- **Touchscreen mode only (`inputMode === 'touch'` or `auto` on touch hardware):**
  - Full left half (`0–50%`) of the viewport acts as a floating relative movement zone paired with a retained bottom-left circular ring & tracking knob indicator.
  - Full right half (`50–100%`) of the viewport acts as a relative look-drag zone (`yaw`/`pitch`).
  - Bottom-left and bottom-right corner/edge overlays use **2 radial gradients** (outer black edge shadow gradient + inner configurable glow color gradient, each with an independent Settings opacity slider) to signal active touchscreen FPV mode without blocking buttons.
- **PC / Mouse mode:**
  - Direct canvas mouse drag rotates camera look (without requiring Pointer Lock; an explicit optional **Lock Look** button remains available).
  - **Mouse Wheel** moves FPV forward/backward; **`Shift + Mouse Wheel`** strafes left/right alongside `WASD`/Arrow keys.

### Settings additions
- **Touchscreen FPV Edge Shadow & Glow:** Black Dark Edge Shadow Opacity (`0..1`), Accent Glow Color swatches/picker, Accent Glow Opacity (`0..1`), plus live preview swatch.
- **Orbit Polar Axis Lock:** Manual toggle switching between **Unlocked** (`0.04..π - 0.04`, under-arch/cave tilt allowed) and **Locked** (`0.04..π/2 - 0.04`, horizon clamped).
- **Startup Diagnostic Preloader:** Enable/disable toggle for showing the `StartupPreloader` readiness progress overlay on startup (background readiness/autosave probe still runs cleanly and recoverable error curtains remain guarded).

### Ocean Distance Radius outward extension
- Water Level **Ocean Distance (+ Outward)** treats the landscape boundary (`64 m` half-world) as the inner minimum floor (`waterRadius >= 64 m`) and extends outward (`64 + added`, up to `512 m`) instead of shrinking inside the terrain.



## 2026-12-08 — Environment and material-layer interaction

### Sky & cloud editor
- The Environment inspector selects exactly one primary sky mode at a time: six-face cube map, Blender-style 4×3 left-cross, HDRI panorama, procedural atmospheric sky, gradient or space/starfield.
- Left-cross mapping uses an image overlay with adjustable 4×3 fit, right-click face assignment, per-face 90° rotation, and missing/duplicate face warnings.
- Cloud systems are flat-plane procedural layers only. Each layer has visibility, type, coverage, opacity, scale, softness, altitude, wind direction and its own speed. No volumetric cloud UI or runtime is included.
- Cloud and sun animation controls are grouped inside the existing **Animation Controls** section, adjacent to the existing Water Animation toggles. There is no separate competing animation panel. Cloud speed remains per-layer.
- Settings exposes one master Sky & Cloud Environment enable/disable control.

### Material tool and layer distinction
- **Manual Paint** and **Material Mixer** are separate contextual modes, not adjacent controls with ambiguous input behaviour.
- Manual Paint shows brush/stroke controls and writes only the selected layer's manual-paint payload.
- Material Mixer is a contextual procedural gallery-texture operation. It auto-tiles/mixes material sources across the exact selected active layer, previews live and commits with Apply/Cancel. It never silently targets the topmost Surface layer.
- Surface Mixer masks include slope, world altitude/elevation, applicable painted weight channels and deterministic noise. Cave masks use SDF normals/orientation/slope, Cave surface classes, curvature/overhang and entrance/distance, with direct viewport pick override.
- Mixer pointer movement must not dispatch normal paint strokes. Mixer source entries belong to the selected layer's recipe, not an extra user-facing layer stack.
- Surface paint/material layers and Cave colour/paint layers appear in one shared Photoshop-style layer window with common select/add/rename/visibility/lock/duplicate/delete/reorder/mask/opacity/Layer Fill/Layer Blend/undo conventions. Show each row's domain badge and preserve its domain-specific payload/owner.
- Opacity controls visible contribution. Layer Fill controls that layer's grayscale displacement contribution to the one final combined displacement output. Layer Blend Mode controls visual layer compositing. These are independent.
- Surface layers may blend/flatten only with Surface layers. Cave layers may blend/flatten only with compatible layers in the same Cave owner. Never cross-merge.
- Sand-to-Clay is a protected Cave substrate/base beneath colour coverage.
- Keep truly separate data owners separate: Terrain/Height, Scatter/Particle layers, Paths/Construction, Water/Ocean surface/modifier and export-only perimeter/depth-base geometry. Shared layer UI does not mean merging incompatible data buffers.


## 2026-12-08 — Shared layer workspace and contextual Mixer window

### Photoshop-style layer manager
- Provide one shared Surface/Cave layer window. Do not split Surface Material Layers and Cave Colour Layers into competing windows.
- Each layer row shows its target domain and layer type while using consistent Photoshop-like selection, visibility, lock, name, reorder, duplicate, delete, merge, mask, opacity and blend controls.
- Preserve domain-specific payloads and coordinate spaces. Migrate existing surface material layers and cave colour layers without losing paint or metadata.
- Include Displacement Influence as a special scalar layer type, not RGB paint; default visibility is off. Keep the Sand-to-Clay cave base protected beneath colour coverage.

### Material Mixer
- The Mixer is a dedicated contextual operation window, not a layer, and appears only while its tool is active.
- The exact selected active Surface or Cave layer is the target. No topmost-layer or first-item fallback is permitted.
- Gallery sources automatically tile and mix across that active layer using slope/altitude masks for Surface and SDF/classification/curvature/entrance masks for Cave.
- Show a live viewport preview, Apply Mix to Active Layer and Cancel. It is an automatic material operation, not a manual paint stroke.
- Cave floor/wall/ceiling/overhang/entrance/tunnel/exterior classifications and direct viewport picking belong inside this same Mixer window.

### Path tool presentation
- All path types share one editable spline editor with common point selection/drag/insertion/deletion/smoothing controls.
- Use accessible type colours plus icons/text labels: Road amber, River blue, Footpath green, Shoreline cyan, Bridge violet, Cave/Tunnel magenta-red.
- Road/Bridge are construction technologies, River is a local Apply operation, Cave/Tunnel is an SDF void. The UI must explain the operation type before committing.
- River controls include a visible channel/bank cross-section curve editor with bed, left/right banks and shoulder parameters.
- Tunnel smoothness/roughness reveals opt-in cave formation controls above the configured threshold; open boundary exits are visibly represented and must not show a cap.



### Owner correction — Fill and Mixer terminology (2026-12-08)
This earlier interim scalar-only Fill definition is superseded. Material Mixer auto-tiles and mixes gallery textures directly on the selected active layer. Layer Fill is the per-layer slider controlling how much that layer's grayscale displacement contributes to one final combined displacement result. Opacity and Layer Blend Mode are independent. There is no separate scalar-only Displacement Influence Fill tool.


## 2026-12-08 owner correction — separate Manual Paint and Material Mixer

The existing Material Tools inspector makes it difficult to distinguish what the user is painting from what the application is procedurally mixing. Redesign the tool/panel experience around two explicit modes while keeping the one shared Surface/Cave layer manager accessible.

### Manual Paint inspector
Show brush radius, strength, falloff, mask/stamp/tile, selected paint channel/material, sampling and stroke-specific options only. It writes deliberate strokes to the manual-paint payload of the selected active layer. It does not launch full-layer auto-tile and does not edit the Mixer recipe.

### Material Mixer inspector
Open a dedicated contextual inspector/flyout only while Material Mixer is the active tool. Show:
1. The exact active layer name, Surface/Cave badge, owning Cave where applicable, and locked/available status.
2. Gallery source selection and concise internal source entries owned by this active layer.
3. Automatic tile scale/repeat, triplanar/world mapping and seam/anti-repeat controls.
4. Surface slope and world altitude/elevation masks, applicable weight/noise masks; Cave SDF orientation/slope, surface classes, curvature and entrance/distance masks.
5. Per-source mix amount/blend, mask thresholds/ranges, feather/transition softness and deterministic seed/randomisation.
6. Live viewport preview, explicit **Apply Mix to Active Layer** and **Cancel** actions.

Do not show brush radius/strength in Mixer mode as though they paint the generated material. Mixer pointer movement must not dispatch normal paint strokes. Manual Paint must not edit Mixer recipes or Layer Fill. Keep the shared layer panel accessible so the user can deliberately select another layer target.

Use distinct icons, tooltips/help cards, keyboard hints, labels and status messages for Manual Paint and Material Mixer. If the Mixer preview has uncommitted changes, require Apply or Cancel before switching tools or targets.

### Property naming
- **Opacity** = visible layer contribution.
- **Layer Fill** = this layer's grayscale-displacement contribution.
- **Layer Blend Mode** = composite the visible layer with compatible layers beneath it.
- **Material Source Mix** = blend sources inside the active layer's Mixer recipe.
- **Cave Opening Blend** = separate cave-mouth transition.

Surface and Cave have consistent layer-row controls but remain separate data domains. Mixed-domain or cross-Cave-owner flattening must be blocked and explained. Full interaction and acceptance tests are in docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md.