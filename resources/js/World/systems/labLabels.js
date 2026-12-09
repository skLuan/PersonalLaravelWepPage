import { Vector3 } from "three";

/**
 * Lab-only DOM labels over the 3D scene: food left in every source and a
 * number on every squid. One fixed overlay; spans are pooled (the pool only
 * grows when there are more labels than ever before) and only their transform
 * and text are touched per frame.
 *
 * @param {object} options
 * @param {import('three').Camera} options.camera
 * @param {Document} [options.doc]
 */
function createLabLabels({ camera, doc = document }) {
    const root = doc.createElement("div");
    root.className = "ecosystem-labels";
    root.setAttribute("aria-hidden", "true");
    root.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:20;overflow:hidden";
    const pool = [];
    const point = new Vector3();

    const span = (index) => {
        while (pool.length <= index) {
            const el = doc.createElement("span");
            el.style.cssText =
                "position:absolute;left:0;top:0;font:600 11px/1 ui-monospace,Menlo,monospace;padding:1px 3px;border-radius:3px;background:rgba(6,10,19,.7);white-space:nowrap;will-change:transform";
            root.append(el);
            pool.push({ el, text: "", color: "", shown: false });
        }
        return pool[index];
    };

    let used = 0;
    const view = doc.defaultView;

    return {
        element: root,
        /** Start a frame. */
        begin() {
            used = 0;
        },
        /** One label at world (x, z), centred, `dy` pixels below. */
        add(x, z, text, color, dy = 0) {
            point.set(x, 0, z).project(camera);
            if (point.z > 1) return;
            const width = view?.innerWidth ?? 0;
            const height = view?.innerHeight ?? 0;
            const item = span(used++);
            const sx = ((point.x + 1) / 2) * width;
            const sy = ((1 - point.y) / 2) * height + dy;
            item.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
            if (item.text !== text) item.el.textContent = item.text = text;
            if (item.color !== color) item.el.style.color = item.color = color;
            if (!item.shown) {
                item.el.style.display = "";
                item.shown = true;
            }
        },
        /** Hide the labels not used this frame. */
        end() {
            for (let i = used; i < pool.length; i++) {
                if (pool[i].shown === false) continue;
                pool[i].el.style.display = "none";
                pool[i].shown = false;
            }
        },
        dispose() {
            root.remove();
        },
    };
}

export { createLabLabels };
