/**
 * @zakkster/lite-camera-max v1.0.0
 * -----------------------------------------------------------------------------
 * A reactive boundary for camera controllers: drive any camera with the
 * lite-camera shape on the lite-raf loop and expose its transform as a signal,
 * so a lite-scene root group (or any reactive consumer) follows it.
 *
 * reactiveCamera(cam, opts) wraps ANY object shaped like @zakkster/lite-camera --
 * `pos` (Float32Array [x, y]), `update(dt, px, py, pvx?, pvy?)`, and an optional
 * `zoom` -- so the SAME adapter wraps the free base camera here AND a full
 * @zakkster/lite-camera-pro in a demo (pro just adds `zoom` and cinematic methods,
 * which the adapter passes through via `.camera`).
 *
 * -- THE VIEW PULSE (one signal, not granular) --
 * Each frame the adapter advances the camera and, IF the transform changed, sets a
 * single `view` signal (reused object, equals:()=>false) to { x, y, zoom }. One
 * read per frame, not a fan-out of per-field signals -- because when the camera
 * moves, everything moves, so granular signals would buy nothing. lite-scene reads
 * the view (or the x/y/zoom accessors over it) and its dirty-list redraws. When the
 * camera is idle the pulse is skipped, so a still camera triggers no redraw.
 *
 * -- DRIVE MODES --
 * Default: subscribes to lite-raf's frameDelta (requires startFrames(); browser).
 * { manual: true }: call tick(dtMs) yourself -- fixed-step sims, headless, tests.
 *
 * A camera is a continuous system, so (unlike a spring) it does not auto-rest; it
 * runs while started. stop()/dispose() to halt.
 *
 * Zero-GC: a frame advances the camera, compares scalars, and at most sets one
 * signal against a reused object -- no allocation.
 *
 * MIT (c) 2026 Zahary Shinikchiev
 */

import { CinematicCamera } from "@zakkster/lite-camera";
import {
    signal as _signal,
    untrack as _untrack,
    onCleanup as _onCleanup,
    dispose as _dispose,
} from "@zakkster/lite-signal";
import { frameDelta } from "@zakkster/lite-raf";

const NEVER_EQUAL = () => false;
const MAX_FRAME_DT = 0.25;   // clamp tab-refocus gaps (seconds)

/**
 * Bind the factory to a registry (the view signal lives there). Default-bound
 * `reactiveCamera` / `createReactiveCamera` are exported.
 * @param {{signal:Function, untrack:Function, onCleanup:Function, dispose:Function}} reg
 */
