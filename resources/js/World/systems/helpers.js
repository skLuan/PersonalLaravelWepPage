import { Group, AxesHelper, GridHelper } from "three";

// Grid + axes, shown only with ?debug3d
const helpers = () => {
    const helpers = new Group();
    helpers.name = "debug-helpers";
    const gridHelper = new GridHelper();
    const axesHelper = new AxesHelper(5);
    axesHelper.position.y += 1;
    helpers.add(gridHelper, axesHelper);
    return helpers;
};

export { helpers };
