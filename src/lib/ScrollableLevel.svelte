<script lang="ts" module>
    import type {Level} from "./global.svelte";

    export type ScrollableLevelConfig = {
        width?: number;
        height?: number;
        viewport_x?: number;
        viewport_y?: number;
        zoom?: number;
        level?: Level;
    }
</script>
<script lang="ts">
    // Config
    import {configuration} from "./global.svelte";

    let {
        width,
        height,
        viewport_x = $bindable(0),
        viewport_y = $bindable(0),
        zoom = $bindable(1),
        level,
    }: ScrollableLevelConfig = $props();
    const id = $props.id();

    // Level is centered on the world origin, in WORLD units (not multiplied by zoom).
    let half_level_w = $derived(level ? level.width / 2 : 0);
    let half_level_h = $derived(level ? level.height / 2 : 0);

    let width_style: string = $derived(width ? `${width}px` : "100%");
    let height_style: string = $derived(height ? `${height}px` : "100%");

    // p5.js
    import p5 from "p5";
    import {onMount} from "svelte";
    import { clamp } from "./utility";
    let container: HTMLElement;
    let canvas: p5.Element;

    let dragging = false;

    const MAX_ZOOM = 10;
    const FREE_MIN_ZOOM = 1 / 4;

    // ---- Bounds logic ----------------------------------------------------
    // Screen position of world point (wx, wy) = (viewport_x + wx * zoom, viewport_y + wy * zoom).
    // The level spans world [-W/2, W/2], so on screen it spans
    //   [viewport_x - W*zoom/2, viewport_x + W*zoom/2].
    // The canvas (0..view_w) must lie fully inside that, which gives
    //   viewport_x in [view_w - W*zoom/2, W*zoom/2]   (same for y).
    // That range only exists if W*zoom >= view_w (and H*zoom >= view_h),
    // so zoom has a lower limit: the level must at least cover the canvas.

    function view_w(): number { return container ? container.offsetWidth : 0; }
    function view_h(): number { return container ? container.offsetHeight : 0; }

    function min_zoom(): number {
        if (!level) return FREE_MIN_ZOOM;
        const cover = Math.max(view_w() / level.width, view_h() / level.height);
        return Math.max(FREE_MIN_ZOOM, cover);
    }

    function max_zoom(): number {
        // Bounds win over MAX_ZOOM if the level is so small that covering the canvas needs more
        return Math.max(MAX_ZOOM, min_zoom());
    }

    function clamp_viewport(x: number, y: number, z: number): { x: number, y: number } {
        if (!level) return { x, y };
        const hw = level.width * z / 2;
        const hh = level.height * z / 2;
        return {
            x: clamp(view_w() - hw, hw, x),
            y: clamp(view_h() - hh, hh, y),
        };
    }

    // Enforce zoom limits and viewport bounds on the bound state
    function apply_bounds() {
        const z = clamp(min_zoom(), max_zoom(), zoom);
        const v = clamp_viewport(viewport_x, viewport_y, z);
        if (z !== zoom) zoom = z;
        if (v.x !== viewport_x) viewport_x = v.x;
        if (v.y !== viewport_y) viewport_y = v.y;
    }
    // ----------------------------------------------------------------------

    const BASE_SPACING = 50;
    const MIN_SCREEN_SPACING = 100; // px; raise it for fewer dots, lower it for more

    function draw_background_dots(p: p5, offX: number, offY: number, zoom: number) {
        // Thin out the dots when zoomed far out, so they never get too dense
        let spacing = BASE_SPACING;
        while (spacing * zoom < MIN_SCREEN_SPACING) spacing *= 2;

        // Visible world rectangle (inverse of translate + scale)
        const left   = -offX / zoom;
        const top    = -offY / zoom;
        const right  = (p.width  - offX) / zoom;
        const bottom = (p.height - offY) / zoom;

        // First grid line at or before the left/top edge
        const x0 = Math.floor(left / spacing) * spacing;
        const y0 = Math.floor(top  / spacing) * spacing;

        p.noStroke();
        p.fill(80);
        const diameter = 6 / zoom; // constant size on screen; use a fixed 10 for world-sized dots
        for (let x = x0; x <= right; x += spacing) {
            for (let y = y0; y <= bottom; y += spacing) {
                if (level && x > -half_level_w && x < half_level_w && y > -half_level_h && y < half_level_h) {
                    p.circle(x, y, diameter);
                }
            }
        }
    }

    function get_fps_from_frame_times(frame_times: number[]): number {
        const valid_frame_times = frame_times.filter((frame_time) => frame_time > 0);

        if (valid_frame_times.length === 0) {
            return 0;
        }

        const average_frame_time =
            valid_frame_times.reduce((sum, frame_time) => sum + frame_time, 0) / valid_frame_times.length;

        return 1000 / average_frame_time;
    }
    const sketch = (p: p5) => {

        p.setup = () => {
            canvas = p.createCanvas(container.offsetWidth, container.offsetHeight).parent(container);
            p.frameRate(244);
        };

        let frame_times: number[] = [];
        let frame_times_i = 0;
        let last_frame_start = performance.now();
        const MAX_FRAME_TIMES = 10;

        p.draw = () => {
            // Also covers canvas resizes and a changed level
            apply_bounds();

            const frame_start = performance.now();
            frame_times[frame_times_i] = frame_start - last_frame_start;
            last_frame_start = frame_start;
            frame_times_i = (frame_times_i + 1) % MAX_FRAME_TIMES;

            p.background(0);

            p.translate(viewport_x, viewport_y);
            p.scale(zoom);

            draw_background_dots(p, viewport_x, viewport_y, zoom);

            if (level && level.objects) {
                level.objects.forEach((object) => {
                    object.drawable(p);
                });
            }

            p.text(get_fps_from_frame_times(frame_times), 100, 100);
            p.text(p.frameRate(), 100, 110);
        };
    };

    let p_final: p5 | undefined;

    onMount(() => {
        container = document.getElementById(id)!;

        container.addEventListener("mousedown", function () {
            dragging = true;
        })

        // Apply the movement directly and clamp every step, so dragging past an edge
        // never builds up hidden offset that you would have to "drag back" first
        container.addEventListener("mousemove", function(e) {
            if (!dragging) return;
            const v = clamp_viewport(viewport_x + e.movementX, viewport_y + e.movementY, zoom);
            viewport_x = v.x;
            viewport_y = v.y;
        })

        container.addEventListener("mouseup", function () {
            dragging = false;
        })

        container.addEventListener("mouseleave", function() {
            dragging = false;
        })

        container.addEventListener("wheel", function(e) {
            e.preventDefault();
            // World point under the cursor, kept fixed while zooming
            const wx = (e.offsetX - viewport_x) / zoom;
            const wy = (e.offsetY - viewport_y) / zoom;

            zoom = clamp(min_zoom(), max_zoom(), zoom * Math.exp(-e.deltaY * 0.001));
            viewport_x = e.offsetX - wx * zoom;
            viewport_y = e.offsetY - wy * zoom;

            apply_bounds();
        })

        p_final = new p5(sketch);
    });

    $effect(() => {
        width;
        height;

        if (p_final && container) {
            p_final.resizeCanvas(container.offsetWidth, container.offsetHeight);
        }
    });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div id={id} style:width={width_style} style:height={height_style} tabindex="0" class="rounded-4xl overflow-hidden shrink-0">

</div>