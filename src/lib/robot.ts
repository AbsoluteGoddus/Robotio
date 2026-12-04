import { Bodies, Body, Composite, Constraint, Vector } from "matter-js";

export type PartKind = "bar" | "motor" | "magnet";

export const PART_KINDS: PartKind[] = ["bar", "motor", "magnet"];
export const PART_LABELS: Record<PartKind, string> = {
    bar: "Balken",
    motor: "Motor",
    magnet: "Magnet",
};

export const BAR_LENGTH = 100;
export const BAR_THICKNESS = 10;
export const MOTOR_RADIUS = 14;
export const MAGNET_SIZE = 22;
export const BALL_RADIUS = 12;

export const STEP = 1000 / 240;
export const CONSTRAINT_ITERATIONS = 30;

const ROBOT_GROUP = -1;
const GRAB_DIST = 26;
const PULL_DIST = 80;
const PULL_FORCE = 0.002;

export type Point = { x: number; y: number };
export type Goal = { x: number; y: number; w: number; h: number };

export type Motor = {
    parent: Body;
    child: Body;
    speed: number;
};

export type Hinge = {
    a: Body;
    b: Body;
    local: Point;
    down: Body[];
    motor?: Motor;
};

export type Magnet = {
    shape: Body;
    on: boolean;
    held?: Constraint;
};

export type Rig = {
    world: Composite;
    groups: Body[];
    hinges: Hinge[];
    motors: Map<number, Motor>;
    magnet?: Magnet;
    ball: Body;
};

export class Cancelled extends Error {}

export function build_rig(kinds: PartKind[], base: Point, start: Point, world: Composite): Rig {
    const dir = Vector.create(0, -1);
    const ang = -Math.PI / 2;
    let pos = Vector.create(base.x, base.y);

    const shapes: Body[][] = [[]];
    const pivots: { pivot: Point; from: number; motor: number }[] = [];
    let motor_count = 0;
    let magnet_shape: Body | undefined;

    const filter = { group: ROBOT_GROUP };

    for (const kind of kinds) {
        const g = shapes.length - 1;
        if (kind === "bar") {
            const c = Vector.add(pos, Vector.mult(dir, BAR_LENGTH / 2));
            shapes[g].push(Bodies.rectangle(c.x, c.y, BAR_LENGTH, BAR_THICKNESS, {
                angle: ang, collisionFilter: filter, plugin: { kind },
            }));
            pos = Vector.add(pos, Vector.mult(dir, BAR_LENGTH));
        } else if (kind === "magnet") {
            const c = Vector.add(pos, Vector.mult(dir, MAGNET_SIZE / 2));
            magnet_shape = Bodies.rectangle(c.x, c.y, MAGNET_SIZE, MAGNET_SIZE * 0.9, {
                angle: ang, collisionFilter: filter, plugin: { kind },
            });
            shapes[g].push(magnet_shape);
            break;
        } else {
            const index = ++motor_count;
            shapes[g].push(Bodies.circle(pos.x, pos.y, MOTOR_RADIUS, {
                collisionFilter: filter, plugin: { kind, index },
            }));
            pivots.push({ pivot: { x: pos.x, y: pos.y }, from: g, motor: index });
            shapes.push([]);
        }
    }

    const bodies = shapes.map((s, i) =>
        s.length ? Body.create({ parts: s, isStatic: i === 0, collisionFilter: filter }) : undefined);
    const groups = bodies.filter((b): b is Body => !!b);
    groups.forEach((g) => { g.frictionAir = 0.02; });
    Composite.add(world, groups);

    const motors = new Map<number, Motor>();
    const hinges: Hinge[] = [];
    for (const p of pivots) {
        const a = bodies[p.from];
        const b = bodies[p.from + 1];
        if (!a || !b) continue;
        Composite.add(world, Constraint.create({
            bodyA: a, pointA: Vector.sub(p.pivot, a.position),
            bodyB: b, pointB: Vector.sub(p.pivot, b.position),
            length: 0, stiffness: 1,
        }));
        const motor: Motor = { parent: a, child: b, speed: 0 };
        motors.set(p.motor, motor);
        hinges.push({
            a, b, local: Vector.sub(p.pivot, a.position),
            down: bodies.slice(p.from + 1).filter((x): x is Body => !!x),
            motor,
        });
    }

    const ball = Bodies.circle(start.x, start.y, BALL_RADIUS, {
        restitution: 0.2, friction: 0.4, density: 0.002, plugin: { kind: "ball" },
    });
    Composite.add(world, ball);

    return {
        world, groups, hinges, motors, ball,
        magnet: magnet_shape ? { shape: magnet_shape, on: false } : undefined,
    };
}

