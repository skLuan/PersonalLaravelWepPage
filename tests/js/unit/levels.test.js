import { describe, expect, it } from 'vitest';
import * as YUKA from 'yuka';
import { levelFor, levels } from '../../../resources/js/World/levels/index.js';
import { PortfolioLevel } from '../../../resources/js/World/levels/PortfolioLevel.js';
import { BlogLevel } from '../../../resources/js/World/levels/BlogLevel.js';
import { HomeLevel } from '../../../resources/js/World/levels/HomeLevel.js';
import { Level } from '../../../resources/js/World/levels/Level.js';
import { PathCreator } from '../../../resources/js/World/components/PathCreator.js';
import { VehicleStateController } from '../../../resources/js/World/systems/VehicleStateController.js';

describe('levelFor', () => {
    it('picks the level by URL path', () => {
        expect(levelFor({ pathname: '/es/blog/my-post' })).toBe(BlogLevel);
        expect(levelFor({ pathname: '/en/portfolio' })).toBe(PortfolioLevel);
        expect(levelFor({ pathname: '/' })).toBe(HomeLevel);
        expect(levelFor({ pathname: '/es' })).toBe(HomeLevel);
        expect(levelFor({ pathname: '/en/' })).toBe(HomeLevel);
        expect(levelFor({ pathname: '/en/privacy-policy' })).toBe(PortfolioLevel);
    });

    it('home has the calmest school and its own path on phones', () => {
        const speeds = [PortfolioLevel, BlogLevel].map((L) => L.config.squids.maxSpeed);
        expect(Math.max(...speeds)).toBeLessThanOrEqual(Level.config.squids.maxSpeed);
        expect(HomeLevel.config.squids.maxSpeed).toBeLessThan(Math.min(...speeds));
        expect(HomeLevel.config.squids.model).toEqual(Level.config.squids.model);
        const level = new HomeLevel({ viewport: { width: 390, height: 844 } });
        expect(level.waypointsFor(390)).toBe(HomeLevel.config.narrowWaypoints);
        expect(level.waypointsFor(1366)).toBe(HomeLevel.config.waypoints);
    });

    it('lets data-level win over the path, and ignores unknown ids', () => {
        expect(levelFor({ id: 'blog', pathname: '/portfolio' })).toBe(BlogLevel);
        expect(levelFor({ id: 'nope', pathname: '/blog' })).toBe(BlogLevel);
    });

    it('registers every level under its id', () => {
        for (const [id, LevelClass] of Object.entries(levels)) {
            expect(LevelClass.id).toBe(id);
        }
    });
});

describe('PathCreator', () => {
    const square = [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
        { x: 1, y: 0, z: 1 },
        { x: 0, y: 0, z: 1 },
    ];

    it('rewrites the same buffer when the point count is unchanged', () => {
        const path = new PathCreator('#fff', square);
        const attribute = path.geometry.getAttribute('position');
        const version = attribute.version;
        let disposed = 0;
        path.geometry.addEventListener('dispose', () => disposed++);

        for (let i = 0; i < 100; i++) {
            path.setWaypoints(square.map((p) => ({ ...p, x: p.x + i })));
        }

        expect(path.geometry.getAttribute('position')).toBe(attribute);
        expect(attribute.version).toBe(version + 100); // needsUpdate each time
        expect(disposed).toBe(0);
        expect(attribute.array[0]).toBe(99);
    });

    it('frees the old buffer when the point count changes', () => {
        const path = new PathCreator('#fff', square);
        let disposed = 0;
        path.geometry.addEventListener('dispose', () => disposed++);

        path.setWaypoints(square.slice(0, 3));

        expect(disposed).toBe(1);
        expect(path.geometry.getAttribute('position').count).toBe(3);
    });

    it('copies waypoints, so callers can not mutate them later', () => {
        const points = square.map((p) => ({ ...p }));
        const path = new PathCreator('#fff', points);
        points[0].x = 42;
        expect(path.waypoints[0].x).toBe(0);
    });
});

