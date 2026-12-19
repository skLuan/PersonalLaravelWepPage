import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    CHANGE_EVENT,
    FOSA_KEY,
    VISIT_GAP_MS,
    createProgress,
    daysAway,
    maxSquids,
    sanitize,
} from '../../../resources/js/fosa/progress.js';
import { initReadingTracker, readingSeconds } from '../../../resources/js/fosa/reading.js';
import { fakeStorage } from './support.js';

const DAY = 24 * 60 * 60 * 1000;

describe('La Fosa progress (localStorage)', () => {
    let clock;
    let storage;
    const make = (options = {}) => createProgress({ storage, events: document, now: () => clock, ...options });

    beforeEach(() => {
        clock = Date.UTC(2026, 11, 19, 12);
        storage = fakeStorage();
        delete globalThis.__fosaMemory;
    });

    it('starts blank: generation 1, nothing read, a school of 5 that can grow to 10', () => {
        const progress = make();
        expect(progress.known).toBe(false);
        const { state } = progress;
        expect(state).toMatchObject({ v: 1, generation: 1, read: [], projects: [], points: 0, school: null });
        expect(maxSquids(state)).toBe(5);
        expect(storage.map.size).toBe(0); // reading writes nothing
    });

    it('counts a post once per translation group, and one more squid per post up to 10', () => {
        const progress = make();
        expect(progress.markRead('group-a')).toBe(true);
        expect(progress.markRead('group-a')).toBe(false); // the translation counts once
        expect(maxSquids(progress.state)).toBe(6);
        for (let i = 0; i < 12; i++) progress.markRead(`g${i}`);
        expect(progress.state.read).toHaveLength(13);
        expect(maxSquids(progress.state)).toBe(10);
        expect(JSON.parse(storage.map.get(FOSA_KEY)).read).toContain('group-a');
    });

    it('tells every listener on the page after a change', () => {
        const progress = make();
        const seen = [];
        const controller = new AbortController();
        progress.onChange((state) => seen.push(state.generation), { signal: controller.signal });
        progress.setGeneration(3);
        progress.setGeneration(3); // no change, no event
        expect(seen).toEqual([3]);
        controller.abort();
        progress.setGeneration(4);
        expect(seen).toEqual([3]);
    });

    it('a second instance (the 3D bundle) reads what the first one wrote', () => {
        const a = make();
        const b = make();
        a.markRead('x');
        a.setSchool(7);
        expect(b.state.read).toEqual(['x']);
        expect(b.state.school).toBe(7);
    });

    it('measures absence: a new visit after 30 minutes away', () => {
        const progress = make();
        expect(progress.visit()).toMatchObject({ newVisit: true, first: true, away: 0 });
        clock += 10 * 60 * 1000;
        expect(progress.visit()).toMatchObject({ newVisit: false, first: false });
        expect(progress.state.visits).toBe(1);

        clock += 4 * DAY;
        const visit = progress.visit();
        expect(visit.newVisit).toBe(true);
        expect(progress.state.visits).toBe(2);
        expect(daysAway(progress.state)).toBe(4);

        // Later pages of the same visit keep that absence (same predators on every page).
        clock += VISIT_GAP_MS / 2;
        progress.visit();
        expect(daysAway(progress.state)).toBe(4);
    });

    it('repairs whatever is stored instead of trusting it', () => {
        storage.setItem(FOSA_KEY, '{not json');
        expect(make().state.generation).toBe(1);

        storage.setItem(
            FOSA_KEY,
            JSON.stringify({ v: 1, generation: -3, school: 99, points: 'many', read: ['a', 'a', 7, '', null, 'b'], visits: 0, sound: 'yes' })
        );
        const state = make().state;
        expect(state.sound).toBe(false); // only a real `true` turns the sound on
        expect(state.generation).toBe(1);
        expect(state.school).toBe(10);
        expect(state.points).toBe(0);
        expect(state.read).toEqual(['a', 'b']);
        expect(state.visits).toBe(1);

        expect(sanitize({ v: 99, generation: 5 }).generation).toBe(1); // unknown version: start over
        expect(Object.isFrozen(state)).toBe(true);
    });

    it('starts over on reset', () => {
        const progress = make();
        progress.visit();
        progress.markRead('a');
        progress.setGeneration(4);
        const events = vi.fn();
        document.addEventListener(CHANGE_EVENT, events, { once: true });
        progress.reset();
        expect(storage.map.has(FOSA_KEY)).toBe(false);
        expect(progress.known).toBe(false);
        expect(progress.state).toMatchObject({ generation: 1, read: [] });
        expect(events).toHaveBeenCalledTimes(1);
    });

    it('keeps working in memory when storage is blocked', () => {
        storage = fakeStorage({ blocked: true });
        const progress = make();
        expect(() => progress.visit()).not.toThrow();
        expect(progress.markRead('a')).toBe(true);
        expect(progress.state.read).toEqual(['a']);
        expect(make().state.read).toEqual(['a']); // shared by every instance on the page
        progress.reset();
        expect(progress.state.read).toEqual([]);
    });
});

