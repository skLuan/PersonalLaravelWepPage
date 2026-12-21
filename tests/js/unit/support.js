// Test doubles for the unit tests (3D, storage, audio, Tone.js).
import { vi } from 'vitest';
import { BoxGeometry, DataTexture, Group, Mesh, MeshStandardMaterial } from 'three';

/**
 * Stands in for GLTFLoader (jsdom can't fetch or decode a .glb). Like
 * squid_mini2.glb: several box meshes, each with its own transform, sharing
 * one textured material. Overall 1 wide (x), 1 high (y), 7 long (z: -2.5..4.5).
 */
export function fakeSquidGLTF() {
    const map = new DataTexture(new Uint8Array([220, 16, 95, 255]), 1, 1);
    const material = new MeshStandardMaterial({ map });
    const scene = new Group();
    for (const z of [-2, 0, 4]) {
        const mesh = new Mesh(new BoxGeometry(1, 1, 1), material);
        mesh.position.set(0, 0, z);
        scene.add(mesh);
    }
    return { scene, material, map };
}

/** A World `loadModel` that resolves to a fresh fake glTF each time. */
export const loadFakeModel = async () => fakeSquidGLTF();

/** Stands in for THREE.WebGLRenderer (jsdom has no WebGL). */
export function createFakeRenderer() {
    return {
        domElement: document.createElement('canvas'),
        animationLoop: null,
        renders: 0,
        disposed: false,
        contextLost: false,
        setAnimationLoop(fn) {
            this.animationLoop = fn;
        },
        render() {
            this.renders++;
        },
        setSize() {},
        setPixelRatio() {},
        dispose() {
            this.disposed = true;
        },
        forceContextLoss() {
            this.contextLost = true;
        },
    };
}

/**
 * Counts listeners on window and document that are still attached, whether
 * removed by removeEventListener or by an AbortSignal.
 */
export function trackListeners() {
    const proto = EventTarget.prototype;
    const add = proto.addEventListener;
    const remove = proto.removeEventListener;
    const active = new Set();
    const tracked = (target) => target === window || target === document;
    const capture = (options) => (typeof options === 'boolean' ? options : Boolean(options?.capture));

    proto.addEventListener = function (type, fn, options) {
        if (tracked(this) && fn && !options?.signal?.aborted) {
            const entry = { target: this, type, fn, capture: capture(options) };
            active.add(entry);
            // Use the original method so the signal's own listener isn't tracked.
            options?.signal && add.call(options.signal, 'abort', () => active.delete(entry), { once: true });
        }
        return add.call(this, type, fn, options);
    };
    proto.removeEventListener = function (type, fn, options) {
        for (const entry of active) {
            if (entry.target === this && entry.type === type && entry.fn === fn && entry.capture === capture(options)) {
                active.delete(entry);
            }
        }
        return remove.call(this, type, fn, options);
    };

    return {
        get count() {
            return active.size;
        },
        types: () => [...active].map((e) => `${e.target === window ? 'window' : 'document'}:${e.type}`),
        restore() {
            proto.addEventListener = add;
            proto.removeEventListener = remove;
        },
    };
}

/** window.matchMedia stub; set `.matches` and call `.change()` to flip it. */
export function stubReducedMotion(matches = false) {
    const listeners = new Set();
    const query = {
        matches,
        media: '(prefers-reduced-motion: reduce)',
        addEventListener: (_type, fn, options) => {
            listeners.add(fn);
            options?.signal?.addEventListener('abort', () => listeners.delete(fn));
        },
        removeEventListener: (_type, fn) => listeners.delete(fn),
        change(next) {
            this.matches = next;
            listeners.forEach((fn) => fn({ matches: next }));
        },
        get listenerCount() {
            return listeners.size;
        },
    };
    window.matchMedia = () => query;
    return query;
}

/** A Storage double (Map-backed); `blocked` makes every call throw, like Safari private mode. */
export function fakeStorage({ blocked = false } = {}) {
    const map = new Map();
    const guard = () => {
        if (blocked) throw new DOMException('blocked', 'SecurityError');
    };
    return {
        map,
        getItem: (key) => (guard(), map.has(key) ? map.get(key) : null),
        setItem: (key, value) => (guard(), void map.set(key, String(value))),
        removeItem: (key) => (guard(), void map.delete(key)),
    };
}

