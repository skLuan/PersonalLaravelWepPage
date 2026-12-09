import { MathUtils, Plane, Raycaster, Vector2, Vector3 } from "three";
import { Level } from "./Level.js";
import { createAbyssField } from "../components/abyssField.js";
import { Sonar } from "../components/sonar.js";

/** Clicks on these never send a ping (they do their own thing). */
const INTERACTIVE = "a, button, input, select, textarea, label, summary, [role='button'], [data-ping]";
/** The same element pings at most this often (ms) on hover/focus. */
const ELEMENT_COOLDOWN = 1200;

const ACCENT = { dark: "#FFC030", light: "#DC105F" };

/**
 * Portfolio: "Ping" (docs/DESIGN.md). The page is a sonar.
 *
 * - One driver, `depth` (0 sea → 0.5 space → 1 screen), set by where the
 *   viewport is relative to the page's `[data-depth]` bands, eased in tick().
 *   It morphs the particle field (components/abyssField.js).
 * - Pings (components/sonar.js) leave the sub every few seconds at rest, on a
 *   click/tap on the water, and from any `[data-ping]` element on hover/focus.
 *   Squids the front passes glow for a moment, like sonar contacts.
 * - The school's path moves down with the camera, so it stays in view.
 *
 * Nothing moves under reduced motion: no pings, the field is a still frame.
 */
class PortfolioLevel extends Level {
    static id = "portfolio";

    static config = {
        ...Level.config,
        pathColor: "#101828",
        showPath: false,
        // Kept as the reference look (Luan, 2026-12-08): no day/night here,
        // Ping has its own theme handling (setTheme below).
        dayNight: false,
        // …and no comb jelly: the school keeps following the raw pointer.
        avatar: false,
        // Wide screens: the open water right of the headline. Phones: above it.
        waypoints: [
            { x: 34, y: 0, z: -34 },
            { x: 58, y: 0, z: -28 },
            { x: 56, y: 0, z: 6 },
            { x: 36, y: 0, z: 0 },
        ],
        narrowWaypoints: [
            { x: -12, y: 0, z: -36 },
            { x: 10, y: 0, z: -38 },
            { x: 13, y: 0, z: -18 },
            { x: -10, y: 0, z: -15 },
        ],
        spawn: { x: [34, 56], z: [-30, 2] },
        narrowSpawn: { x: [-10, 10], z: [-36, -16] },
        /** Where the school waits before any input (viewport fractions): right of the headline. */
        pointerPark: { x: 0.78, y: 0.3 },
        squids: { ...Level.config.squids, color: "#DC105F" },
        /** The path is shifted with the camera in steps of this many world units. */
        followStep: 24,
        field: { count: 3000, x: [-90, 90], y: [-30, -2], z: [-70, 340], grid: 4, size: 1.6 },
        sonar: { pool: 4, maxRadius: 46, duration: 2.6, y: 0.5 },
        /** Seconds between pings when nobody pings; first one shortly after load. */
        idlePing: 7,
        firstPing: 1.2,
    };

    async load() {
        await super.load();
        this.path.lines.visible = this.config.showPath;
        if (this.currentWaypointsSource === this.config.narrowWaypoints) {
            const { x, z } = this.config.narrowSpawn;
            for (const vehicle of this.vehicles) {
                vehicle.position.set(MathUtils.randFloat(x[0], x[1]), 0, MathUtils.randFloat(z[0], z[1]));
            }
        }

        this.field = createAbyssField(this.config.field);
        this.sonar = new Sonar(this.config.sonar);
        this.root.add(this.field.points, this.sonar.group);
        this.disposables.push(this.field, this.sonar);

        this.depth = 0;
        this.depthTarget = 0;
        this.offsetZ = 0;
        this.stops = [];
        this.viewportHeight = this.world.viewport.height || window.innerHeight || 0;
        this.sincePing = this.config.idlePing - this.config.firstPing;
        this.elementPings = new WeakMap();

        this._plane = new Plane(new Vector3(0, 1, 0), 0);
        this._ray = new Raycaster();
        this._ndc = new Vector2();
        this._point = new Vector3();
        this._sub = new Vector3();

        // Own listeners, removed when this level is disposed (the World may
        // switch levels without being disposed itself).
        this.events = new AbortController();
        this.#listen(this.events.signal);
        this.#watchTheme();
        this.measure();
    }

    // ── Depth (the driver) ────────────────────────────────────────────────

    /** Cache the bands' page offsets. On load, resize and window load only. */
    measure() {
        if (typeof document === "undefined") return;
        const scrollY = window.scrollY || 0;
        this.viewportHeight = window.innerHeight || this.world.viewport.height || 0;
        this.stops = [...document.querySelectorAll("[data-depth]")]
            .map((element) => {
                const rect = element.getBoundingClientRect();
                return { y: rect.top + scrollY + rect.height / 2, depth: parseFloat(element.dataset.depth) };
            })
            .filter((stop) => Number.isFinite(stop.depth) && Number.isFinite(stop.y))
            .sort((a, b) => a.y - b.y);
        this.onScroll(scrollY);
    }

    /** 0 at the top, each band's depth when it is centred in the viewport, linear between. */
    depthFor(scrollY) {
        const half = this.viewportHeight / 2;
        const center = scrollY + half;
        let previous = { y: half, depth: 0 };
        for (const stop of this.stops) {
            if (center <= stop.y) {
                const span = stop.y - previous.y;
                const t = span > 0 ? Math.min(Math.max((center - previous.y) / span, 0), 1) : 1;
                return previous.depth + (stop.depth - previous.depth) * t;
            }
            previous = stop;
        }
        return previous.depth;
    }

