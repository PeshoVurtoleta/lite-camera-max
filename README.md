# @zakkster/lite-camera-max

[![npm version](https://img.shields.io/npm/v/@zakkster/lite-camera-max.svg?style=for-the-badge&color=latest)](https://www.npmjs.com/package/@zakkster/lite-camera-max)
![Zero-GC](https://img.shields.io/badge/Zero--GC-Hot%20path-00C853?style=for-the-badge&logo=leaf&logoColor=white)
[![sponsor](https://img.shields.io/badge/sponsor-PeshoVurtoleta-ea4aaa.svg?logo=github)](https://github.com/sponsors/PeshoVurtoleta)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/@zakkster/lite-camera-max?style=for-the-badge)](https://bundlephobia.com/result?p=@zakkster/lite-camera-max)
[![npm downloads](https://img.shields.io/npm/dm/@zakkster/lite-camera-max?style=for-the-badge&color=blue)](https://www.npmjs.com/package/@zakkster/lite-camera-max)
[![npm total downloads](https://img.shields.io/npm/dt/@zakkster/lite-camera-max?style=for-the-badge&color=blue)](https://www.npmjs.com/package/@zakkster/lite-camera-max)
[![lite-signal peer](https://img.shields.io/badge/peer-lite--signal-blue?style=for-the-badge)](https://github.com/PeshoVurtoleta/lite-signal)
![TypeScript](https://img.shields.io/badge/TypeScript-Types-informational)
![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

**A reactive boundary for camera controllers.**

Drive any camera with the [`@zakkster/lite-camera`](https://www.npmjs.com/package/@zakkster/lite-camera)
shape on the [`lite-raf`](https://www.npmjs.com/package/@zakkster/lite-raf) loop and
expose its transform as a signal — so a [`lite-scene`](https://www.npmjs.com/package/@zakkster/lite-scene)
root group (or any reactive consumer) **follows the camera automatically**.

`reactiveCamera(cam, opts)` wraps anything shaped like the base camera — `pos`,
`update(dt, px, py)`, an optional `zoom` — so the **same adapter** wraps the free
base camera *and* a full [`lite-camera-pro`](https://www.npmjs.com/package/@zakkster/lite-camera-pro)
in a demo. The camera stays imperative and zero-GC at its hot core; this adds only
the reactive edge.

```
npm install @zakkster/lite-camera-max
```

> **Depends on** `@zakkster/lite-camera` (the free base). **Peers:** `@zakkster/lite-signal`
> and `@zakkster/lite-raf`. ESM only. MIT.
>
> The free base camera is **pan/follow + basic shake, no zoom** — zoom is a
> `lite-camera-pro` feature, surfaced when the adapter wraps a pro instance.

---

## Use with lite-scene

```js
import { signal } from "@zakkster/lite-signal";
import { startFrames } from "@zakkster/lite-raf";
import { Scene, group, circle } from "@zakkster/lite-scene";
import { createReactiveCamera } from "@zakkster/lite-camera-max";

startFrames();                                  // start the loop once

const player = signal([0, 0]);                  // the thing to follow
const cam = createReactiveCamera(800, 600, 5000, 5000, { target: player });
cam.camera.lerpSpeed = 6;

const scene = Scene(canvas);
scene.root(
  group(cam.sceneTransform(800, 600),           // <- camera drives the root transform
    circle({ x: () => player()[0], y: () => player()[1], radius: 12, fill: "#3df" }),
    // ...the rest of the world
  ),
);

// move the player anywhere; the camera follows and the scene re-renders
player.set([1200, 900]);
```

`sceneTransform(vw, vh)` returns `{ x, y, scaleX, scaleY }` accessors that center
the camera on the viewport; spread them onto a root group. Or read `cam.x()`,
`cam.y()`, `cam.zoom()` directly and build your own mapping.

---

## How it flows

```mermaid
flowchart LR
    P["follow target<br/>(a signal)"] -->|read each frame| U["camera.update(dt, x, y)"]
    F["lite-raf frameDelta"] -->|dt each frame| U
    U --> G{"transform<br/>changed?"}
    G -->|yes| V["view signal<br/>(reused object)"]
    G -->|no| SKIP["skip -- no redraw"]
    V --> S["lite-scene root transform<br/>-> dirty-list redraw"]
```

One signal carries the whole transform `{ x, y, zoom }` — not a fan-out of
per-field signals, because when the camera moves *everything* moves, so granular
signals would buy nothing. An idle camera skips the pulse, so a still camera
triggers no redraw.

---

## Driving it yourself

The default driver needs the `lite-raf` loop running (`startFrames()`, browser
rAF). For a fixed-step sim, headless use, or tests, pass `{ manual: true }` and
step it:

```js
const cam = reactiveCamera(myCamera, { manual: true });
cam.setTarget(640, 360);
// in your loop:
cam.tick(deltaMs);
```

A camera is a continuous system, so unlike a spring it does **not** auto-rest — it
runs while started. Call `stop()` / `dispose()` to halt.

---

## Wrapping lite-camera-pro

The adapter is generic, so a full `CinematicCameraPro` (which has `pos`, `update`,
`zoom`) wraps unchanged — and now the view pulse carries `zoom` too:

```js
import { CinematicCameraPro } from "@zakkster/lite-camera-pro";
import { reactiveCamera } from "@zakkster/lite-camera-max";

const cam = reactiveCamera(new CinematicCameraPro(800, 600, 5000, 5000), { target: player });

cam.camera.shakePreset("EXPLOSION");            // pro features via .camera
cam.camera.createSequence().moveTo(0, 0, 800).zoomTo(2, 600).play();
```

> **Shake caveat.** Pro's shake/rotation is applied at draw time in
> `cam.camera.apply(ctx)`; the view pulse carries the deterministic position + zoom.
> For a scene that should also shake, apply the shake at the render layer (or fold
> the shake offset into the transform yourself). The pulse is the smooth follow
> transform.

---

## Zero-GC

A frame advances the camera, compares scalars, and at most sets one signal against
a **reused** view object — no allocation. Verified at **5,000 frames flat** on the
engine's pool counters. Idle frames skip the pulse entirely.

---

## API

```ts
reactiveCamera(cam, opts?): ReactiveCamera
createReactiveCamera(viewW, viewH, worldW, worldH, opts?): ReactiveCamera   // base + wrap
createCameraMax(registry): { reactiveCamera, createReactiveCamera }         // non-default registry

interface ReactiveCameraOptions {
  target?: () => [number, number] | { x: number; y: number }   // follow point, read each frame
  manual?: boolean                                             // drive via tick() instead of lite-raf
  seed?: number                                                // createReactiveCamera only
}

interface ReactiveCamera {
  view(): { x: number; y: number; zoom: number }   // reactive snapshot
  x(): number; y(): number; zoom(): number          // reactive scalar views
  sceneTransform(vw: number, vh: number): { x; y; scaleX; scaleY }   // accessors for a root group
  setTarget(x: number, y: number): void
  tick(dtMs: number): void                           // manual drive
  start(): void; stop(): void
  addTrauma(a: number): void                         // pass-through
  apply(ctx: CanvasRenderingContext2D): void         // pass-through
  camera: CameraLike                                 // the wrapped instance (pro methods here)
  dispose(): void
}
```

Created inside an owning scope, it auto-disposes with it (`onCleanup`); otherwise
call `dispose()`.

---

## License

MIT (c) 2026 Zahary Shinikchiev &lt;shinikchiev@yahoo.com&gt;
