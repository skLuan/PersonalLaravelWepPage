import { Clock } from "three";

/**
 * Render loop. Every object in `updatables` gets tick(delta) once per frame.
 */
class Loop {
    /**
     * @param {number} [options.maxDelta] seconds; caps the step after a stall
     *   (tab switch, debugger) so agents don't jump across the scene.
     */
    constructor(camera, scene, renderer, { maxDelta = 0.1 } = {}) {
        this.camera = camera;
        this.scene = scene;
        this.renderer = renderer;
        this.updatables = [];
        this.maxDelta = maxDelta;
        this.running = false;
        this.clock = new Clock(false);
    }

    start() {
        if (this.running) return;
        this.running = true;
        this.clock.start();
        this.renderer.setAnimationLoop(() => {
            this.tick();
            this.render();
        });
    }

    stop() {
        if (!this.running) return;
        this.running = false;
        this.renderer.setAnimationLoop(null);
        this.clock.stop();
    }

    tick(delta = Math.min(this.clock.getDelta(), this.maxDelta)) {
        for (const object of this.updatables) {
            object.tick(delta);
        }
    }

    render() {
        this.renderer.render(this.scene, this.camera);
    }
}

export { Loop };
