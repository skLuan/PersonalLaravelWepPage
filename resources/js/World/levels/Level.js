import { ConeGeometry, Group, MathUtils, MeshStandardMaterial } from "three";
import * as YUKA from "yuka";
import { PathCreator } from "../components/PathCreator.js";
import { createSquid } from "../components/squid.js";
import { disposeTexture, loadSquidModel } from "../components/squidModel.js";
import { addSwimToMaterial } from "../components/squidSwim.js";
import { EcosystemDriver } from "../systems/EcosystemDriver.js";

/**
 * A level is what one page shows inside the shared World: its own objects,
 * agents and rules. The World loads one level at a time and calls:
 *
 *   load() → tick(delta) every frame → onScroll / onResize → dispose()
 *
 * Everything a level creates hangs from `this.root`, and dispose() frees all
 * of it, so the World can switch levels without leaking.
 *
 * Subclasses usually only override `static config`.
 */
class Level {
    static id = "level";

    static config = {
        pathColor: "#ffffff",
        /** Follow the page's day/night (systems/Daylight.js): shafts by day, glowing squids by night. */
        dayNight: true,
        /** With dayNight: the underwater light shafts by day (systems/Daylight.js). */
        lightShafts: true,
        /** Show the visitor's comb jelly (systems/Avatar.js); the school gathers around it. */
        avatar: true,
        /** Show the World's patrolling submarine and its food (false: hidden, no pellets). */
        submarine: true,
        /** @type {{x: number, y: number, z: number}[]} */
        waypoints: [],
        /** Optional waypoints for viewports up to `narrowMaxWidth` px wide. */
        narrowWaypoints: null,
        narrowMaxWidth: 500,
        squids: {
            count: 5,
            // World units per second. Was 5; slowed to a calmer drift (2026-12-03).
            maxSpeed: 3,
            /**
             * The squid model (see components/squidModel.js). `length` is in
             * world units along the swim direction. Set `model: null` for cones.
             */
            model: {
                url: "/3d_meshes/giant-squid/source/squid_mini2.glb",
                length: 6,
                rotateY: 0,
                /**
                 * Tentacle motion (components/squidSwim.js), all as fractions
                 * of `length`. `anchor` is where the arms leave the head (on the
                 * body axis), `reach` the distance to the longest tip; both
                 * measured from squid_mini2.glb. `amplitude` is the idle wave,
                 * `trail` how far the arms stream back at full speed.
                 * `null` keeps the model rigid.
                 */
                tentacles: {
                    anchor: { x: -0.017, y: 0.012, z: -0.127 },
                    reach: 0.6,
                    amplitude: 0.07,
                    trail: 0.12,
                },
            },
            /**
             * The school chases the pointer and circles it. `radius` is the
             * [min, max] distance each squid keeps (random per squid, so the
             * ring has some depth); `direction` 1 = clockwise on screen, -1 = not.
             */
            orbit: { radius: [8, 14], direction: 1 },
            // Fallback cone, used when there's no model or it fails to load.
            color: "#DC105F",
            radius: 1,
            height: 5,
            segments: 16,
        },
        /**
         * Spawn area (x and z ranges). The old code meant [-17, 17] × [-38, -30]
         * but called randFloatSpread(-17, 17), which takes one argument (the
         * spread), so squids really spawned here. Kept.
         */
        spawn: { x: [-8.5, 8.5], z: [-19, 19] },
        /**
         * How squids react to the submarine's food (systems/FoodDropper.js;
         * the drop interval is a World option). Each squid goes for the
         * nearest pellet within `attractRadius` (world units, xz), `speedBoost`
         * times faster, and eats it within `eatRadius`. `null` ignores food.
         */
        food: { attractRadius: 70, speedBoost: 2.5, eatRadius: 2.5 },
        /**
         * The ecosystem (systems/EcosystemDriver.js) or null. When set, the sim
         * steers the squids (avatar plankton, plants, star dust, the sub's
         * pellets) instead of the orbit + `food` rules above:
         * `{ seed, rules, plants, predators, nest, pellets }`, where plants and
         * predators are `{ fx, z }` (`fx` = fraction of the view's half width,
         * so they fit phones) and `rules` overrides ECOSYSTEM_CONFIG.
         */
        ecosystem: null,
        /** Past this scroll position (px) the school scatters; above it, it regroups. */
        scatterScrollY: 500,
        camera: { height: 120, scrollFactor: 0.03 },
    };

