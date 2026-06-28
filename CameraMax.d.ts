/**
 * @zakkster/lite-camera-max -- a reactive boundary for lite-camera-shaped cameras.
 *
 * Drive any camera with the lite-camera shape on the lite-raf loop and expose its
 * transform as a signal, so a lite-scene root group follows it. The same adapter
 * wraps the free base camera and a full @zakkster/lite-camera-pro.
 */

export type FollowPoint = [number, number] | { x: number; y: number };

/** The minimal camera shape the adapter drives. lite-camera and lite-camera-pro both satisfy it. */
export interface CameraLike {
    pos: ArrayLike<number>;
    update(dt: number, px: number, py: number, pvx?: number, pvy?: number): void;
    zoom?: number;
    addTrauma?(amount: number): void;
    apply?(ctx: CanvasRenderingContext2D): void;
}

/** Reactive transform snapshot. */
export interface View {
    x: number;
    y: number;
    zoom: number;
}

/** Accessor bundle for a lite-scene root group (spread onto the group's props). */
export interface SceneTransform {
    x: () => number;
    y: () => number;
    scaleX: () => number;
    scaleY: () => number;
}

export interface ReactiveCameraOptions {
    /** Accessor for the follow point, read each frame (a signal works). */
    target?: () => FollowPoint;
    /** Do not subscribe to lite-raf; drive via tick(dtMs). Default false. */
    manual?: boolean;
    /** Seed for the base camera (createReactiveCamera only). */
    seed?: number;
}

export interface ReactiveCamera {
    /** Reactive transform snapshot { x, y, zoom }. */
    view(): View;
    x(): number;
    y(): number;
    zoom(): number;
    /** Prop accessors that center the camera on a vw x vh viewport, for a lite-scene root group. */
    sceneTransform(viewW: number, viewH: number): SceneTransform;
    /** Set the follow point directly (ignored if a `target` accessor was given). */
    setTarget(x: number, y: number): void;
    /** Manually advance by dtMs (manual mode / fixed-step sims). */
    tick(dtMs: number): void;
    /** (Re)start the lite-raf drive. */
    start(): void;
    /** Stop the lite-raf drive (state retained). */
    stop(): void;
    /** Pass-through trauma if the wrapped camera supports it. */
    addTrauma(amount: number): void;
    /** Pass-through canvas apply (the camera's own transform, incl. shake/zoom). */
    apply(ctx: CanvasRenderingContext2D): void;
    /** The wrapped camera instance (reach pro-only methods here). */
    camera: CameraLike;
    /** Stop driving and dispose the view signal. */
    dispose(): void;
}

/** Wrap any lite-camera-shaped controller with a reactive transform surface. */
export function reactiveCamera(cam: CameraLike, opts?: ReactiveCameraOptions): ReactiveCamera;

/** Construct a free base @zakkster/lite-camera and wrap it. */
export function createReactiveCamera(
    viewW: number, viewH: number, worldW: number, worldH: number, opts?: ReactiveCameraOptions,
): ReactiveCamera;

export interface SignalRegistry {
    signal: (...args: any[]) => any;
    untrack: (...args: any[]) => any;
    onCleanup: (...args: any[]) => any;
    dispose: (...args: any[]) => any;
}

export interface CameraMaxFactory {
    reactiveCamera: typeof reactiveCamera;
    createReactiveCamera: typeof createReactiveCamera;
}

/** Bind the factory's view signal to a registry; default exports use the default registry. */
export function createCameraMax(reg: SignalRegistry): CameraMaxFactory;
