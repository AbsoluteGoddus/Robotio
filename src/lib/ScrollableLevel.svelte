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
    import {type LevelObject, shared_state} from "./global.svelte";
    import {
        BALL_RADIUS, CONSTRAINT_ITERATIONS, MOTOR_RADIUS,
        PART_KINDS, PART_LABELS, RobotApi, STEP, build_rig, drive, in_goal,
        type PartKind, type Rig,
    } from "./robot";

    let {
        width,
        height,
        viewport_x = $bindable(0),
        viewport_y = $bindable(0),
        zoom = $bindable(1),
        level,
    }: ScrollableLevelConfig = $props();
    const id = $props.id();

    let half_level_w = $derived(level ? level.width / 2 : 0);
    let half_level_h = $derived(level ? level.height / 2 : 0);

    let width_style: string = $derived(width ? `${width}px` : "100%");
    let height_style: string = $derived(height ? `${height}px` : "100%");

    import p5 from "p5";
    import {onMount} from "svelte";
    import { clamp } from "./utility";
    import Matter, {Composite, Engine} from "matter-js";
    let container: HTMLElement;
    let canvas: p5.Element;

    let dragging = false;

    const MAX_ZOOM = 10;
    const FREE_MIN_ZOOM = 1 / 4;

    const WHITE = ["hsl(0, 0%, 100%)", "hsl(0, 0%, 95%)", "hsl(0, 0%, 85%)", "hsl(0, 0%, 70%)"];
    const GOAL_RED = "hsl(0, 75%, 48%)";
    const BALL_COLOR = "hsl(28, 95%, 52%)";
    const ONYX = ["hsl(0, 0%, 0%)", "hsl(0, 0%, 7%)", "hsl(0, 0%, 10%)", "hsl(0, 0%, 14%)"];

    function view_w(): number { return container ? container.offsetWidth : 0; }
    function view_h(): number { return container ? container.offsetHeight : 0; }

    function min_zoom(): number {
        if (!level) return FREE_MIN_ZOOM;
        const cover = Math.max(view_w() / level.width, view_h() / level.height);
        return Math.max(FREE_MIN_ZOOM, cover);
    }

    function max_zoom(): number {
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

    function apply_bounds() {
        const z = clamp(min_zoom(), max_zoom(), zoom);
        const v = clamp_viewport(viewport_x, viewport_y, z);
        if (z !== zoom) zoom = z;
        if (v.x !== viewport_x) viewport_x = v.x;
        if (v.y !== viewport_y) viewport_y = v.y;
    }

    const BASE_SPACING = 50;
    const MIN_SCREEN_SPACING = 100;

    function draw_background_dots(p: p5, offX: number, offY: number, zoom: number) {
        let spacing = BASE_SPACING;
        while (spacing * zoom < MIN_SCREEN_SPACING) spacing *= 2;

        const left   = -offX / zoom;
        const top    = -offY / zoom;
        const right  = (p.width  - offX) / zoom;
        const bottom = (p.height - offY) / zoom;

        const x0 = Math.floor(left / spacing) * spacing;
        const y0 = Math.floor(top  / spacing) * spacing;

        p.noStroke();
        p.fill(WHITE[3]);
        const diameter = 6 / zoom;
        for (let x = x0; x <= right; x += spacing) {
            for (let y = y0; y <= bottom; y += spacing) {
                if (level && x > -half_level_w && x < half_level_w && y > -half_level_h && y < half_level_h) {
                    p.circle(x, y, diameter);
                }
            }
        }
    }

    type Status = "idle" | "running" | "won";

    let engine = Engine.create({ constraintIterations: CONSTRAINT_ITERATIONS, positionIterations: 8 });
    let bodies: Map<LevelObject, Matter.Body> = new Map();
    let rig: Rig | undefined;
    let api: RobotApi | undefined;
    let acc = 0;
    let status: Status = $state("idle");
    let elapsed = $state(0);

    let time_text = $derived.by(() => {
        const s = elapsed / 1000;
        const m = Math.floor(s / 60);
        return `${String(m).padStart(2, "0")}:${(s % 60).toFixed(2).padStart(5, "0")}`;
    });

    function rebuild() {
        Composite.clear(engine.world, false, true);
        bodies.clear();
        rig = undefined;
        if (!level) return;

        level.objects?.forEach((obj) => {
            if (obj.collider) bodies.set(obj, obj.collider(engine.world));
        });
        rig = build_rig([...shared_state.robot], level.base, level.start, engine.world);
    }

    export function start(): RobotApi {
        if (status !== "idle") stop();
        if (!rig || !level) throw new Error("no level");
        api = new RobotApi(rig, level.goal);
        acc = 0;
        elapsed = 0;
        status = "running";
        return api;
    }

    export function stop() {
        api?.cancel();
        api = undefined;
        acc = 0;
        elapsed = 0;
        status = "idle";
        rebuild();
    }

    function step(dt: number) {
        if (status !== "running" || !rig || !level) return;
        acc += dt;
        let won = false;
        while (acc >= STEP && !won) {
            drive(rig);
            Engine.update(engine, STEP);
            elapsed += STEP;
            acc -= STEP;
            won = in_goal(rig, level.goal);
        }
        if (won) {
            api?.cancel();
            status = "won";
        } else {
            api?.tick(elapsed);
        }
    }

    function add_part(kind: PartKind) { shared_state.robot.push(kind); }
    function undo_part() { shared_state.robot.pop(); }
    function clear_parts() { shared_state.robot.length = 0; }

    let editing = $derived(status === "idle");
    let last_kind = $derived(shared_state.robot.at(-1));

    function can_add(kind: PartKind): boolean {
        if (!editing || last_kind === "magnet") return false;
        return !(kind === "motor" && last_kind === "motor");
    }

    const btn = "px-3 py-1 rounded-full bg-onyx-l1 text-white-l0 cursor-pointer disabled:opacity-40 disabled:cursor-default";

    function draw_goal(p: p5) {
        if (!level) return;
        const g = level.goal;
        const gy = g.y + g.h / 2;
        const px = g.x + g.w / 2 - 8;
        p.rectMode(p.CENTER);
        p.noStroke();
        p.fill(GOAL_RED);
        p.rect(g.x, gy + 4, g.w, 8);
        p.fill(ONYX[3]);
        p.rect(px, gy - 25, 3, 50);
        p.fill(GOAL_RED);
        p.triangle(px + 1.5, gy - 50, px + 1.5, gy - 34, px - 24, gy - 42);
    }

    function draw_robot(p: p5) {
        if (!rig) return;
        for (const group of rig.groups) {
            for (const part of group.parts.slice(1)) {
                const kind = part.plugin.kind as PartKind;
                p.stroke(ONYX[0]);
                p.strokeWeight(1);
                if (kind === "bar") {
                    p.fill(ONYX[3]);
                    p.beginShape();
                    part.vertices.forEach((v) => p.vertex(v.x, v.y));
                    p.endShape(p.CLOSE);
                } else if (kind === "magnet") {
                    p.fill(rig.magnet?.on ? ONYX[0] : WHITE[3]);
                    p.beginShape();
                    part.vertices.forEach((v) => p.vertex(v.x, v.y));
                    p.endShape(p.CLOSE);
                } else if (kind === "motor") {
                    const m = rig.motors.get(part.plugin.index);
                    p.fill(ONYX[1]);
                    p.circle(part.position.x, part.position.y, MOTOR_RADIUS * 2);
                    if (m) {
                        p.stroke(WHITE[0]);
                        p.line(part.position.x, part.position.y,
                            part.position.x + Math.cos(m.child.angle) * MOTOR_RADIUS,
                            part.position.y + Math.sin(m.child.angle) * MOTOR_RADIUS);
                    }
                    p.noStroke();
                    p.fill(WHITE[0]);
                    p.textAlign(p.CENTER, p.CENTER);
                    p.textSize(11);
                    p.text(String(part.plugin.index), part.position.x, part.position.y + 1);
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
            const frame_start = performance.now();
            const frame_dt = frame_start - last_frame_start;
            frame_times[frame_times_i] = frame_dt;
            last_frame_start = frame_start;
            frame_times_i = (frame_times_i + 1) % MAX_FRAME_TIMES;

            apply_bounds();
            step(Math.min(frame_dt, 100));

            p.background(WHITE[0]);

            p.push();
            p.translate(viewport_x, viewport_y);
            p.scale(zoom);

            draw_background_dots(p, viewport_x, viewport_y, zoom);

            if (level) {
                p.rectMode(p.CENTER);
                p.stroke(ONYX[3]);
                p.strokeWeight(2);
                p.noFill();
                p.circle(level.start.x, level.start.y, BALL_RADIUS * 2 + 12);

                p.noStroke();
                p.fill(ONYX[2]);
                p.rect(level.base.x, level.base.y + 5, 70, 10);
            }

            if (level && level.objects) {
                level.objects.forEach((object) => {
                    let body = bodies.get(object);

                    p.push();
                    p.noStroke();
                    p.fill(ONYX[2]);
                    if (body) {
                        p.translate(body.position.x, body.position.y);
                        p.rotate(body.angle);
                    }
                    object.drawable(p);
                    p.pop();
                });
            }

            draw_goal(p);
            draw_robot(p);

            if (rig) {
                p.stroke(ONYX[0]);
                p.strokeWeight(1);
                p.fill(BALL_COLOR);
                p.circle(rig.ball.position.x, rig.ball.position.y, BALL_RADIUS * 2);
            }
            p.pop();

            p.noStroke();
            p.fill(ONYX[3]);
            p.textAlign(p.LEFT, p.BOTTOM);
            p.textSize(11);
            p.text(get_fps_from_frame_times(frame_times).toFixed(0) + " fps", 8, p.height - 8);
        };
    };

    let p_final: p5 | undefined;

    onMount(() => {
        container = document.getElementById(id)!;

        container.addEventListener("mousedown", function () {
            dragging = true;
        })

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
        level;
        shared_state.robot.join(",");
        if (status === "idle") rebuild();
    });

    $effect(() => {
        width;
        height;

        if (p_final && container) {
            p_final.resizeCanvas(container.offsetWidth, container.offsetHeight);
        }
    });
</script>

<div style:width={width_style} style:height={height_style} class="relative rounded-4xl overflow-hidden shrink-0">
    <div id={id} class="size-full" tabindex="0"></div>

    <div class="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 text-sm pointer-events-none">
        <div class="flex flex-wrap gap-1 pointer-events-auto">
            {#each PART_KINDS as kind}
                <button class={btn} disabled={!can_add(kind)} onclick={() => add_part(kind)}>{PART_LABELS[kind]}</button>
            {/each}
            <button class={btn} disabled={!editing || shared_state.robot.length === 0} onclick={undo_part}>Zurück</button>
            <button class={btn} disabled={!editing || shared_state.robot.length === 0} onclick={clear_parts}>Leeren</button>
        </div>
        <div class="rounded-full bg-onyx-l1 text-white-l0 px-3 py-1 font-mono tabular-nums">{time_text}</div>
    </div>

    {#if status === "won"}
        <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div class="rounded-4xl bg-onyx-l0 text-white-l0 px-6 py-3 text-2xl">Geschafft! {time_text}</div>
        </div>
    {/if}
</div>