/** An AudioParam double: keeps `value` and the automation calls in `events`. */
function fakeParam(value = 0) {
    const param = {
        value,
        events: [],
        setValueAtTime(v, t) {
            param.events.push(['set', v, t]);
            param.value = v;
            return param;
        },
        linearRampToValueAtTime(v, t) {
            param.events.push(['linear', v, t]);
            return param;
        },
        exponentialRampToValueAtTime(v, t) {
            param.events.push(['exp', v, t]);
            return param;
        },
        setTargetAtTime(v, t, tau) {
            param.events.push(['target', v, t, tau]);
            return param;
        },
        cancelScheduledValues(t) {
            param.events.push(['cancel', t]);
            return param;
        },
        /** The value of the last set/ramp/target call (where the param is heading). */
        get goal() {
            const last = [...param.events].reverse().find((event) => event[0] !== 'cancel');
            return last ? last[1] : param.value;
        },
    };
    return param;
}

/** A Tone.js Param double: `value` plus every ramp in `events` (`goal` = where it is heading). */
function fakeToneParam(value = 0) {
    const param = { value, events: [] };
    for (const method of ['rampTo', 'linearRampTo', 'exponentialRampTo', 'setValueAtTime']) {
        param[method] = (v, ...rest) => {
            param.events.push([method, v, ...rest]);
            if (method === 'setValueAtTime') param.value = v;
            return param;
        };
    }
    Object.defineProperty(param, 'goal', {
        get: () => (param.events.length ? param.events.at(-1)[1] : param.value),
    });
    return param;
}

/**
 * A Tone.js double for the engine tests (Tone needs real Web Audio). Every
 * node records its options, connections and calls (`calls`: [method, ...args]);
 * `tone.nodes` lists them in creation order, `tone.of(kind)` by class name.
 * Loops keep their callback (`loop.callback(time)` plays one step).
 */
export function createFakeTone() {
    const nodes = [];
    let now = 10;
    class Node {
        constructor(kind, a, b) {
            this.kind = kind;
            this.voice = typeof a === 'function' ? a.kind : null; // PolySynth(VoiceClass, options)
            this.options = this.voice ? b ?? {} : a;
            if (kind === 'Loop') {
                this.callback = a;
                this.options = { interval: b };
            }
            const options = typeof this.options === 'object' && this.options ? this.options : {};
            this.calls = [];
            this.connections = [];
            this.state = 'stopped';
            this.disposed = false;
            this.gain = fakeToneParam(typeof a === 'number' ? a : 1);
            this.frequency = fakeToneParam(options.frequency ?? 0);
            this.depth = fakeToneParam(options.depth ?? 0);
            this.volume = fakeToneParam(options.volume ?? 0);
            this.min = options.min;
            this.max = options.max;
            nodes.push(this);
        }
        #record(method, args) {
            this.calls.push([method, ...args]);
            return this;
        }
        connect(to) {
            this.connections.push(to);
            return this;
        }
        chain(...targets) {
            let from = this;
            for (const target of targets) {
                from.connect(target);
                from = target;
            }
            return this;
        }
        start(...args) {
            this.state = 'started';
            return this.#record('start', args);
        }
        stop(...args) {
            this.state = 'stopped';
            return this.#record('stop', args);
        }
        triggerAttack(...args) {
            return this.#record('triggerAttack', args);
        }
        triggerAttackRelease(...args) {
            return this.#record('triggerAttackRelease', args);
        }
        releaseAll(...args) {
            return this.#record('releaseAll', args);
        }
        dispose() {
            this.disposed = true;
            return this;
        }
        /** Calls of one method. */
        called(method) {
            return this.calls.filter((call) => call[0] === method);
        }
    }

    const transport = {
        state: 'stopped',
        bpm: fakeToneParam(120),
        PPQ: 192,
        ticks: 0,
        start() {
            transport.state = 'started';
        },
        stop() {
            transport.state = 'stopped';
        },
        cancel: vi.fn(),
        nextSubdivision: () => now + 0.25,
    };
    const destination = new Node('Destination');
    nodes.length = 0; // the destination is not the engine's
    const classes = {};
    const tone = new Proxy(
        {
            nodes,
            transport,
            destination,
            setContext: vi.fn(),
            getTransport: () => transport,
            getDestination: () => destination,
            now: () => now,
            /** Move the clock (seconds). */
            advance(seconds) {
                now += seconds;
            },
            of: (kind) => nodes.filter((node) => node.kind === kind),
        },
        {
            get(target, name) {
                if (name in target || typeof name !== 'string') return target[name];
                // Any other name is a node class (Gain, PolySynth, FMSynth, Loop…).
                classes[name] ??= Object.assign(
                    class extends Node {
                        constructor(a, b) {
                            super(name, a, b);
                        }
                    },
                    { kind: name }
                );
                return classes[name];
            },
        }
    );
    return tone;
}

