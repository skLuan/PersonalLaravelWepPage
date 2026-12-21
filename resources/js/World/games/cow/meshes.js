import {
    AdditiveBlending,
    BoxGeometry,
    CircleGeometry,
    Color,
    ConeGeometry,
    CylinderGeometry,
    DoubleSide,
    Float32BufferAttribute,
    Group,
    InstancedMesh,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    Object3D,
    PlaneGeometry,
    RingGeometry,
    SphereGeometry,
    TorusGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Project Cow's meshes, all procedural (no files to load). Each kind of
 * thing is one InstancedMesh with a fixed number of slots, so the game never
 * creates GPU objects after loading: hidden slots are scaled to 0.
 */

const COLORS = {
    grass: "#4f7f30",
    patch: "#3f6c25",
    lush: "#2f7d1f",
    dry: "#c2b453",
    white: "#f4f1ea",
    black: "#1d1a19",
    pink: "#e89aa6",
    horn: "#e6dcc0",
    poop: "#5b3a1f",
    hull: "#b8c2cc",
    rim: "#6c7884",
    dome: "#7fe7ff",
    beam: "#b6ffd8",
    lightA: "#FFC030", // skl-yellow
    lightB: "#DC105F", // skl-pink
};

const dummy = new Object3D();
/** Energy bulb colours (shared, never changed). */
const LIGHT = { lit: new Color(COLORS.lightA), low: new Color(COLORS.lightB), off: new Color("#2a2730") };

/** A box (or any geometry) moved into place and painted one colour (vertex colours). */
function part(geometry, color, [x, y, z], rotation = null) {
    if (rotation) geometry.rotateY(rotation);
    geometry.translate(x, y, z);
    const c = new Color(color);
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    return geometry;
}

function box(w, h, d, color, at) {
    return part(new BoxGeometry(w, h, d), color, at);
}

/** One low-poly Holstein, nose along +z, feet at y = 0, about 5.6 long. */
function cowGeometry() {
    const { white, black, pink, horn } = COLORS;
    const parts = [
        box(2.2, 1.7, 3.6, white, [0, 1.95, 0]), // body
        box(1.3, 1.2, 1.4, white, [0, 2.45, 2.3]), // head
        box(1.05, 0.65, 0.45, pink, [0, 2.15, 3.15]), // snout
        box(0.55, 0.18, 0.35, black, [0.88, 2.85, 2.2]), // ears
        box(0.55, 0.18, 0.35, black, [-0.88, 2.85, 2.2]),
        box(0.18, 0.4, 0.18, horn, [0.42, 3.2, 2.15]), // horns
        box(0.18, 0.4, 0.18, horn, [-0.42, 3.2, 2.15]),
        box(1.15, 0.1, 1.25, black, [0.35, 2.82, 0.55]), // spots on the back
        box(0.95, 0.1, 0.9, black, [-0.45, 2.82, -0.95]),
        box(0.6, 0.1, 0.6, black, [0.45, 2.82, -1.35]),
        box(0.1, 0.85, 1.1, black, [1.11, 2.0, -0.1]), // spots on the sides
        box(0.1, 0.75, 0.9, black, [-1.11, 2.05, 0.9]),
        box(0.75, 0.4, 0.7, pink, [0, 0.95, -0.85]), // udder
        box(0.16, 1.1, 0.16, black, [0, 1.75, -1.86]), // tail
    ];
    for (const x of [-0.7, 0.7]) {
        for (const z of [-1.25, 1.25]) {
            parts.push(box(0.45, 1.1, 0.45, white, [x, 0.55, z]), box(0.47, 0.22, 0.47, black, [x, 0.11, z]));
        }
    }
    const geometry = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    geometry.computeBoundingSphere();
    return geometry;
}

/**
 * The herd: one InstancedMesh, `count` slots.
 * @param {number} count
 * @param {number} length nose to tail in world units
 */
function createHerd(count, length) {
    const geometry = cowGeometry();
    const scale = length / 5.6;
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.name = "cows";
    mesh.frustumCulled = false; // instances move all over the field
    const brown = new Color("#b98a66");
    const plain = new Color("#ffffff");
    const tint = new Color();

    // "!" over scared cows: a bar and a dot, scaled to 0 when calm.
    const markGeometry = mergeGeometries([
        part(new BoxGeometry(0.4, 1.4, 0.4), COLORS.lightA, [0, 1.1, 0]),
        part(new BoxGeometry(0.4, 0.4, 0.4), COLORS.lightA, [0, 0, 0]),
    ]);
    const markMaterial = new MeshBasicMaterial({ vertexColors: true });
    const marks = new InstancedMesh(markGeometry, markMaterial, count);
    marks.name = "cow-marks";
    marks.frustumCulled = false;

    for (let i = 0; i < count; i++) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        marks.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, plain);
    }

    const group = new Group();
    group.add(mesh, marks);

    return {
        group,
        /**
         * @param {number} i
         * @param {{ x: number, y: number, z: number, heading: number, roll?: number, pitch?: number, visible: boolean, tint: number, mark: number }} cow
         *   mark: 0 hidden … 1 full size
         */
        set(i, { x, y, z, heading, roll = 0, pitch = 0, visible, tint: t, mark }) {
            dummy.position.set(x, y, z);
            dummy.rotation.set(pitch, heading, roll, "YXZ");
            dummy.scale.setScalar(visible ? scale : 0);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            // About a quarter of the herd is brown and white.
            mesh.setColorAt(i, t > 0.75 ? brown : tint.copy(plain).lerp(brown, t * 0.15));

            dummy.position.set(x, y + 4.4 * scale, z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(visible ? mark : 0);
            dummy.updateMatrix();
            marks.setMatrixAt(i, dummy.matrix);
        },
        update() {
            mesh.instanceMatrix.needsUpdate = true;
            mesh.instanceColor.needsUpdate = true;
            marks.instanceMatrix.needsUpdate = true;
        },
        dispose() {
            geometry.dispose();
            material.dispose();
            markGeometry.dispose();
            markMaterial.dispose();
            mesh.dispose();
            marks.dispose();
        },
    };
}

