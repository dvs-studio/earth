# Project format and interchange contract

**Status:** Proposed format; implement only after schema review.

## 1. Design goals

The native and web clients must read and write the same logical project. The file must support large terrain worlds, incremental saves, robust recovery, forward-compatible metadata, and independently validated chunks.

Use a project format distinct from export formats. A project must preserve editability; a GLB export is a delivery asset and does not replace the project.

## 2. Proposed .earth container

Proposal: a ZIP64-compatible container with a JSON manifest and independently compressed binary chunk files. Use ZIP store mode for already-compressed chunk payloads to avoid double compression. Compress each binary chunk using a documented codec such as Zstandard, with an uncompressed/raw option for debugging and portability.

Illustrative layout:

    project.earth
      manifest.json
      document/
        terrain/
          height/
            tile_x0_z0.bin.zst
          volume/
            chunk_x0_y0_z0.bin.zst
        materials/
          material-library.json
          weights/
            tile_x0_z0.bin.zst
        layers/
          edit-stack.json
        paths/
          paths.json
        scatter/
          scatter-layers.json
      assets/
        textures/
        meshes/
        previews/
      journal/
        autosave.log

The exact archive library and compression choice require a small interoperability and performance test before being frozen.

## 3. Manifest

The manifest should contain:

- Format identifier and semantic version.
- Minimum reader version.
- Project UUID.
- Creation and modification timestamps.
- World units, origin, axis convention, vertical scale, and sample spacing.
- Heightfield grid dimensions, tile dimensions, and data encoding.
- Optional volume SDF dimensions, voxel size, sign convention, and chunk index.
- Material definitions and layer references.
- External asset references and embedded asset declarations.
- Chunk checksums, codec identifiers, byte counts, and revision numbers.
- Application build and migration metadata.

Use strict schema validation. Unknown optional fields should be preserved when feasible; unsupported required features should produce a clear compatibility error rather than silently dropping content.

## 4. Binary chunks

Proposed initial height encoding:

- Little-endian IEEE-754 float32.
- Explicit width, height, sample spacing, origin, min/max, and payload length.
- Versioned header with checksum.
- NaN and infinity rejected.
- Optional quantised 16-bit export only; never silently downgrade the editable source data.

Volume chunks store a scalar distance field and material information with an explicit sign convention. Keep the data layout independently versioned.

Do not place pointer-sized values, native structs with compiler-dependent padding, or GPU-specific resource bytes into project files. Serialise fields explicitly.

## 5. Saving and recovery

- Write changed chunks to temporary names first.
- Flush and validate the new chunk payload.
- Atomically replace or append the manifest/journal record.
- Keep the previous valid revision until the new manifest is committed.
- Use periodic checkpoints and a bounded edit journal.
- On recovery, verify checksums and replay only valid commands.
- Avoid rewriting every tile for a small brush stroke.

The save system must survive interrupted writes without turning a valid project into an unreadable file.

## 6. Interchange formats

### GLB / glTF 2.0

Primary mesh and scene interchange. Export terrain chunks, volumetric meshes, materials, textures, and optional scatter instances. Offer GLB as the default self-contained package and glTF plus external buffers/textures for inspectable pipelines. Validate exports against the current Khronos specification and validator.

### Heightmap

Support 16-bit grayscale PNG for higher-precision interchange and a lossless raw/float format for precision workflows. The browser prototype now includes a 16-bit PNG export with a JSON metadata sidecar; the existing 8-bit preview export remains available. Always provide metadata describing sample dimensions, spacing, scale, offset, origin, elevation range, and axis convention. A heightmap image without scale metadata is ambiguous.

### Textures

Use widely supported image formats for initial export. Evaluate KTX 2.0 / Basis Universal for GPU texture delivery when the material pipeline is ready. Preserve source textures and avoid lossy re-encoding by default.

### Future GIS interchange

GeoTIFF/DEM import/export may be useful for real-world terrain, but requires coordinate reference systems, vertical datums, georeferencing, and large-raster streaming. Treat this as a separate advanced milestone rather than an undocumented PNG variant.

## 7. Validation and security

Treat every project file as untrusted input. Validate archive entry paths, sizes, total expansion ratio, dimensions, integer overflow, checksums, codec support, manifest schema, object counts, and referenced asset paths. Reject path traversal, duplicate critical entries, malformed offsets, and excessive memory requests.

Do not extract archives directly into arbitrary user paths. Do not permit absolute paths or parent-directory traversal in project references.


## 8. PBR material stack and asset references

The versioned document must preserve material layer order, stable material-pack ID, relative asset references, map roles (albedo, normal, roughness, height, optional AO), world texture scale, triplanar sharpness, opacity, mask source/remap/composition, blend mode, height influence/transition, randomisation parameters and persistent seeds. Do not serialize GPU handles or absolute filesystem paths. Asset references may resolve from the shared installed library or be embedded in the project for portability. Missing maps must produce a clear fallback/warning, not silently point to a different material.

Browser and native clients must read the same generated asset manifest version. The browser fetches it; native reads the packaged file. A manifest migration path is required while moving from flat version 1 assets to grouped material-pack version 2.
