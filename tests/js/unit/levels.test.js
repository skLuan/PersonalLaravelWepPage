import { describe, expect, it } from 'vitest';
import * as YUKA from 'yuka';
import { levelFor, levels } from '../../../resources/js/World/levels/index.js';
import { PortfolioLevel } from '../../../resources/js/World/levels/PortfolioLevel.js';
import { BlogLevel } from '../../../resources/js/World/levels/BlogLevel.js';
import { PathCreator } from '../../../resources/js/World/components/PathCreator.js';
import { VehicleStateController } from '../../../resources/js/World/systems/VehicleStateController.js';

describe('levelFor', () => {
    it('picks the level by URL path', () => {
        expect(levelFor({ pathname: '/es/blog/my-post' })).toBe(BlogLevel);
        expect(levelFor({ pathname: '/en/portfolio' })).toBe(PortfolioLevel);
        expect(levelFor({ pathname: '/' })).toBe(PortfolioLevel);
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
    it('never adds behaviors after construction', () => {
        const vehicle = new YUKA.Vehicle();
        const controller = new VehicleStateController(vehicle);
        const count = vehicle.steering.behaviors.length;

        for (let i = 0; i < 1000; i++) {
            controller.setState(i % 2 ? 'follow' : 'wander');
            controller.setWaypoints([{ x: i, y: 0, z: 0 }, { x: 0, y: 0, z: i }]);
        }

        expect(vehicle.steering.behaviors).toHaveLength(count);
    });

    it('switches behaviors on and off by state', () => {
        const controller = new VehicleStateController(new YUKA.Vehicle());
        const { followPath, separation, cohesion, wander } = controller.behaviors;

        expect([followPath.active, separation.active, cohesion.active, wander.active]).toEqual([true, true, true, true]);
        controller.setState('wander');
        expect([followPath.active, separation.active, cohesion.active, wander.active]).toEqual([false, false, false, true]);
        expect(() => controller.setState('fly')).toThrow();
    });

    it('gives each vehicle its own path, so they keep separate progress', () => {
        const points = [{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }];
        const a = new VehicleStateController(new YUKA.Vehicle());
        const b = new VehicleStateController(new YUKA.Vehicle());
        a.setWaypoints(points);
        b.setWaypoints(points);

        a.path.advance();

        expect(a.path).not.toBe(b.path);
        expect(a.path._index).toBe(1);
        expect(b.path._index).toBe(0);
    });
});