describe('Reading tracker (E9)', () => {
    let now;
    let progress;
    let originalIO;

    const article = ({ group = 'grp-1', words = 900 } = {}) => {
        document.body.innerHTML = `
            <article data-fosa-post="${group}" data-words="${words}">
                <div class="skl-prose">…</div>
                <div data-fosa-end></div>
                <p data-fosa-read-note data-text="Counted: room for :max squids." hidden></p>
            </article>`;
    };

    /** A controllable IntersectionObserver: `ioTrigger(true)` = the end is on screen. */
    let observers;
    const ioTrigger = (isIntersecting) => observers.forEach((cb) => cb([{ isIntersecting }]));

    beforeEach(() => {
        vi.useFakeTimers();
        now = 0;
        progress = createProgress({ storage: fakeStorage(), events: document, now: () => 1_000_000 });
        observers = [];
        originalIO = window.IntersectionObserver;
        window.IntersectionObserver = class {
            constructor(cb) {
                this.cb = cb;
                observers.push(cb);
            }
            observe() {}
            disconnect() {
                observers = observers.filter((cb) => cb !== this.cb);
            }
        };
    });
    afterEach(() => {
        vi.useRealTimers();
        window.IntersectionObserver = originalIO;
        document.body.innerHTML = '';
    });

    const start = () => initReadingTracker({ progress, clock: () => now });
    const wait = (ms) => {
        now += ms;
        vi.advanceTimersByTime(ms);
    };

    it('needs words / 450 wpm, never less than the floor', () => {
        expect(readingSeconds(900)).toBe(120);
        expect(readingSeconds(10)).toBe(15);
        expect(readingSeconds(Number.NaN)).toBe(15);
    });

    it('does nothing on pages without a post', () => {
        document.body.innerHTML = '<main></main>';
        expect(start()).toBeNull();
    });

    it('counts the post when the end is reached after enough time', () => {
        article({ words: 900 }); // 120 s
        const tracker = start();
        ioTrigger(true);
        expect(tracker.endReached).toBe(true);
        wait(60_000);
        expect(tracker.counted).toBe(false);
        wait(61_000);
        expect(tracker.counted).toBe(true);
        expect(progress.state.read).toEqual(['grp-1']);
        const note = document.querySelector('[data-fosa-read-note]');
        expect(note.hidden).toBe(false);
        expect(note.textContent).toBe('Counted: room for 6 squids.');
    });

    it('also counts when the time was spent first and the end comes later', () => {
        article({ words: 450 }); // 60 s
        const tracker = start();
        wait(90_000);
        expect(tracker.counted).toBe(false); // never reached the end
        ioTrigger(true);
        expect(tracker.counted).toBe(true);
        wait(200);
        expect(document.querySelector('[data-fosa-read-note]').textContent).toBe('Counted: room for 6 squids.');
    });

    it('only counts time while the tab is visible', () => {
        article({ words: 450 }); // 60 s
        const tracker = start();
        ioTrigger(true);
        wait(30_000);
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        wait(600_000); // ten minutes in another tab
        expect(tracker.counted).toBe(false);
        Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        wait(29_000);
        expect(tracker.counted).toBe(false);
        wait(2_000);
        expect(tracker.counted).toBe(true);
        delete document.visibilityState;
    });

    it('a post already read (in either language) is not counted again', () => {
        progress.markRead('grp-1');
        article({ group: 'grp-1', words: 10 });
        const tracker = start();
        expect(tracker.counted).toBe(true);
        ioTrigger(true);
        wait(20_000);
        expect(progress.state.read).toEqual(['grp-1']);
        expect(document.querySelector('[data-fosa-read-note]').hidden).toBe(true);
    });
});
