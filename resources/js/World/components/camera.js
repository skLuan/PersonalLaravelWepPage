import { PerspectiveCamera } from "three";

function createCamera() {
    return new PerspectiveCamera(
        40, // fov
        1, // aspect (set by the Resizer)
        0.1, // near
        1000 // far
    );
}

export { createCamera };
