// La Fosa's HUD (plan E7, docs/ecosystem.md → HUD): the markup is
// components/fosa/hud.blade.php (desktop header: a button and a panel; mobile
// menu: a <details> section). This fills it from the visitor's progress and,
// where a school swims (home, blog), from the world's live numbers
// (STATS_EVENT), and runs the two-step "start over".
//
// Open on the first page of a first visit, closed after that.

import { SCHOOL, STATS_EVENT, maxSquids } from "./progress.js";

/**
 * @param {object} options
 * @param {ReturnType<import('./progress.js').createProgress>} options.progress
 * @param {Document} [options.doc]
 * @param {boolean} [options.first] the first page of a first visit (opens the HUD)
 * @returns {null | { render: () => void, stop: () => void }}
 */
export function initHud({ progress, doc = document, first = false }) {
    const huds = [...doc.querySelectorAll("[data-fosa-hud]")];
    if (!huds.length || !progress) return null;
    const controller = new AbortController();
    const { signal } = controller;
    const html = doc.documentElement;
    const percent = new Intl.NumberFormat(html.lang || undefined, { style: "percent" });
    /** The world's latest numbers, or null where no school swims. */
    let live = null;

    const render = () => {
        const state = progress.state;
        const max = live?.maxAlive ?? maxSquids(state);
        const alive = live ? live.alive : Math.min(state.school ?? SCHOOL.start, max);
        const ending = live ? live.ending : state.school === 0;
        const dark = html.classList.contains("dark");
        for (const hud of huds) {
            setText(hud, "[data-fosa-count]", `${alive}/${max}`);
            setText(hud, '[data-fosa-stat="alive"]', alive);
            setText(hud, '[data-fosa-stat="max"]', max);
            setText(hud, '[data-fosa-stat="generation"]', live?.generation ?? state.generation);
            setText(hud, '[data-fosa-stat="read"]', state.read.length);
            const light = hud.querySelector('[data-fosa-stat="light"]');
            if (light) light.textContent = dark ? light.dataset.night : light.dataset.day;
            for (const row of hud.querySelectorAll("[data-fosa-live]")) row.hidden = !live;
            if (live) {
                setText(hud, '[data-fosa-stat="fed"]', percent.format(live.hunger));
                const meter = hud.querySelector("[data-fosa-meter]");
                if (meter) meter.style.width = `${Math.round(live.hunger * 100)}%`;
            }
            const note = hud.querySelector("[data-fosa-note]");
            if (note) note.textContent = noteFor(note.dataset, { live, ending, max });
            hud.classList.toggle("is-ending", ending);
        }
    };

    for (const hud of huds) {
        hud.hidden = false;
        if (hud.matches("details")) hud.open = first;
        else wirePanel(hud, { open: first, doc, signal });
        wireReset(hud, progress, signal);
    }

    progress.onChange(render, { signal });
    doc.addEventListener(STATS_EVENT, (event) => {
        if (event.detail?.saved === false) return; // a demo school (lab, demo), not the visitor's
        live = event.detail ?? null;
        render();
    }, { signal });
    doc.addEventListener("themechange", render, { signal });
    render();

    return { render, stop: () => controller.abort() };
}

function setText(root, selector, value) {
    const element = root.querySelector(selector);
    if (element) element.textContent = String(value);
}

/** What to tell the visitor under the numbers. */
function noteFor(texts, { live, ending, max }) {
    if (ending) return texts.ending ?? "";
    const grow = max >= SCHOOL.max ? texts.full : texts.grow;
    return [live ? null : texts.elsewhere, grow].filter(Boolean).join(" ");
}

/** The desktop button: opens and closes the panel (outside click, Escape). */
function wirePanel(hud, { open, doc, signal }) {
    const toggle = hud.querySelector("[data-fosa-toggle]");
    const panel = hud.querySelector("[data-fosa-panel]");
    if (!toggle || !panel) return;
    const setOpen = (value) => {
        panel.hidden = !value;
        toggle.setAttribute("aria-expanded", String(value));
    };
    toggle.addEventListener("click", () => setOpen(panel.hidden), { signal });
    hud.querySelector("[data-fosa-close]")?.addEventListener("click", () => {
        setOpen(false);
        toggle.focus();
    }, { signal });
    doc.addEventListener("click", (event) => {
        if (!panel.hidden && !hud.contains(event.target)) setOpen(false);
    }, { signal });
    doc.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || panel.hidden) return;
        setOpen(false);
        toggle.focus();
    }, { signal });
    setOpen(open);
}

/** "Start over" asks first; "keep it" is the default focus. */
function wireReset(hud, progress, signal) {
    const ask = hud.querySelector("[data-fosa-reset]");
    const confirm = hud.querySelector("[data-fosa-confirm]");
    const yes = hud.querySelector("[data-fosa-reset-yes]");
    const no = hud.querySelector("[data-fosa-reset-no]");
    const status = hud.querySelector("[data-fosa-status]");
    if (!ask || !confirm || !yes || !no) return;
    const setAsking = (asking) => {
        confirm.hidden = !asking;
        ask.hidden = asking;
        ask.setAttribute("aria-expanded", String(asking));
    };
    ask.addEventListener("click", () => {
        if (status) status.textContent = "";
        setAsking(true);
        no.focus();
    }, { signal });
    no.addEventListener("click", () => {
        setAsking(false);
        ask.focus();
    }, { signal });
    yes.addEventListener("click", () => {
        progress.reset();
        setAsking(false);
        if (status) status.textContent = status.dataset.text ?? "";
        ask.focus();
    }, { signal });
}