/** Grass blades per patch. */
const TUFTS = 18;

/**
 * The field: a wide ground plane, a darker disc per patch and tufts of grass
 * whose height and colour follow how much grass the patch has left.
 * @param {{ radius: number }[]} patches
 */
function createPasture(patches) {
    const group = new Group();
    group.name = "pasture";

    const groundGeometry = new PlaneGeometry(1400, 1400);
    groundGeometry.rotateX(-Math.PI / 2);
    const groundMaterial = new MeshStandardMaterial({ color: COLORS.grass, roughness: 1 });
    const ground = new Mesh(groundGeometry, groundMaterial);
    ground.name = "ground";
    ground.position.y = -0.05;

    const discGeometry = new CircleGeometry(1, 24);
    discGeometry.rotateX(-Math.PI / 2);
    const discMaterial = new MeshStandardMaterial({ color: COLORS.patch, roughness: 1 });
    const discs = new InstancedMesh(discGeometry, discMaterial, patches.length);
    discs.name = "patches";
    discs.frustumCulled = false;

    const blades = [-0.5, 0, 0.5].map((tilt, i) => {
        const blade = new ConeGeometry(0.22, 1.4, 4);
        blade.translate(0, 0.7, 0);
        blade.rotateZ(tilt * 0.6);
        blade.rotateY(i * 2.1);
        return blade;
    });
    const tuftGeometry = mergeGeometries(blades);
    blades.forEach((b) => b.dispose());
    const tuftMaterial = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 });
    const tufts = new InstancedMesh(tuftGeometry, tuftMaterial, patches.length * TUFTS);
    tufts.name = "grass";
    tufts.frustumCulled = false;

    // Fixed spots inside each patch (golden-angle spiral), so tufts never jump.
    const spots = Array.from({ length: TUFTS }, (_, i) => {
        const r = Math.sqrt((i + 0.5) / TUFTS);
        const angle = i * 2.39996;
        return { x: Math.sin(angle) * r, z: Math.cos(angle) * r, spin: i * 1.3 };
    });

    group.add(ground, discs, tufts);
    const dry = new Color(COLORS.dry);
    const lush = new Color(COLORS.lush);
    const color = new Color();

    return {
        group,
        /** @param {{ x: number, z: number, radius: number, amount: number }[]} list */
        update(list) {
            list.forEach((patch, p) => {
                dummy.position.set(patch.x, 0, patch.z);
                dummy.rotation.set(0, 0, 0);
                dummy.scale.set(patch.radius * 1.15, 1, patch.radius * 1.15);
                dummy.updateMatrix();
                discs.setMatrixAt(p, dummy.matrix);

                color.copy(dry).lerp(lush, patch.amount);
                spots.forEach((spot, s) => {
                    const i = p * TUFTS + s;
                    dummy.position.set(patch.x + spot.x * patch.radius, 0, patch.z + spot.z * patch.radius);
                    dummy.rotation.set(0, spot.spin, 0);
                    // Outer tufts are eaten first.
                    const left = Math.min(1, Math.max(0, patch.amount * 1.3 - (s / TUFTS) * 0.3));
                    dummy.scale.set(1, 0.2 + 1.1 * left, 1);
                    dummy.updateMatrix();
                    tufts.setMatrixAt(i, dummy.matrix);
                    tufts.setColorAt(i, color);
                });
            });
            discs.instanceMatrix.needsUpdate = true;
            tufts.instanceMatrix.needsUpdate = true;
            tufts.instanceColor.needsUpdate = true;
        },
        dispose() {
            for (const object of [groundGeometry, groundMaterial, discGeometry, discMaterial, tuftGeometry, tuftMaterial]) {
                object.dispose();
            }
            discs.dispose();
            tufts.dispose();
        },
    };
}