    /** @param {import('../World.js').World} world */
    constructor(world) {
        this.world = world;
        this.config = this.constructor.config;
        this.root = new Group();
        this.root.name = `level:${this.constructor.id}`;
        this.entityManager = new YUKA.EntityManager();
        this.vehicles = [];
        this.disposables = [];
        this.path = null;
        /** Tentacle uniforms (squidSwim.js), or null for cones / rigid models. */
        this.swim = null;
        /** @type {EcosystemDriver | null} */
        this.ecosystem = null;
    }

    async load() {
        const { pathColor, squids, spawn } = this.config;

        this.currentWaypointsSource = this.waypointsFor(this.world.viewport.width);
        this.path = new PathCreator(pathColor, this.currentWaypointsSource);
        this.root.add(this.path.lines);
        this.disposables.push(this.path);

        const { geometry, material } = await this.squidAsset();

        for (let i = 0; i < squids.count; i++) {
            const vehicle = createSquid(geometry, material, {
                maxSpeed: squids.maxSpeed,
                orbitRadius: MathUtils.randFloat(squids.orbit.radius[0], squids.orbit.radius[1]),
                orbitDirection: squids.orbit.direction,
                swim: this.swim,
                phase: 2 * Math.PI * Math.random(),
            });
            vehicle.position.set(
                MathUtils.randFloat(spawn.x[0], spawn.x[1]),
                0,
                MathUtils.randFloat(spawn.z[0], spawn.z[1])
            );
            vehicle.rotation.fromEuler(0, 2 * Math.PI * Math.random(), 0);
            this.entityManager.add(vehicle);
            this.vehicles.push(vehicle);
            this.root.add(vehicle._renderComponent);
        }

        this.world.submarine?.setWaypoints(this.path.waypoints);
        this.world.scene.add(this.root);

        if (this.config.ecosystem) {
            this.ecosystem = new EcosystemDriver(this, this.config.ecosystem);
            this.disposables.push(this.ecosystem);
        }
    }

    /** The running simulation (null without `config.ecosystem`). */
    get eco() {
        return this.ecosystem?.eco ?? null;
    }

    /**
     * Geometry + material shared by every squid of this level (and registered
     * in `disposables`). The model if it loads, otherwise a cone.
     */
    async squidAsset() {
        const { squids } = this.config;
        if (squids.model?.url) {
            try {
                const model = await loadSquidModel(squids.model.url, { ...squids.model, load: this.world.loadModel });
                const { tentacles, length } = squids.model;
                if (tentacles) {
                    const amplitude = tentacles.amplitude * length;
                    const trail = tentacles.trail * length;
                    this.swim = addSwimToMaterial(model.material, { amplitude, trail });
                    // The shader moves vertices past the rest shape; keep them out of frustum culling's way.
                    model.geometry.boundingSphere.radius += amplitude + trail;
                }
                this.disposables.push(
                    model.geometry,
                    model.material,
                    ...model.textures.map((texture) => ({ dispose: () => disposeTexture(texture) }))
                );
                return model;
            } catch (error) {
                console.warn("[3d] squid model not loaded, using cones:", error);
            }
        }

        const geometry = new ConeGeometry(squids.radius, squids.height, squids.segments, squids.segments);
        geometry.rotateX(Math.PI * 0.5);
        const material = new MeshStandardMaterial({ color: squids.color });
        this.disposables.push(geometry, material);
        return { geometry, material };
    }

    waypointsFor(width) {
        const { waypoints, narrowWaypoints, narrowMaxWidth } = this.config;
        return narrowWaypoints && width <= narrowMaxWidth ? narrowWaypoints : waypoints;
    }

