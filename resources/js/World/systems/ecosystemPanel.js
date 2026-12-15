/**
 * The lab's calibration panel (a developer tool, English only): live stats,
 * one hunger bar per squid, sliders bound to the ecosystem config, time
 * scale, seed and restart. Built once; `update()` only rewrites text and bar
 * widths, and the level calls it a few times per second, not every frame.
 *
 * Bottom right, collapsible (collapsed on phones). Pointer and touch input
 * over it never reaches the comb jelly, and "hold jelly" freezes the jelly
 * on screen (the decoupler). The event log is its own overlay at the top
 * left. "debug off" hides everything but a small "lab" button to bring it back.
 */

/** Sliders: [label, config path, min, max, step, to slider, from slider]. */
const SLIDERS = [
    ["seconds full → empty", "hunger.drain", 20, 240, 5, (v) => Math.round(1 / v), (v) => 1 / v],
    ["eat rate /s", "hunger.eatRate", 0.02, 0.3, 0.01],
    ["forage alone below", "hunger.hungryAt", 0.05, 0.6, 0.05],
    ["avatar plankton /s", "sources.avatar.emit", 0, 0.6, 0.01],
    ["avatar fills to", "sources.avatar.fillsTo", 0.1, 1, 0.05],
    ["plant regrowth /s", "sources.plant.regen", 0, 0.3, 0.01],
    ["catch chance", "sources.predator.catchChance", 0, 1, 0.05],
    ["leash", "school.leash", 10, 80, 1],
    ["school eats below", "hunger.seekBelow", 0.2, 0.9, 0.05],
    ["plant food", "sources.plant.capacity", 1, 12, 0.5],
    ["lure pull ×", "forage.lureWeight", 0.5, 4, 0.1],
    ["predator food", "sources.predator.capacity", 0.1, 2, 0.1],
    ["breed after s", "population.breedAfter", 5, 120, 5],
    ["star dust every s", "sources.drift.spawnEvery", 1, 20, 1],
];

const get = (object, path) => path.split(".").reduce((o, key) => o[key], object);
function set(object, path, value) {
    const keys = path.split(".");
    const last = keys.pop();
    keys.reduce((o, key) => o[key], object)[last] = value;
}

const STATE_COLORS = { school: "#35e0c2", forage: "#ffc030", lost: "#a78bfa", dead: "#555" };

/**
 * @param {object} options
 * @param {() => import('../ecosystem/Ecosystem.js').Ecosystem} options.getEco
 * @param {AbortSignal} options.signal
 * @param {(scale: number) => void} options.onTimeScale
 * @param {(seed: number) => void} options.onRestart
 * @param {(count: number) => void} options.onMaxAlive
 * @param {(held: boolean) => void} [options.onHold]
 * @param {(on: boolean) => void} [options.onDebug]
 * @param {Document} [options.doc]
 */
