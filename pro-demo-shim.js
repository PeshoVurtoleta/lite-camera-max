/**
 * INTERNAL DEMO SHIM -- not part of the published package (lives outside `files`).
 *
 * The reactive camera for the lite-room / lite-twitch demo, where the full
 * (paid, frozen) @zakkster/lite-camera-pro provides the cinematic wow -- zoom,
 * shake presets, timeline sequences, parallax, bounds. lite-camera-max's adapter
 * is generic, so it wraps a CinematicCameraPro instance UNCHANGED; this file just
 * shows the assembly. Vendor lite-camera-pro into the demo build; it is your code.
 */

import { signal } from "@zakkster/lite-signal";
import { startFrames } from "@zakkster/lite-raf";
import { reactiveCamera } from "@zakkster/lite-camera-max";
import { CinematicCameraPro } from "@zakkster/lite-camera-pro";   // full, paid engine -- vendored in the demo

export function createDemoCamera(viewW, viewH, worldW, worldH, target) {
    startFrames();   // app-level; safe to call once

    const pro = new CinematicCameraPro(viewW, viewH, worldW, worldH);
    const cam = reactiveCamera(pro, { target });   // view pulse now carries zoom too

    return {
        cam,                                  // cam.view()/x()/y()/zoom(), cam.sceneTransform(...)
        // pro features reached through cam.camera:
        explode: () => cam.camera.shakePreset("EXPLOSION"),
        bossReveal: (x, y) => cam.camera.createSequence().moveTo(x, y, 800).zoomTo(2, 600).play(),
        setZoom: (z, ms) => cam.camera.setZoom(z, ms),
    };
}

/*
 * SEQUENCE TIMING: pro's sequences advance off the dt you pass to cam.tick / its own
 * update. To sync them to a shared app clock (pause / seek / timescale), drive from
 * @zakkster/lite-clock instead of letting lite-raf tick directly -- create the camera
 * with { manual: true } and call cam.tick(clock.deltaMs) inside your clock's frame.
 *
 * SHAKE INTO THE SCENE: cam.camera.apply(ctx) bakes shake+zoom into the canvas
 * transform. If lite-scene owns the transform via cam.sceneTransform(...), apply the
 * shake offset at the render layer (a small ctx nudge around scene.render), since the
 * view pulse intentionally carries only the smooth, deterministic follow transform.
 */
