import { test } from "node:test";
import assert from "node:assert/strict";
import { signal, effect, stats, createScope } from "@zakkster/lite-signal";
import { reactiveCamera, createReactiveCamera, createCameraMax } from "../CameraMax.js";

function withRoot(fn) {
    let ret;
    const disposer = createScope((d) => { ret = fn(); return d; });
    return { value: ret, dispose: disposer };
}

function run(cam, frames, dtMs = 1000 / 60) {
    for (let i = 0; i < frames; i++) cam.tick(dtMs);
}

// A minimal duck-typed camera: proves the adapter is not coupled to the base
// (this is what lets a demo wrap lite-camera-pro). Has zoom, so we exercise it too.
function fakeCamera(initial = { x: 0, y: 0, zoom: 1 }) {
    return {
        pos: new Float32Array([initial.x, initial.y]),
        zoom: initial.zoom,
        traumaCalls: 0,
        update(dt, px, py) {                // simple lerp toward (px,py)
            this.pos[0] += (px - this.pos[0]) * 8 * dt;
            this.pos[1] += (py - this.pos[1]) * 8 * dt;
        },
        addTrauma() { this.traumaCalls++; },
    };
}

test("follows a target accessor; the view signal tracks the camera", () => {
    const target = signal([1000, 800]);
    const r = withRoot(() => reactiveCamera(fakeCamera(), { target, manual: true }));
    const cam = r.value;
    run(cam, 200);
    assert.ok(Math.abs(cam.x() - 1000) < 1 && Math.abs(cam.y() - 800) < 1, `reached target (${cam.x().toFixed(1)},${cam.y().toFixed(1)})`);
    target.set([0, 0]);
    run(cam, 200);
    assert.ok(Math.abs(cam.x()) < 1 && Math.abs(cam.y()) < 1, "re-followed to origin");
    r.dispose();
});

test("setTarget drives the follow point when no accessor is given", () => {
    const r = withRoot(() => reactiveCamera(fakeCamera(), { manual: true }));
    const cam = r.value;
    cam.setTarget(500, 250);
    run(cam, 200);
    assert.ok(Math.abs(cam.x() - 500) < 1 && Math.abs(cam.y() - 250) < 1);
    r.dispose();
});

test("view() is one reactive snapshot { x, y, zoom }", () => {
    const r = withRoot(() => reactiveCamera(fakeCamera({ x: 0, y: 0, zoom: 2 }), { manual: true }));
    const cam = r.value;
    cam.setTarget(100, 100); run(cam, 100);
    const v = cam.view();
    assert.deepEqual(Object.keys(v).sort(), ["x", "y", "zoom"]);
    assert.equal(v.zoom, 2, "zoom passed through from the wrapped camera");
    r.dispose();
});

test("the view pulse is gated -- idle frames do not re-fire", () => {
    const r = withRoot(() => reactiveCamera(fakeCamera(), { manual: true }));
    const cam = r.value;
    cam.setTarget(300, 0);
    let runs = 0;
    const stop = effect(() => { cam.view(); runs++; });
    run(cam, 400);                       // moves, settles exactly at 300
    const movingRuns = runs;
    assert.ok(movingRuns > 1, "effect re-ran while the camera moved");
    run(cam, 100);                       // now idle at the target
    assert.equal(runs, movingRuns, "no further pulses while idle (gated)");
    stop(); r.dispose();
});

test("sceneTransform centers the camera on the viewport", () => {
    const r = withRoot(() => reactiveCamera(fakeCamera({ x: 0, y: 0, zoom: 2 }), { manual: true }));
    const cam = r.value;
    cam.setTarget(100, 50); run(cam, 300);  // settle near (100,50), zoom 2
    const t = cam.sceneTransform(800, 600);
    // x = vw/2 - camX*zoom ; with camX~100, zoom 2 -> 400 - 200 = 200
    assert.ok(Math.abs(t.x() - (400 - cam.x() * 2)) < 1e-6);
    assert.ok(Math.abs(t.y() - (300 - cam.y() * 2)) < 1e-6);
    assert.equal(t.scaleX(), 2);
    assert.equal(t.scaleY(), 2);
    r.dispose();
});

test("generic over a duck-typed camera; passes through addTrauma and exposes .camera", () => {
    const fake = fakeCamera();
    const r = withRoot(() => reactiveCamera(fake, { manual: true }));
    const cam = r.value;
    cam.addTrauma(0.5);
    assert.equal(fake.traumaCalls, 1, "addTrauma delegated to the wrapped camera");
    assert.equal(cam.camera, fake, ".camera exposes the wrapped instance");
    r.dispose();
});

test("createReactiveCamera wraps a real base CinematicCamera (no zoom -> 1)", () => {
    const r = withRoot(() => createReactiveCamera(800, 600, 5000, 5000, { manual: true }));
    const cam = r.value;
    cam.camera.lerpSpeed = 8;
    cam.setTarget(1200, 900); run(cam, 200);
    assert.ok(cam.x() > 0 && cam.y() > 0, "base camera followed");
    assert.equal(cam.zoom(), 1, "base has no zoom -> reported as 1");
    r.dispose();
});

test("driving is zero-GC", () => {
    const r = withRoot(() => reactiveCamera(fakeCamera(), { manual: true }));
    const cam = r.value;
    cam.setTarget(640, 360);
    for (let i = 0; i < 300; i++) cam.tick(1000 / 60);   // warm
    const base = stats();
    for (let i = 0; i < 5000; i++) {
        cam.setTarget((i % 2) ? 640 : 100, 360);   // keep it moving so the pulse fires
        cam.tick(1000 / 60);
    }
    const after = stats();
    assert.equal(after.poolGrowths - base.poolGrowths, 0, "no pool growth");
    assert.equal(after.totalAllocations - base.totalAllocations, 0, "no node allocations: reused view object, gated pulse");
    r.dispose();
});

test("dispose() releases the view signal to baseline", () => {
    const base = stats();
    const r = withRoot(() => reactiveCamera(fakeCamera(), { manual: true }));
    assert.ok(stats().activeNodes > base.activeNodes);
    r.value.setTarget(10, 10); run(r.value, 5);
    r.dispose();
    assert.equal(stats().activeNodes, base.activeNodes, "view signal disposed");
});

test("createCameraMax binds to an explicit registry", async () => {
    const mod = await import("@zakkster/lite-signal");
    const { reactiveCamera: rc } = createCameraMax(mod);
    const r = withRoot(() => rc(fakeCamera(), { manual: true }));
    r.value.setTarget(50, 50); run(r.value, 200);
    assert.ok(Math.abs(r.value.x() - 50) < 1);
    r.dispose();
});
