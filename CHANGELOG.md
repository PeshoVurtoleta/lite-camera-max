# Changelog

All notable changes to `@zakkster/lite-camera-max` are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project follows [Semantic Versioning](https://semver.org/).

## [1.0.0] -- 2026-06-XX

Initial public release. A reactive boundary for camera controllers: drive any
camera with the `@zakkster/lite-camera` shape on the `@zakkster/lite-raf` loop and
expose its transform as a signal, so a `@zakkster/lite-scene` root group follows it.

### Added -- `reactiveCamera(cam, opts?)`

Wraps any object shaped like the base camera (`pos`, `update(dt, px, py, pvx?, pvy?)`,
optional `zoom`) with a reactive transform surface. Generic on purpose: the same
adapter wraps the free base camera and a full `@zakkster/lite-camera-pro`.

- **The view pulse.** Each frame the adapter advances the camera and, only if the
  transform changed, sets a single `view` signal (a reused object, `equals:()=>false`)
  to `{ x, y, zoom }`. One read per frame, not a fan-out of per-field signals --
  when the camera moves, everything moves. An idle camera skips the pulse, so a
  still camera triggers no redraw.
- **Reactive surface:** `view()`, `x()`, `y()`, `zoom()`, and `sceneTransform(vw, vh)`
  -> `{ x, y, scaleX, scaleY }` accessors that center the camera on a viewport for a
  lite-scene root group.
- **Follow:** a `target` accessor (read each frame) or `setTarget(x, y)`.
- **Drive:** auto on `lite-raf`'s `frameDelta` by default (needs `startFrames()`),
  or `{ manual: true }` + `tick(dtMs)` for fixed-step sims, headless use, and tests.
  A camera runs continuously while started (no auto-rest); `start()` / `stop()`.
- **Pass-throughs:** `addTrauma`, `apply(ctx)`, and `.camera` (the wrapped instance,
  where pro-only methods like zoom and sequences live).
- Auto-disposes with the owning scope via `onCleanup`; otherwise `dispose()`.

### Added -- `createReactiveCamera(viewW, viewH, worldW, worldH, opts?)`

Convenience that constructs a free base `@zakkster/lite-camera` and wraps it.

### Added -- `createCameraMax(registry)`

Binds the factory's view signal to an explicit registry. Default exports use the
default registry.

### Dependencies

- Depends on `@zakkster/lite-camera` `^1.0.0` (the free base -- pan/follow + basic
  shake, no zoom).
- Peers `@zakkster/lite-signal` `^1.5.0` (the view signal) and `@zakkster/lite-raf`
  `^1.0.0` (the loop).

### Notes / boundaries

- The free base camera has **no zoom** (translate-only). Zoom is surfaced only when
  the adapter wraps a `lite-camera-pro` instance.
- Pro's shake/rotation is applied at draw time in `cam.camera.apply(ctx)`; the view
  pulse carries the deterministic position + zoom. A scene that should also shake
  applies that at the render layer, or folds the shake offset in by hand.

### Zero-GC, verified

- A frame advances the camera, compares scalars, and at most sets one signal against
  a reused object -- no allocation. 5,000 frames flat on the engine's `poolGrowths` /
  `totalAllocations`. Idle frames skip the pulse.

### Tested

- 10 tests under `node --test --expose-gc`: follows a target accessor; `setTarget`;
  one-snapshot `view`; gated pulse (no re-fire while idle); `sceneTransform` centering;
  generic over a duck-typed camera with `addTrauma`/`.camera` pass-through;
  `createReactiveCamera` over a real base camera (no zoom -> 1); zero-GC driving (5k);
  `dispose` to baseline; registry binding.
- ESM only; `node:test`; `sideEffects: false`; ASCII source; `CameraMax.d.ts`
  validated under `tsc --strict`.
