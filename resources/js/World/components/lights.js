import { DirectionalLight, HemisphereLight } from "three";

// Values reproduce what the old code actually rendered: it passed
// `color.getHex` (a function, ignored by three.js → white) and called
// HemisphereLight(color, 5), where 5 became the *ground colour* (0x000005)
// and the intensity stayed at 1.

function createDirectionalLight(intensity = 8, color = "white") {
    return new DirectionalLight(color, intensity);
}

function createHemisphereLight({ sky = "white", ground = 0x000005, intensity = 1 } = {}) {
    return new HemisphereLight(sky, ground, intensity);
}

export { createDirectionalLight, createHemisphereLight };