    onScroll(scrollY) {
        if (!this.field) return;
        this.depthTarget = this.depthFor(scrollY);

        // The path (the sub's patrol) follows the camera down the page; no scatter here.
        const { followStep, camera } = this.config;
        const offset = Math.round((scrollY * camera.scrollFactor) / followStep) * followStep;
        if (offset !== this.offsetZ) {
            this.offsetZ = offset;
            this.#applyWaypoints();
        }

        if (!this.world.loop?.running) {
            this.depth = this.depthTarget;
            this.field.uniforms.uDepth.value = this.depth;
        }
    }

    onResize(width) {
        this.currentWaypointsSource = this.waypointsFor(width);
        this.#applyWaypoints();
        this.measure();
    }

    #applyWaypoints() {
        const shifted = this.currentWaypointsSource.map(({ x, y, z }) => ({ x, y, z: z + this.offsetZ }));
        this.path.setWaypoints(shifted);
        // The squids follow the pointer; the path is the sub's patrol.
        this.world.submarine?.setWaypoints(this.path.waypoints);
    }

    // ── Pings ─────────────────────────────────────────────────────────────

    /** Send a ping from a point on screen (client coordinates). */
    pingAtScreen(x, y) {
        const rect = this.world.renderer.domElement.getBoundingClientRect?.();
        const width = rect?.width || this.world.viewport.width;
        const height = rect?.height || this.world.viewport.height;
        if (!width || !height) return null;
        const nx = ((x - (rect?.left || 0)) / width) * 2 - 1;
        const ny = -((y - (rect?.top || 0)) / height) * 2 + 1;
        return this.#pingAtNdc(nx, ny);
    }

    /** Ping from the point on the sea floor right under the sub, as seen by the camera. */
    pingFromSubmarine() {
        const sub = this.world.submarineMesh;
        if (!sub) return null;
        this._sub.copy(sub.position).project(this.world.camera);
        return this.#pingAtNdc(this._sub.x, this._sub.y);
    }

    #pingAtNdc(nx, ny) {
        if (this.world.reducedMotion || !this.sonar) return null;
        this._ndc.set(nx, ny);
        this.world.camera.updateMatrixWorld();
        this._ray.setFromCamera(this._ndc, this.world.camera);
        const point = this._ray.ray.intersectPlane(this._plane, this._point);
        if (!point) return null;
        this.sincePing = 0;
        return this.sonar.emit(point.x, point.z);
    }

    #listen(signal) {
        const options = { passive: true, signal };

        document.addEventListener(
            "click",
            (event) => {
                if (event.target?.closest?.(INTERACTIVE)) return;
                this.pingAtScreen(event.clientX, event.clientY);
            },
            options
        );

        const fromElement = (event) => {
            const element = event.target?.closest?.("[data-ping]");
            if (!element || (event.relatedTarget && element.contains(event.relatedTarget))) return;
            const now = performance.now();
            if (now - (this.elementPings.get(element) ?? -Infinity) < ELEMENT_COOLDOWN) return;
            this.elementPings.set(element, now);
            const rect = element.getBoundingClientRect();
            this.pingAtScreen(rect.left + Math.min(rect.width * 0.08, 40), rect.top + rect.height / 2);
        };
        document.addEventListener("pointerover", fromElement, options);
        document.addEventListener("focusin", fromElement, options);

        // Images and fonts change the page height after DOMContentLoaded.
        window.addEventListener("load", () => this.measure(), options);
    }

    #watchTheme() {
        const html = document.documentElement;
        const apply = () => {
            const theme = html.classList.contains("dark") ? "dark" : "light";
            this.field?.setTheme(theme);
            this.sonar?.setTheme({ color: ACCENT[theme], additive: theme === "dark" });
            this.swim?.uGlowColor?.value.set(ACCENT[theme]);
            if (this.world.running && !this.world.loop.running) this.world.loop.render();
        };
        apply();
        if (typeof MutationObserver !== "undefined") {
            this.themeObserver = new MutationObserver(apply);
            this.themeObserver.observe(html, { attributes: true, attributeFilter: ["class"] });
        }
    }

    // ── Frame ─────────────────────────────────────────────────────────────

    tick(delta) {
        super.tick(delta);
        if (!this.field) return;

        const uniforms = this.field.uniforms;
        this.depth += (this.depthTarget - this.depth) * (1 - Math.exp(-delta * 3));
        uniforms.uTime.value += delta;
        uniforms.uDepth.value = this.depth;
        uniforms.uPixelRatio.value = this.world.renderer.getPixelRatio?.() ?? 1;

        if (delta > 0 && !this.world.reducedMotion) {
            this.sincePing += delta;
            if (this.sincePing >= this.config.idlePing) {
                this.pingFromSubmarine();
                this.sincePing = 0;
            }
        }

        this.sonar.tick(delta);
        this.sonar.pings.forEach((ping, i) => uniforms.uPings.value[i].set(ping.x, ping.z, ping.radius, ping.strength));

        // Contacts: a squid lights up as a front passes and fades after it.
        const fade = Math.exp(-delta * 1.6);
        for (const vehicle of this.vehicles) {
            const contact = this.sonar.glowAt(vehicle.position.x, vehicle.position.z, 5);
            vehicle.glow = Math.max(vehicle.glow * fade, contact);
        }
    }

    dispose() {
        this.events?.abort();
        this.themeObserver?.disconnect();
        this.themeObserver = null;
        super.dispose();
        this.field = null;
        this.sonar = null;
    }
}

export { PortfolioLevel };
