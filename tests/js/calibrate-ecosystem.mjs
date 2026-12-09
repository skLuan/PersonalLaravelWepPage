// Headless calibration table for the ecosystem rules (docs/ecosystem.md).
//   npm run calibrate                 # 20 simulated minutes per scenario, seed 1
//   npm run calibrate -- 2400 7       # seconds, seed
// Change numbers in resources/js/World/ecosystem/Ecosystem.js (ECOSYSTEM_CONFIG)
// and compare the tables. Targets (2026-12-08, first guess):
// - avatar near, 5 squids: nobody dies, with or without plants;
// - 10 squids or predators: some losses, not a wipe;
// - a visitor scrolling fast up and down the page loses squids now and then.
import { runHeadless } from '../../resources/js/World/ecosystem/headless.js';

const [seconds = 1200, seed = 1] = process.argv.slice(2).map(Number);

const twoPlants = (eco) => {
    eco.addSource({ kind: 'plant', x: 20, z: -10 });
    eco.addSource({ kind: 'plant', x: -18, z: 12 });
};
const withPredators = (eco) => {
    twoPlants(eco);
    eco.addSource({ kind: 'predator', x: 30, z: 20 });
    eco.addSource({ kind: 'predator', x: -28, z: -22 });
};
// A long page: a plant and a predator every 60 units down (z grows with scroll).
const page = (eco) => {
    for (let z = -30; z <= 330; z += 60) {
        const side = (z / 60) % 2 ? 1 : -1;
        eco.addSource({ kind: 'plant', x: 25 * side, z });
        eco.addSource({ kind: 'predator', x: -35 * side, z: z + 30 });
    }
};

const scenarios = {
    'avatar only': {},
    'two plants': { setup: twoPlants },
    '+ predators': { setup: withPredators },
    'reading (slow scroll)': { setup: page, avatarAt: (t) => ({ x: 10 * Math.sin(t / 7), z: 150 - 150 * Math.cos(t / 90) }) },
    'fast scroll': { setup: page, avatarAt: (t) => ({ x: 0, z: 150 - 150 * Math.cos(t / 30) }) },
};
const populations = { '5 squids': {}, '10 squids': { population: { start: 10, maxAlive: 10 } } };

const rows = [];
for (const [population, config] of Object.entries(populations)) {
    for (const [scenario, options] of Object.entries(scenarios)) {
        const { stats, events } = runHeadless({ seed, seconds, config, sampleEvery: seconds, ...options });
        rows.push({
            population,
            scenario,
            alive: stats.alive,
            generation: stats.generation,
            starved: stats.deaths.starved,
            caught: stats.deaths.caught,
            lost: events.lost ?? 0,
            'avg hunger': Math.round(stats.hunger * 100) / 100,
        });
    }
}
console.log(`${seconds} s simulated, seed ${seed}`);
console.table(rows);