export function createCameraMax(reg) {
    const signal = reg.signal;
    const untrack = reg.untrack;
    const onCleanup = reg.onCleanup;
    const dispose = reg.dispose;

    /**
     * @param {{ pos: ArrayLike<number>, update: Function, zoom?: number }} cam  any lite-camera-shaped controller
     * @param {object} [opts]  { target, manual }
     *   target: accessor returning the follow point as [x,y] or {x,y} (read each frame).
     *   manual: do not subscribe to lite-raf; drive via tick(dtMs).
     * @returns {object} reactive camera handle
     */
    function reactiveCamera(cam, opts) {
        const targetFn = opts && opts.target;
        const manual = !!(opts && opts.manual);

        // follow point (used when no target accessor is supplied)
        let fx = cam.pos ? cam.pos[0] : 0;
        let fy = cam.pos ? cam.pos[1] : 0;

        const _view = { x: cam.pos ? cam.pos[0] : 0, y: cam.pos ? cam.pos[1] : 0, zoom: cam.zoom != null ? cam.zoom : 1 };
        const viewSig = signal(_view, { equals: NEVER_EQUAL });

        let lx = _view.x, ly = _view.y, lz = _view.zoom;   // last pulsed transform
        let unsubFrame = null;
        let disposed = false;

        const stop = () => { if (unsubFrame) { unsubFrame(); unsubFrame = null; } };

        const readFollow = () => {
            if (!targetFn) return;
            const t = untrack(targetFn);
            if (t == null) return;
            if (Array.isArray(t)) { fx = t[0]; fy = t[1]; }
            else { fx = t.x; fy = t.y; }
        };

        // advance one frame; pulse the view signal only if the transform changed
        const tick = (dtMs) => {
            if (disposed) return;
            let dt = dtMs * 0.001;
            if (dt > MAX_FRAME_DT) dt = MAX_FRAME_DT;
            readFollow();
            cam.update(dt, fx, fy);
            const nx = cam.pos[0], ny = cam.pos[1], nz = cam.zoom != null ? cam.zoom : 1;
            if (nx !== lx || ny !== ly || nz !== lz) {
                _view.x = nx; _view.y = ny; _view.zoom = nz;
                lx = nx; ly = ny; lz = nz;
                viewSig.set(_view);   // equals:false -> fires despite the reused reference
            }
        };

        const start = () => {
            if (manual || disposed || unsubFrame) return;
            unsubFrame = frameDelta.subscribe(tick);
        };

        const read = {
            /** Reactive transform snapshot: { x, y, zoom }. Tracked read. */
            view: () => viewSig(),
            /** Reactive camera world-x. */
            x: () => viewSig().x,
            /** Reactive camera world-y. */
            y: () => viewSig().y,
            /** Reactive zoom (1 for cameras without zoom). */
            zoom: () => viewSig().zoom,
            /**
             * Prop object for a lite-scene root group that centers the camera on a
             * `vw` x `vh` viewport: world point (x,y) maps to screen center, scaled
             * by zoom. Spread onto a root group: group(scene.sceneTransform(w,h), ...children)
             */
            sceneTransform: (vw, vh) => ({
                x: () => vw * 0.5 - viewSig().x * viewSig().zoom,
                y: () => vh * 0.5 - viewSig().y * viewSig().zoom,
                scaleX: () => viewSig().zoom,
                scaleY: () => viewSig().zoom,
            }),
            /** Set the follow point directly (ignored if a `target` accessor was given). */
            setTarget: (x, y) => { fx = x; fy = y; },
            /** Manually advance by dtMs (manual mode / fixed-step sims). */
            tick: (dtMs) => tick(dtMs),
            /** (Re)start the lite-raf drive. */
            start,
            /** Stop the lite-raf drive (camera state is retained). */
            stop,
            /** Pass-through trauma (if the wrapped camera supports it). */
            addTrauma: (a) => { if (typeof cam.addTrauma === "function") cam.addTrauma(a); },
            /** Pass-through canvas apply (the camera's own transform, incl. shake/zoom). */
            apply: (ctx) => { if (typeof cam.apply === "function") cam.apply(ctx); },
            /** The wrapped camera instance -- reach pro-only methods (zoom, sequences, ...) here. */
            camera: cam,
            /** Stop driving and dispose the view signal. */
            dispose: () => {
                if (disposed) return;
                disposed = true;
                stop();
                dispose(viewSig);
            },
        };

        if (!manual) start();
        try { onCleanup(read.dispose); } catch (_e) { /* no owner */ }
        return read;
    }

    /**
     * Convenience: construct a free base @zakkster/lite-camera and wrap it.
     * (For zoom + cinematic features, wrap a @zakkster/lite-camera-pro instance
     * with reactiveCamera() directly.)
     */
    function createReactiveCamera(viewW, viewH, worldW, worldH, opts) {
        const cam = new CinematicCamera(viewW, viewH, worldW, worldH, opts && opts.seed);
        return reactiveCamera(cam, opts);
    }

    return { reactiveCamera, createReactiveCamera };
}

const _default = createCameraMax({
    signal: _signal, untrack: _untrack, onCleanup: _onCleanup, dispose: _dispose,
});

export const reactiveCamera = _default.reactiveCamera;
export const createReactiveCamera = _default.createReactiveCamera;