export function drive(rig: Rig) {
    for (const h of rig.hinges) {
        const m = h.motor;
        if (!m || m.speed === 0) continue;

        const r = Vector.rotate(h.local, h.a.angle);
        const pivot = Vector.add(h.a.position, r);
        const d = m.speed * STEP / 1000;
        for (const b of h.down) {
            Body.rotate(b, d, pivot, false);
            Body.setVelocity(b, { x: 0, y: 0 });
            Body.setAngularVelocity(b, 0);
        }
    }

    const mg = rig.magnet;
    if (!mg) return;
    const ball = rig.ball;

    if (!mg.on) {
        if (mg.held) {
            Composite.remove(rig.world, mg.held);
            mg.held = undefined;
            ball.collisionFilter.group = 0;
        }
        return;
    }
    if (mg.held) return;

    const dx = mg.shape.position.x - ball.position.x;
    const dy = mg.shape.position.y - ball.position.y;
    const d = Math.hypot(dx, dy);
    if (d < GRAB_DIST) {
        const parent = mg.shape.parent;
        mg.held = Constraint.create({
            bodyA: parent, pointA: Vector.sub(mg.shape.position, parent.position),
            bodyB: ball, pointB: { x: 0, y: 0 },
            length: 0, stiffness: 0.6, damping: 0.1,
        });
        ball.collisionFilter.group = ROBOT_GROUP;
        Composite.add(rig.world, mg.held);
    } else if (d < PULL_DIST) {
        const f = PULL_FORCE * ball.mass / d;
        Body.applyForce(ball, ball.position, { x: dx * f, y: dy * f });
    }
}

export function in_goal(rig: Rig, goal: Goal): boolean {
    const b = rig.ball.position;
    return Math.abs(b.x - goal.x) < goal.w / 2 && Math.abs(b.y - goal.y) < goal.h / 2;
}

type Waiter = { resolve: () => void; reject: (e: Error) => void };
type Rule = { cond: () => boolean; body: () => Promise<void>; was: boolean };

const swallow = (e: unknown) => {
    if (!(e instanceof Cancelled)) console.error(e);
};

export class RobotApi {
    private cancelled = false;
    private t = 0;
    private waiters: Waiter[] = [];
    private rules: Rule[] = [];

    constructor(private rig: Rig, private goal: Goal) {}

    spawn(fn: () => Promise<void>) {
        fn().catch(swallow);
    }

    when(cond: () => boolean, body: () => Promise<void>) {
        this.rules.push({ cond, body, was: false });
    }

    nextTick(): Promise<void> {
        if (this.cancelled) return Promise.reject(new Cancelled());
        return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
    }

    async wait(sec: number) {
        const end = this.t + sec * 1000;
        while (this.t < end) await this.nextTick();
    }

    spin(n: number, deg_per_s: number) {
        const m = this.rig.motors.get(n);
        if (m) m.speed = deg_per_s * Math.PI / 180;
    }

    release(n: number) {
        const m = this.rig.motors.get(n);
        if (m) m.speed = 0;
    }

    magnet(on: boolean) {
        if (this.rig.magnet) this.rig.magnet.on = on;
    }

    sensor(id: string): number {
        const { ball, magnet } = this.rig;
        switch (id) {
            case "ball_x": return Math.round(ball.position.x);
            case "ball_y": return Math.round(-ball.position.y);
            case "ball_goal":
                return Math.round(Math.hypot(ball.position.x - this.goal.x, ball.position.y - this.goal.y));
            case "magnet_ball":
                return magnet
                    ? Math.round(Math.hypot(magnet.shape.position.x - ball.position.x, magnet.shape.position.y - ball.position.y))
                    : 1e9;
            case "magnet_holding": return magnet?.held ? 1 : 0;
        }
        if (id.startsWith("motor:")) {
            const m = this.rig.motors.get(Number(id.slice(6)));
            return m ? Math.round((m.child.angle - m.parent.angle) * 180 / Math.PI) : 0;
        }
        return 0;
    }

    tick(t: number) {
        this.t = t;
        for (const r of this.rules) {
            const now = !!r.cond();
            if (now && !r.was) r.body().catch(swallow);
            r.was = now;
        }
        this.waiters.splice(0).forEach((w) => w.resolve());
    }

    cancel() {
        this.cancelled = true;
        this.rules.length = 0;
        this.waiters.splice(0).forEach((w) => w.reject(new Cancelled()));
    }
}