    /** Where the school gathers: the comb jelly when the level shows it, else the raw pointer. */
    get focus() {
        if (this.config.avatar !== false && this.world.avatar) return this.world.avatar.position;
        return this.world.pointer?.target ?? null;
    }

    tick(delta) {
        if (this.ecosystem) {
            this.ecosystem.tick(delta);
            this.updateSwim(delta);
            return;
        }
        this.feed(this.world.food);
        const focus = this.focus;
        if (focus) {
            for (const vehicle of this.vehicles) vehicle.stateController.aim(focus, delta);
        }
        this.entityManager.update(delta);
        this.updateSwim(delta);
    }

    /** Tentacles: advance the shader clock and ease each squid's swim toward its speed. */
    updateSwim(delta) {
        if (!this.swim) return;

        this.swim.uTime.value += delta;
        // Ease each squid's swim (0..1) toward its speed, so the tentacles
        // don't snap when steering changes. ~0.3 s to settle.
        const ease = 1 - Math.exp(-delta * 4);
        for (const vehicle of this.vehicles) {
            const target = Math.min(vehicle.getSpeed() / vehicle.maxSpeed, 1);
            vehicle.swim += (target - vehicle.swim) * ease;
        }

        // Night: bioluminescence, each squid pulsing on its own beat (Daylight.glow is 0 by day).
        if (this.config.dayNight !== false) {
            const glow = this.world.daylight?.glow ?? 0;
            const time = this.swim.uTime.value;
            this.vehicles.forEach((vehicle, i) => {
                vehicle.glow = glow * (0.65 + 0.35 * Math.sin(time * 1.3 + i * 2.1));
            });
        }
    }

    /**
     * Point every squid at its nearest pellet (or back to its state when none
     * is in reach), and let the ones that got there eat.
     * @param {import('../systems/FoodDropper.js').FoodDropper | null | undefined} food
     */
    feed(food) {
        const rules = this.config.food;
        const pellets = rules && food ? food.available : [];
        const reach = (rules?.attractRadius ?? 0) ** 2;
        const bite = (rules?.eatRadius ?? 0) ** 2;
        const options = { speedBoost: rules?.speedBoost ?? 1 };

        for (const vehicle of this.vehicles) {
            let nearest = null;
            let best = reach;
            for (const pellet of pellets) {
                const dx = pellet.position.x - vehicle.position.x;
                const dz = pellet.position.z - vehicle.position.z;
                const d = dx * dx + dz * dz;
                if (d <= best) {
                    nearest = pellet;
                    best = d;
                }
            }
            if (nearest && best <= bite) {
                food.eat(nearest);
                pellets.splice(pellets.indexOf(nearest), 1);
                nearest = null; // the others retarget; this one goes back to swimming
            }
            vehicle.stateController.setFood(nearest?.position ?? null, options);
        }
    }

    /**
     * Put the camera for this scroll position. World calls it on load and on
     * every scroll, after setting it `camera.height` above the origin looking
     * down. Override for another view (a game with a tilted camera).
     * @param {import('three').PerspectiveCamera} camera
     */
    placeCamera(camera, scrollY) {
        camera.position.z = scrollY * this.config.camera.scrollFactor;
    }

    onScroll(scrollY) {
        if (this.ecosystem) return; // the sim decides
        const state = scrollY > this.config.scatterScrollY ? "wander" : "orbit";
        for (const vehicle of this.vehicles) {
            vehicle.stateController.setState(state);
        }
    }

    onResize(width) {
        this.ecosystem?.layout();
        const next = this.waypointsFor(width);
        if (next === this.currentWaypointsSource) return;
        this.currentWaypointsSource = next;
        this.path.setWaypoints(next);
        this.world.submarine?.setWaypoints(this.path.waypoints);
    }

    dispose() {
        this.root.removeFromParent();
        for (const item of this.disposables) item.dispose();
        this.disposables = [];
        this.entityManager.clear();
        this.vehicles = [];
        this.swim = null;
        this.ecosystem = null;
        this.root.clear();
    }
}

export { Level };
