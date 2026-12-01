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
 * @returns {YUKA.Vehicle & { stateController: VehicleStateController }}
 */
function createSquid(geometry, material, { maxSpeed = 5 } = {}) {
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
    vehicle.stateController = new VehicleStateController(vehicle);

    return vehicle;
}

export { createSquid };
