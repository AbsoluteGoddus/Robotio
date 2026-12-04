import type p5 from "p5";
import { Composite, Bodies } from "matter-js";
import type { PartKind, Point, Goal } from "./robot";

export type Configuration = {
    user_prefers_dark: boolean;
    dark: boolean;
};

export type LevelObject = {
    drawable: (p: p5) => void,
    collider?: (c: Matter.Composite) => Matter.Body,
};

export type Level = {
    width: number; height: number;
    base: Point;
    start: Point;
    goal: Goal;
    objects?: LevelObject[];
};

export class CameraData {
    zoom: number = $state(0);
    x: number = $state(0);
    y: number = $state(0);
}

export type SharedState_t = {
    levels: Level[];
    robot: PartKind[];
    physWorldCam: CameraData;
};

function wall(x: number, y: number, w: number, h: number): LevelObject {
    return {
        drawable: (p: p5) => {
            p.rectMode(p.CENTER);
            p.rect(0, 0, w, h);
        },
        collider: (c: Composite) => {
            const body = Bodies.rectangle(x, y, w, h, { isStatic: true });
            Composite.add(c, body);
            return body;
        },
    };
}

export var shared_state: SharedState_t = $state({
    levels: [{
        width: 800,
        height: 600,
        base: { x: 0, y: 240 },
        start: { x: -200, y: 238 },
        goal: { x: 200, y: 225, w: 100, h: 50 },
        objects: [
            wall(0, 300, 800, 100),
            wall(-450, -300, 100, 1400),
            wall(450, -300, 100, 1400),
            wall(0, -1050, 800, 100),
            wall(100, 200, 20, 100),
        ],
    }],
    robot: [],
    physWorldCam: new CameraData(),
});

export const configuration: Configuration = $state({
    user_prefers_dark: false,
    dark: false,
});

console.clear();