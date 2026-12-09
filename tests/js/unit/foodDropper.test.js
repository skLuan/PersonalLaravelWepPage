import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import * as YUKA from 'yuka';
import { FoodDropper, FOOD_CONFIG } from '../../../resources/js/World/systems/FoodDropper.js';
import { VehicleStateController } from '../../../resources/js/World/systems/VehicleStateController.js';

function setup(config = {}) {
    const source = new Group();
    source.position.set(4, 8, -2);
    return { source, food: new FoodDropper({ source, config }) };
}

describe('FoodDropper', () => {
    it('drops on the first tick, then every 3 s by default, under the source', () => {
        expect(FOOD_CONFIG.interval).toBe(3);
        const { food } = setup();
        food.tick(0.01);
        expect(food.pellets).toHaveLength(1);
        food.tick(2.5);
        expect(food.pellets).toHaveLength(1);
        food.tick(0.5);
        expect(food.pellets).toHaveLength(2);
        const [pellet] = food.pellets;
        expect(pellet.position.x).toBe(4);
        expect(pellet.position.z).toBe(-2);
        expect(food.root.children).toContain(pellet.mesh);
    });

    it('uses the configured interval, and 0 turns dropping off', () => {
        const fast = setup({ interval: 1 }).food;
        fast.tick(0.5);
        fast.tick(0.5);
        fast.tick(1);
        expect(fast.pellets).toHaveLength(3); // first tick + 1 s + 2 s

        const off = setup({ interval: 0 }).food;
        off.tick(100);
        expect(off.pellets).toHaveLength(0);
    });

    it('sinks to the squids plane and stays there', () => {
        const { food } = setup({ interval: 0, sinkSpeed: 4, floorY: 0 });
        const pellet = food.drop();
        food.tick(1);
        expect(pellet.position.y).toBeLessThan(8 - 4 + 0.01);
        food.tick(10);
        expect(pellet.position.y).toBe(0);
    });

    it('eaten pellets shrink away and are no longer available', () => {
        const { food } = setup({ interval: 0, fade: 0.25 });
        const pellet = food.drop();
        food.eat(pellet);
        expect(food.available).toHaveLength(0);
        food.tick(0.1);
        expect(pellet.mesh.scale.x).toBeLessThan(1);
        food.tick(0.2);
        expect(food.pellets).toHaveLength(0);
        expect(pellet.mesh.parent).toBeNull();
    });

    it('dissolves old pellets: after their lifetime, and over the max', () => {
        const { food } = setup({ interval: 0, lifetime: 5, max: 2, fade: 0 });
        const first = food.drop();
        food.drop();
        food.drop(); // over the max: the oldest goes
        expect(food.available).toHaveLength(2);
        expect(food.available).not.toContain(first);
        food.tick(6);
        expect(food.pellets).toHaveLength(0);
    });

    it('clears and disposes everything', () => {
        const { food } = setup({ interval: 1 });
        const scene = new Group();
        scene.add(food.root);
        food.tick(3);
        let freed = 0;
        food.geometry.addEventListener('dispose', () => freed++);
        food.material.addEventListener('dispose', () => freed++);

        food.dispose();

        expect(food.pellets).toHaveLength(0);
        expect(food.root.parent).toBeNull();
        expect(freed).toBe(2);
    });
});

describe('VehicleStateController food', () => {
    it('seeks food faster, then goes back to its state', () => {
        const vehicle = new YUKA.Vehicle();
        vehicle.maxSpeed = 2;
        const controller = new VehicleStateController(vehicle);
        const { cohesion, separation, seek } = controller.behaviors;
        const count = vehicle.steering.behaviors.length;

        controller.setFood({ x: 5, z: 7 }, { speedBoost: 3 });
        expect([seek.active, cohesion.active, separation.active]).toEqual([true, false, true]);
        expect([seek.target.x, seek.target.z]).toEqual([5, 7]);
        expect(vehicle.maxSpeed).toBe(6);

        controller.aim({ x: 100, z: 100 }, 1); // the pointer doesn't steal the target while feeding
        expect([seek.target.x, seek.target.z]).toEqual([5, 7]);

        controller.setState('wander');
        expect(seek.active).toBe(true); // food wins over the state

        controller.setFood(null);
        expect([seek.active, separation.active]).toEqual([false, false]);
        controller.setState('orbit');
        expect([seek.active, cohesion.active]).toEqual([true, true]);
        for (let i = 0; i < 60; i++) controller.aim({ x: 0, z: 0 }, 0.1); // eases back to base speed
        expect(vehicle.maxSpeed).toBeCloseTo(2, 1);
        expect(vehicle.steering.behaviors).toHaveLength(count);
    });
});