/** Poop piles: one InstancedMesh, a slot per pile in the game's pool. */
function createPoopPiles(count) {
    const layers = [
        [0.9, 0.35],
        [0.65, 0.75],
        [0.38, 1.1],
    ].map(([r, y]) => {
        const sphere = new SphereGeometry(r * 1.6, 10, 6);
        sphere.scale(1, 0.55, 1);
        sphere.translate(0, y * 1.3, 0);
        return sphere;
    });
    const geometry = mergeGeometries(layers);
    layers.forEach((l) => l.dispose());
    const material = new MeshStandardMaterial({ color: COLORS.poop, roughness: 0.55 });
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.name = "poop";
    mesh.frustumCulled = false;

    return {
        mesh,
        /** @param {{ active: boolean, x: number, z: number, age: number, suck: number }[]} poops */
        update(poops, { ufoY, lifetime }) {
            poops.forEach((poop, i) => {
                if (!poop.active) {
                    dummy.scale.setScalar(0);
                } else {
                    // Pops in, shrinks as it dries, rises and shrinks while sucked up.
                    const born = Math.min(1, poop.age * 4);
                    const drying = 1 - 0.35 * (poop.age / lifetime);
                    dummy.position.set(poop.x, poop.suck * (ufoY - 2), poop.z);
                    dummy.rotation.set(0, poop.suck * 8, 0);
                    dummy.scale.setScalar(born * drying * (1 - 0.7 * poop.suck));
                }
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
            });
            mesh.instanceMatrix.needsUpdate = true;
        },
        dispose() {
            geometry.dispose();
            material.dispose();
            mesh.dispose();
        },
    };
}

/**
 * The visitor's flying saucer, its tractor beam (a cone down to the grass),
 * its shadow and the noise ring on the ground. The beam and the ring are
 * always drawn (opacity 0 when off), so turning them on creates nothing.
 * @param {{ y: number, beamRadius: number }} options
 */
