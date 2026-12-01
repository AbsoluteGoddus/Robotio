<script lang="ts">
    import '@awesome.me/webawesome/dist/styles/webawesome.css';

    import '@awesome.me/webawesome/dist/components/button/button.js';
    import '@awesome.me/webawesome/dist/components/input/input.js';

    import ScrollableLevel from "./lib/ScrollableLevel.svelte";
    import {configuration, type Level, shared_state} from "./lib/global.svelte";

    console.clear()

    const scene_preview_width: number = 500;
    const right_pane_width: number = scene_preview_width + 50;
    const left_pane_min_width: number = 300;
    let left_pane_width = $state(Math.max(window.innerWidth - right_pane_width, left_pane_min_width));
    let left_pane_height = $state(window.innerHeight);

    const debug_level_1: Level = {width: 800, height: 600};

    window.addEventListener("resize", function () {
        left_pane_width = Math.max(window.innerWidth - right_pane_width, left_pane_min_width);
        left_pane_height = window.innerHeight;
    });
</script>

<div class="size-full bg-onyx-l1" class:dark={configuration.user_prefers_dark}>
    <div class="flex direction-horizontal">
        <ScrollableLevel width={left_pane_width} height={left_pane_height} level={shared_state.levels[0]}/>
        <div class="flex items-center justify-start shrink-0 flex-col" style:width="{right_pane_width}px">
            <ScrollableLevel width={scene_preview_width} height={scene_preview_width * 3/4} level={shared_state.levels[0]}/>
            <div class="flex flex-row justify-start" style="width:{scene_preview_width}px">
                <button>
                    <i class="fa-solid fa-play"></i>
                </button>
                <button>
                    <i class="fa-solid fa-stop"></i>
                </button>
            </div>
        </div>
    </div>
</div>