/**
 * A Web Audio double (jsdom has none). Nodes record their connections and
 * params; sources record start/stop. `advance(seconds)` moves the clock and
 * ends the sources whose stop time has passed (calling `onended`).
 */
export class FakeAudioContext {
    static created = [];

    constructor() {
        this.currentTime = 0;
        this.sampleRate = 8000;
        this.state = 'running';
        this.nodes = [];
        this.listeners = new Set();
        this.destination = this.#node('destination');
        FakeAudioContext.created.push(this);
    }

    #node(kind, params = {}) {
        const node = {
            kind,
            connections: [],
            disconnected: false,
            connect: (target) => {
                node.connections.push(target);
                return target;
            },
            disconnect: () => {
                node.disconnected = true;
                node.connections = [];
            },
            ...params,
        };
        this.nodes.push(node);
        return node;
    }

    #source(kind, params) {
        const node = this.#node(kind, {
            started: null,
            stopAt: null,
            ended: false,
            onended: null,
            start: (at = this.currentTime) => {
                node.started = at;
            },
            stop: (at = this.currentTime) => {
                node.stopAt = at; // the last call wins, as in the spec
            },
            ...params,
        });
        return node;
    }

    createGain() {
        return this.#node('gain', { gain: fakeParam(1) });
    }
    createDynamicsCompressor() {
        return this.#node('compressor', {
            threshold: fakeParam(-24),
            knee: fakeParam(30),
            ratio: fakeParam(12),
            attack: fakeParam(0.003),
            release: fakeParam(0.25),
        });
    }
    createDelay() {
        return this.#node('delay', { delayTime: fakeParam(0) });
    }
    createBiquadFilter() {
        return this.#node('filter', { type: 'lowpass', frequency: fakeParam(350), Q: fakeParam(1) });
    }
    createOscillator() {
        return this.#source('oscillator', { type: 'sine', frequency: fakeParam(440), detune: fakeParam(0) });
    }
    createBufferSource() {
        return this.#source('buffer', { buffer: null, loop: false });
    }
    createBuffer(channels, length, sampleRate) {
        const data = Array.from({ length: channels }, () => new Float32Array(length));
        return { length, sampleRate, numberOfChannels: channels, getChannelData: (i) => data[i] };
    }

    /** Sources that are playing now (started, not ended). */
    get playing() {
        return this.nodes.filter((node) => node.started !== null && !node.ended && node.start);
    }

    advance(seconds) {
        this.currentTime += seconds;
        for (const node of this.nodes) {
            if (node.started !== null && node.stopAt !== null && !node.ended && node.stopAt <= this.currentTime) {
                node.ended = true;
                node.onended?.();
            }
        }
    }

    #setState(state) {
        if (this.state === state) return;
        this.state = state;
        this.listeners.forEach((listener) => listener());
        this.onstatechange?.();
    }

    addEventListener(type, listener, { signal } = {}) {
        if (type !== 'statechange') return;
        this.listeners.add(listener);
        signal?.addEventListener('abort', () => this.listeners.delete(listener));
    }

    resume() {
        this.#setState('running');
        return Promise.resolve();
    }
    suspend() {
        this.#setState('suspended');
        return Promise.resolve();
    }
    close() {
        this.#setState('closed');
        return Promise.resolve();
    }
}

export function setScrollY(y) {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
}

export function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