describe('VehicleStateController', () => {
    const makeVehicle = (x = 0, z = 0) => {
        const vehicle = new YUKA.Vehicle();
        vehicle.maxSpeed = 3;
        vehicle.position.set(x, 0, z);
        return vehicle;
    };

    it('never adds behaviors after construction', () => {
        const vehicle = new YUKA.Vehicle();
        const controller = new VehicleStateController(vehicle);
        const count = vehicle.steering.behaviors.length;

        for (let i = 0; i < 1000; i++) {
            controller.setState(i % 2 ? 'orbit' : 'wander');
            controller.aim({ x: i, z: -i }, 1 / 60);
        }

        expect(vehicle.steering.behaviors).toHaveLength(count);
    });

    it('switches behaviors on and off by state', () => {
        const controller = new VehicleStateController(new YUKA.Vehicle());
        const { seek, separation, cohesion, wander } = controller.behaviors;

        expect([seek.active, separation.active, cohesion.active, wander.active]).toEqual([true, true, true, true]);
        controller.setState('wander');
        expect([seek.active, separation.active, cohesion.active, wander.active]).toEqual([false, false, false, true]);
        expect(() => controller.setState('fly')).toThrow();
    });

    it('aims at the circle around the pointer, ahead of the squid', () => {
        const controller = new VehicleStateController(makeVehicle(30, 0), { orbitRadius: 10, orbitDirection: 1 });
        controller.aim({ x: 0, z: 0 }, 0);
        const { x, z } = controller.seekTarget;
        expect(Math.hypot(x, z)).toBeCloseTo(10); // on the circle
        expect(z).toBeGreaterThan(0); // ahead in the orbit direction

        const reverse = new VehicleStateController(makeVehicle(30, 0), { orbitRadius: 10, orbitDirection: -1 });
        reverse.aim({ x: 0, z: 0 }, 0);
        expect(reverse.seekTarget.z).toBeLessThan(0);
    });

    it('swims faster while chasing and calms down once close', () => {
        const vehicle = makeVehicle(80, 0);
        const controller = new VehicleStateController(vehicle, { orbitRadius: 10 });
        for (let i = 0; i < 120; i++) controller.aim({ x: 0, z: 0 }, 1 / 60);
        expect(vehicle.maxSpeed).toBeGreaterThan(4);

        vehicle.position.set(10, 0, 0);
        for (let i = 0; i < 600; i++) controller.aim({ x: 0, z: 0 }, 1 / 60);
        expect(vehicle.maxSpeed).toBeCloseTo(3, 1);
    });

    it('chases the pointer, then circles it instead of crossing it', () => {
        const manager = new YUKA.EntityManager();
        const vehicle = makeVehicle(40, 0);
        const controller = new VehicleStateController(vehicle, { orbitRadius: 10 });
        // Only seek: wander/separation/cohesion add noise this test doesn't need.
        for (const name of ['wander', 'separation', 'cohesion']) controller.behaviors[name].active = false;
        manager.add(vehicle);

        const step = () => {
            controller.aim({ x: 0, z: 0 }, 1 / 60);
            manager.update(1 / 60);
        };
        for (let i = 0; i < 60 * 40; i++) step(); // 40 s: arrived

        let min = Infinity;
        let max = 0;
        let swept = 0;
        let last = Math.atan2(vehicle.position.z, vehicle.position.x);
        for (let i = 0; i < 60 * 30; i++) {
            step();
            const d = Math.hypot(vehicle.position.x, vehicle.position.z);
            min = Math.min(min, d);
            max = Math.max(max, d);
            const angle = Math.atan2(vehicle.position.z, vehicle.position.x);
            swept += Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
            last = angle;
        }
        expect(min).toBeGreaterThan(5);
        expect(max).toBeLessThan(16);
        expect(Math.abs(swept)).toBeGreaterThan(Math.PI * 2); // at least one full lap in 30 s
    });
});
