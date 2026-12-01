import type p5 from "p5";

export type Configuration = {
    user_prefers_dark: boolean;
    dark: boolean;
};

export type LevelObject = {
    drawable: (p: p5) => void,
};

export type Level = {
    width: number; height: number;
    objects?: LevelObject[];
};

export class CameraData {
    zoom: number = $state(0);
    x: number = $state(0);
    y: number = $state(0);
}

export type SharedState_t = {
    levels: Level[];
    physWorldCam: CameraData;
};

export var shared_state: SharedState_t = $state({
    levels: [{
        width: 800,
        height: 600,
        objects: [
            {
                drawable: function (p: p5) {
                    p.square(0, 0, 100);
                },
            }
        ]
    }],
    physWorldCam: new CameraData(),
});

export const configuration: Configuration = $state({
    user_prefers_dark: true,
    dark: true,
});

console.clear();