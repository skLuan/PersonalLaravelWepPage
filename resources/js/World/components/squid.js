import { Mesh } from "three";
import * as YUKA from "yuka";
import { VehicleStateController } from "../systems/VehicleStateController.js";

function syncMatrix(entity, renderComponent) {
    renderComponent.matrix.copy(entity.worldMatrix);
}

/**
 * One squid: a Yuka vehicle whose mesh follows it.
 * Geometry and material are shared by the whole school and owned by the level
 * (the .glb model from squidModel.js, or a cone if it didn't load).
 *
 * With `swim` (the uniforms from squidSwim.js) the tentacles move: just
 * before this mesh is drawn it writes its own phase and `vehicle.swim` (0..1,
 * eased toward its speed by the level) into the shared uniforms.
 *
 * @returns {YUKA.Vehicle & { stateController: VehicleStateController, swim: number }}
 */
function createSquid(geometry, material, { maxSpeed = 5, swim = null, phase = 0, orbitRadius, orbitDirection } = {}) {
    const mesh = new Mesh(geometry, material);
    mesh.name = "squid";
    // Yuka drives the transform: the mesh matrix is copied from the vehicle.
    mesh.matrixAutoUpdate = false;

    const vehicle = new YUKA.Vehicle();
    vehicle.setRenderComponent(mesh, syncMatrix);
    vehicle.maxSpeed = maxSpeed;
    // The old code set `maxAcceleration`, which Yuka doesn't have, so maxForce
    // stayed at Yuka's default (100). Left as is to keep the same motion.
    vehicle.updateNeighborhood = true;
    vehicle.neighborhoodRadius = 10;
    vehicle.stateController = new VehicleStateController(vehicle, { orbitRadius, orbitDirection });
    vehicle.swim = 0;
    /** Sonar contact glow, 0..1 (set by PortfolioLevel; 0 elsewhere). */
    vehicle.glow = 0;

    if (swim) {
        mesh.onBeforeRender = (_renderer, _scene, _camera, _geometry, drawnMaterial) => {
            swim.uPhase.value = phase;
            swim.uSwim.value = vehicle.swim;
            swim.uGlow.value = vehicle.glow;
            // The material is shared, so force the upload for this draw.
            drawnMaterial.uniformsNeedUpdate = true;
        };
    }

    return vehicle;
}

export { createSquid };