function createEcosystemPanel({ getEco, signal, onTimeScale, onRestart, onMaxAlive, onHold = () => {}, onDebug = () => {}, doc = document }) {
    const root = doc.createElement("aside");
    root.className = "ecosystem-panel";
    root.setAttribute("aria-label", "Ecosystem lab");
    Object.assign(root.style, {
        position: "fixed",
        right: "12px",
        bottom: "12px",
        zIndex: "60",
        width: "min(300px, calc(100vw - 24px))",
        boxSizing: "border-box",
        maxHeight: "min(70dvh, calc(100dvh - 140px))",
        overflow: "auto",
        padding: "10px 12px",
        borderRadius: "8px",
        background: "rgba(6,10,19,0.86)",
        color: "#d9d9d9",
        font: "12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace",
        boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
    });

    const eco = getEco();
    root.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <strong style="color:#ffc030">Ecosystem lab</strong>
            <span data-scale>
                <button type="button" data-speed="0">❚❚</button>
                <button type="button" data-speed="1">1×</button>
                <button type="button" data-speed="4">4×</button>
                <button type="button" data-speed="16">16×</button>
            </span>
            <button type="button" data-collapse aria-expanded="true" title="collapse">–</button>
        </div>
        <div data-body>
        <div style="margin-top:6px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <button type="button" data-hold aria-pressed="false" title="Space; then W A S D move the jelly">hold jelly (space)</button>
            <button type="button" data-debug-off>debug off</button>
        </div>
        <div style="margin-top:6px;display:flex;gap:6px;align-items:center">
            seed <input data-seed type="number" value="${eco.seed}" style="width:70px;background:#111;color:inherit;border:1px solid #333;padding:1px 4px">
            <button type="button" data-restart>restart</button>
            max <input data-max type="number" min="1" max="${eco.config.population.slots}" value="${eco.config.population.maxAlive}" style="width:42px;background:#111;color:inherit;border:1px solid #333;padding:1px 4px">
        </div>
        <pre data-stats style="margin:8px 0;white-space:pre-wrap;font:inherit"></pre>
        <div data-squids></div>
        <details style="margin-top:8px"><summary>rules</summary><div data-sliders></div>
            <button type="button" data-copy style="margin-top:6px">copy rules</button></details>
        <div style="margin-top:8px;color:#778">demo: nothing is saved; a reload resets the rules</div>
        </div>`;

    // The event log: its own overlay, top left under the site's navbar.
    const log = doc.createElement("pre");
    log.className = "ecosystem-log";
    Object.assign(log.style, {
        position: "fixed",
        left: "12px",
        top: "120px",
        zIndex: "59",
        margin: "0",
        padding: "6px 10px",
        minWidth: "140px",
        borderRadius: "8px",
        background: "rgba(6,10,19,0.72)",
        color: "#9aa",
        font: "12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace",
        whiteSpace: "pre-wrap",
        pointerEvents: "none",
    });
    log.hidden = true; // until the first line

    // Shown while debug is off: brings the panel back.
    const reopen = doc.createElement("button");
    reopen.type = "button";
    reopen.className = "ecosystem-reopen";
    reopen.textContent = "lab";
    reopen.title = "debug on";
    Object.assign(reopen.style, { position: "fixed", right: "12px", bottom: "12px", zIndex: "60", font: "12px ui-monospace, monospace", opacity: "0.7" });
    reopen.hidden = true;

    for (const button of [...root.querySelectorAll("button"), reopen]) {
        Object.assign(button.style, { background: "#1b2333", color: "#d9d9d9", border: "1px solid #333", borderRadius: "4px", padding: "0 6px", cursor: "pointer" });
    }

    // The decoupler, part 1: input over the panel never moves the jelly.
    for (const type of ["pointermove", "touchstart", "touchmove"]) {
        root.addEventListener(type, (event) => event.stopPropagation(), { passive: true, signal });
    }
    const body = root.querySelector("[data-body]");
    const collapse = root.querySelector("[data-collapse]");
    const setCollapsed = (collapsed) => {
        body.hidden = collapsed;
        collapse.textContent = collapsed ? "+" : "–";
        collapse.setAttribute("aria-expanded", String(!collapsed));
    };
    setCollapsed((doc.defaultView?.innerWidth ?? 1024) < 640);
    collapse.addEventListener("click", () => setCollapsed(!body.hidden), { signal });

    // Part 2: "hold jelly" (or Space, handled by the level) freezes it on screen; W A S D then move it.
    const hold = root.querySelector("[data-hold]");
    const showHeld = (held) => {
        hold.setAttribute("aria-pressed", String(held));
        hold.textContent = held ? "release jelly (space) · WASD" : "hold jelly (space)";
        hold.style.background = held ? "#5a3d00" : "#1b2333";
    };
    hold.addEventListener("click", () => onHold(hold.getAttribute("aria-pressed") !== "true"), { signal });
    root.querySelector("[data-debug-off]").addEventListener("click", () => onDebug(false), { signal });
    reopen.addEventListener("click", () => onDebug(true), { signal });

    /** Bottom of the site's fixed/sticky top bar (desktop header or phone bar), 0 if none. */
    const navBottom = () => {
        const view = doc.defaultView;
        let element = doc.elementFromPoint?.((view?.innerWidth ?? 0) / 2, 2);
        while (element && element !== doc.body) {
            const position = view.getComputedStyle(element).position;
            if (position === "fixed" || position === "sticky") return Math.max(0, element.getBoundingClientRect().bottom);
            element = element.parentElement;
        }
        return 0;
    };

    const stats = root.querySelector("[data-stats]");
    const squidsBox = root.querySelector("[data-squids]");
    const rows = eco.squids.map(() => {
        const row = doc.createElement("div");
        row.style.cssText = "display:flex;align-items:center;gap:6px;height:14px";
        row.innerHTML = `<span style="width:78px"></span><span style="flex:1;height:6px;background:#222;border-radius:3px;overflow:hidden"><span style="display:block;height:100%;width:0"></span></span>`;
        squidsBox.append(row);
        return { label: row.firstChild, bar: row.lastChild.firstChild };
    });

    root.querySelector("[data-scale]").addEventListener(
        "click",
        (event) => {
            const speed = event.target?.dataset?.speed;
            if (speed !== undefined) onTimeScale(Number(speed));
        },
        { signal }
    );
    root.querySelector("[data-restart]").addEventListener(
        "click",
        () => onRestart(Number(root.querySelector("[data-seed]").value) || 1),
        { signal }
    );
    root.querySelector("[data-max]").addEventListener(
        "change",
        (event) => onMaxAlive(Number(event.target.value) || 1),
        { signal }
    );

    const slidersBox = root.querySelector("[data-sliders]");
    const sliders = SLIDERS.map(([label, path, min, max, step, toSlider = (v) => v, fromSlider = (v) => v]) => {
        const wrap = doc.createElement("label");
        wrap.style.cssText = "display:block;margin-top:4px";
        wrap.innerHTML = `<span style="display:flex;justify-content:space-between"><span>${label}</span><output></output></span><input type="range" min="${min}" max="${max}" step="${step}" style="width:100%">`;
        const input = wrap.querySelector("input");
        const output = wrap.querySelector("output");
        const sync = () => {
            const value = toSlider(get(getEco().config, path));
            input.value = String(value);
            output.textContent = String(Math.round(value * 1000) / 1000);
        };
        input.addEventListener(
            "input",
            () => {
                const eco = getEco();
                set(eco.config, path, fromSlider(Number(input.value)));
                eco.refreshSources();
                output.textContent = input.value;
            },
            { signal }
        );
        slidersBox.append(wrap);
        sync();
        return sync;
    });

    const lines = [];

    /** The slider values as JSON (`{ "hunger.eatRate": 0.13, … }`), to paste back as defaults. */
    const rulesJson = () =>
        JSON.stringify(Object.fromEntries(SLIDERS.map(([, path]) => [path, Math.round(get(getEco().config, path) * 1e4) / 1e4])), null, 1);
    root.querySelector("[data-copy]").addEventListener(
        "click",
        () => {
            const json = rulesJson();
            doc.defaultView?.navigator?.clipboard?.writeText(json).catch(() => {});
            console.info("[lab] rules", json);
            lines.unshift("rules copied (also in the console)");
            lines.length = Math.min(lines.length, 6);
        },
        { signal }
    );

    let debug = true;

    return {
        element: root,
        /** The event log overlay (the level appends it next to the panel). */
        logElement: log,
        /** The small button that turns debug back on. */
        reopen,
        /** Reflect the hold state on the button (the level owns the state). */
        setHeld: showHeld,
        /** Show or hide the panel and log (debug off leaves only `reopen`). */
        setDebug(on) {
            debug = on;
            root.hidden = !on;
            reopen.hidden = on;
            log.hidden = !on || lines.length === 0;
        },
        /** Rewrite the readouts (call a few times per second). */
        update(timeScale) {
            const current = getEco();
            const s = current.stats;
            stats.textContent =
                `t ${Math.round(s.time)} s  ×${timeScale}  gen ${s.generation}\n` +
                `alive ${s.alive}/${s.maxAlive}  hunger ${s.hunger.toFixed(2)}\n` +
                `starved ${s.deaths.starved}  caught ${s.deaths.caught}\n` +
                `school → ${s.school ?? "-"}  ${Object.entries(s.states).map(([k, v]) => `${k} ${v}`).join("  ")}`;
            current.squids.forEach((squid, i) => {
                const row = rows[i];
                if (!row) return;
                row.label.textContent = `${i + 1} ${squid.alive ? (squid.returning ? "return" : squid.state) : squid.cause ?? "—"}`;
                row.label.style.color = STATE_COLORS[squid.state] ?? "#888";
                row.bar.style.width = `${Math.round((squid.alive ? squid.hunger : 0) * 100)}%`;
                row.bar.style.background = squid.hunger < current.config.hunger.hungryAt ? "#ff2a3d" : "#35e0c2";
            });
            log.textContent = lines.join("\n");
            log.hidden = !debug || lines.length === 0;
            if (!log.hidden) log.style.top = `${navBottom() + 8}px`;
        },
        /** Add a line to the event log (newest first, last 6). */
        log(text) {
            lines.unshift(text);
            lines.length = Math.min(lines.length, 6);
        },
        /** Re-read slider values after a restart. */
        syncSliders() {
            sliders.forEach((sync) => sync());
            root.querySelector("[data-max]").value = String(getEco().config.population.maxAlive);
        },
        rulesJson,
        dispose() {
            root.remove();
            log.remove();
            reopen.remove();
        },
    };
}

export { createEcosystemPanel };
