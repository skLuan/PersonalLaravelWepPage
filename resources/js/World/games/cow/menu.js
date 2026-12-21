/**
 * Project Cow's HTML menu (resources/views/games/project-cow.blade.php,
 * docs/adr/0008-game-menu-holds-the-loop.md): the start screen, the pause
 * menu and the pause button. It only shows and hides parts and reports
 * clicks; CowLevel decides what they do.
 *
 * Markup (all inside `[data-cow-ui]`):
 * - `[data-cow-pause]`: the pause button (shown while playing).
 * - `[data-cow-menu]`: the dialog. `data-mode` = loading | intro | paused;
 *   the view shows or hides parts per mode with Tailwind `group-data-[mode=…]`.
 * - `[data-cow-action="play|restart|sound"]` buttons, `[data-cow-score="abducted|poops"]`,
 *   `[data-cow-sound="on|off"]` labels.
 */

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

class CowMenu {
    /**
     * The page's menu, or null when the page has none (tests, other pages).
     * @param {Document} doc
     * @param {object} options
     * @param {AbortSignal} options.signal removes every listener
     * @param {() => void} options.onPlay
     * @param {() => void} options.onPause
     * @param {() => void} options.onRestart
     * @param {() => void} options.onSound
     */
    static find(doc, options) {
        const menu = doc.querySelector("[data-cow-menu]");
        return menu ? new CowMenu(doc, menu, options) : null;
    }

    constructor(doc, menu, { signal, onPlay, onPause, onRestart, onSound }) {
        this.doc = doc;
        this.menu = menu;
        this.pauseButton = doc.querySelector("[data-cow-pause]");
        this.playButton = menu.querySelector('[data-cow-action="play"]');
        const actions = { play: onPlay, restart: onRestart, sound: onSound };

        menu.addEventListener(
            "click",
            (event) => {
                const button = event.target?.closest?.("[data-cow-action]");
                if (!button || button.disabled) return;
                actions[button.dataset.cowAction]?.();
            },
            { signal }
        );
        this.pauseButton?.addEventListener("click", () => onPause(), { signal });
        // Keep Tab inside the open dialog.
        menu.addEventListener("keydown", (event) => this.#trapFocus(event), { signal });
    }

    get isOpen() {
        return !this.menu.hidden;
    }

    get mode() {
        return this.menu.dataset.mode;
    }

    /**
     * @param {"intro" | "paused"} mode
     * @param {{ score?: { abducted: number, poops: number }, focus?: boolean }} [options]
     */
    open(mode, { score, focus = true } = {}) {
        this.menu.dataset.mode = mode;
        this.menu.hidden = false;
        if (this.playButton) this.playButton.disabled = false;
        if (this.pauseButton) this.pauseButton.hidden = true;
        if (score) {
            for (const element of this.menu.querySelectorAll("[data-cow-score]")) {
                element.textContent = String(score[element.dataset.cowScore] ?? 0);
            }
        }
        if (focus) this.playButton?.focus({ preventScroll: true });
    }

    close() {
        this.menu.hidden = true;
        if (this.pauseButton) this.pauseButton.hidden = false;
        // Don't leave focus on a hidden button: Space would press it.
        if (this.menu.contains(this.doc.activeElement)) this.doc.activeElement.blur?.();
    }

    /** Show the sound button's state. */
    setSound(on) {
        const button = this.menu.querySelector('[data-cow-action="sound"]');
        button?.setAttribute("aria-pressed", on ? "true" : "false");
        for (const label of this.menu.querySelectorAll("[data-cow-sound]")) {
            label.hidden = label.dataset.cowSound !== (on ? "on" : "off");
        }
    }

    #trapFocus(event) {
        if (event.key !== "Tab") return;
        const items = [...this.menu.querySelectorAll(FOCUSABLE)].filter((element) => !element.closest("[hidden]") && element.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && this.doc.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && this.doc.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
}

export { CowMenu };