function createUfo({ y, beamRadius, bulbs = 10, lowEnergy = 0.2 }) {
    const group = new Group();
    group.name = "ufo";
    const disposables = [];
    const keep = (...items) => {
        disposables.push(...items);
        return items[0];
    };

    const ship = new Group();
    ship.position.y = y;
    const hullMaterial = keep(new MeshStandardMaterial({ color: COLORS.hull, metalness: 0.55, roughness: 0.3 }));
    const hullGeometry = keep(new SphereGeometry(3.6, 28, 12));
    hullGeometry.scale(1, 0.28, 1);
    const hull = new Mesh(hullGeometry, hullMaterial);

    const rimGeometry = keep(new TorusGeometry(3.45, 0.28, 8, 40));
    rimGeometry.rotateX(Math.PI / 2);
    const rim = new Mesh(rimGeometry, keep(new MeshStandardMaterial({ color: COLORS.rim, metalness: 0.6, roughness: 0.35 })));

    const domeGeometry = keep(new SphereGeometry(1.7, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2));
    domeGeometry.translate(0, 0.55, 0);
    const domeMaterial = keep(
        new MeshStandardMaterial({
            color: COLORS.dome,
            emissive: COLORS.dome,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.75,
            roughness: 0.1,
        })
    );
    const dome = new Mesh(domeGeometry, domeMaterial);

    // Energy gauge (in-game UI, ADR 0003): bulbs on top of the hull round the dome (seen from the camera), one per
    // 1/bulbs of energy. Lit = yellow, spent = dark; all lit ones blink pink
    // when energy is low. The ring of bulbs chases while the beam is on.
    const bulbGeometry = keep(new SphereGeometry(0.4, 10, 8));
    const lights = new InstancedMesh(bulbGeometry, keep(new MeshBasicMaterial()), bulbs);
    lights.name = "ufo-energy";
    for (let i = 0; i < bulbs; i++) {
        const angle = (i / bulbs) * Math.PI * 2;
        dummy.position.set(Math.sin(angle) * 2.55, 0.72, Math.cos(angle) * 2.55);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        lights.setMatrixAt(i, dummy.matrix);
        lights.setColorAt(i, LIGHT.lit);
    }
    lights.instanceMatrix.needsUpdate = true;
    let lightsKey = "";
    ship.add(hull, rim, dome, lights);

    // Beam: an open cone from the hull to the grass, scaled to the ship's height.
    const beamGeometry = keep(new CylinderGeometry(1.2, beamRadius, 1, 32, 1, true));
    beamGeometry.translate(0, 0.5, 0);
    const beamMaterial = keep(
        new MeshBasicMaterial({
            color: COLORS.beam,
            transparent: true,
            opacity: 0,
            blending: AdditiveBlending,
            depthWrite: false,
            side: DoubleSide,
        })
    );
    const beam = new Mesh(beamGeometry, beamMaterial);
    beam.scale.y = y - 0.5;
    beam.renderOrder = 2;

    const spotGeometry = keep(new CircleGeometry(beamRadius, 32));
    spotGeometry.rotateX(-Math.PI / 2);
    const spotMaterial = keep(beamMaterial.clone());
    const spot = new Mesh(spotGeometry, spotMaterial);
    spot.position.y = 0.06;

    const shadowGeometry = keep(new CircleGeometry(3.4, 32));
    shadowGeometry.rotateX(-Math.PI / 2);
    const shadow = new Mesh(
        shadowGeometry,
        keep(new MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.22, depthWrite: false }))
    );
    shadow.position.y = 0.04;

    // Noise: a thin ring on the grass as wide as the noise reaches.
    const ringGeometry = keep(new RingGeometry(0.96, 1, 64));
    ringGeometry.rotateX(-Math.PI / 2);
    const ringMaterial = keep(
        new MeshBasicMaterial({ color: COLORS.lightA, transparent: true, opacity: 0, depthWrite: false })
    );
    const ring = new Mesh(ringGeometry, ringMaterial);
    ring.position.y = 0.08;

    group.add(ship, beam, spot, shadow, ring);
    let beamLevel = 0;

    return {
        group,
        /**
         * @param {object} state
         * @param {number} state.x
         * @param {number} state.z
         * @param {number} state.vx
         * @param {number} state.vz
         * @param {boolean} state.beam
         * @param {boolean} state.lifting the beam holds a cow
         * @param {number} state.noiseRadius
         * @param {number} state.noise 0..1
         * @param {number} state.time seconds
         * @param {number} state.energy 0..1
         * @param {number} delta seconds
         */
        update({ x, z, vx, vz, beam: on, lifting, noiseRadius, noise, time, energy = 1 }, delta) {
            ship.position.x = x;
            ship.position.z = z;
            ship.position.y = y + Math.sin(time * 2) * 0.3;
            ship.rotation.y += delta * (0.6 + (on ? 2.5 : 0));
            // Lean into the flight.
            ship.rotation.x = Math.max(-0.35, Math.min(0.35, vz * 0.012));
            ship.rotation.z = Math.max(-0.35, Math.min(0.35, -vx * 0.012));

            beamLevel += ((on ? 1 : 0) - beamLevel) * (1 - Math.exp(-delta * 12));
            const flicker = lifting ? 0.85 + 0.15 * Math.sin(time * 30) : 1;
            beamMaterial.opacity = 0.32 * beamLevel * flicker;
            spotMaterial.opacity = 0.45 * beamLevel * flicker;
            beam.position.set(x, 0, z);
            spot.position.x = x;
            spot.position.z = z;
            shadow.position.x = x;
            shadow.position.z = z;

            ring.position.x = x;
            ring.position.z = z;
            ring.scale.setScalar(noiseRadius);
            ringMaterial.opacity = Math.min(0.6, noise * 0.9);

            // Lights: steady when idle, chasing round the rim while the beam is on.
            lights.rotation.y = on ? time * 6 : 0;
            const lit = Math.ceil(Math.max(0, Math.min(1, energy)) * bulbs - 1e-6);
            const low = energy <= lowEnergy;
            const blink = low && Math.sin(time * 9) > 0;
            const key = `${lit}${low ? (blink ? "b" : "l") : ""}`;
            if (key !== lightsKey) {
                lightsKey = key;
                for (let i = 0; i < bulbs; i++) {
                    lights.setColorAt(i, i >= lit ? LIGHT.off : low ? (blink ? LIGHT.low : LIGHT.off) : LIGHT.lit);
                }
                lights.instanceColor.needsUpdate = true;
            }
        },
        /** The bulb colours drawn now, for tests: lit count and low flag. */
        get gauge() {
            return lightsKey;
        },
        dispose() {
            lights.dispose();
            for (const item of disposables) item.dispose();
        },
    };
}

export { createHerd, createPasture, createPoopPiles, createUfo, COLORS };
