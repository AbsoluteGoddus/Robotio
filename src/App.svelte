<script lang="ts">
    import '@awesome.me/webawesome/dist/styles/webawesome.css';

    import '@awesome.me/webawesome/dist/components/button/button.js';
    import '@awesome.me/webawesome/dist/components/input/input.js';

    import ScrollableLevel from "./lib/ScrollableLevel.svelte";
    import {shared_state} from "./lib/global.svelte";

    console.clear()

    import * as Blockly from 'blockly';
    import * as De from 'blockly/msg/de';
    import {javascriptGenerator, Order} from "blockly/javascript";
    import {onMount} from "svelte";

    let {onback, level_index = 0}: {onback?: () => void, level_index?: number} = $props();

    Blockly.setLocale(De as any);

    const scene_preview_width: number = 500;
    const right_pane_width: number = scene_preview_width + 50;
    const left_pane_min_width: number = 300;
    let left_pane_width = $state(Math.max(window.innerWidth - right_pane_width, left_pane_min_width));
    let left_pane_height = $state(window.innerHeight);

    window.addEventListener("resize", function () {
        left_pane_width = Math.max(window.innerWidth - right_pane_width, left_pane_min_width);
        left_pane_height = window.innerHeight;
    });

    const motor_options = (): [string, string][] => {
        const n = shared_state.robot.filter((k) => k === "motor").length;
        return n
            ? Array.from({length: n}, (_, i): [string, string] => [`Motor ${i + 1}`, String(i + 1)])
            : [["(kein Motor)", "0"]];
    };

    const sensor_options = (): [string, string][] => {
        const motors = motor_options().filter(([, v]) => v !== "0");
        return [
            ["Ball X", "ball_x"],
            ["Ball Höhe", "ball_y"],
            ["Abstand Ball-Ziel", "ball_goal"],
            ["Abstand Magnet-Ball", "magnet_ball"],
            ["Magnet hält Ball", "magnet_holding"],
            ...motors.map(([label, v]): [string, string] => [`Winkel ${label}`, `motor:${v}`]),
        ];
    };

    Blockly.common.defineBlocksWithJsonArray([
        {
            type: 'on_start',
            message0: 'Wenn Start',
            nextStatement: null, colour: 60,
        },
        {
            type: 'magnet_set',
            message0: 'Magnet %1',
            args0: [{type: 'field_dropdown', name: 'ON', options: [['an', '1'], ['aus', '0']]}],
            previousStatement: null, nextStatement: null, colour: 330,
        },
        {
            type: 'wait',
            message0: 'Warte %1 Sekunden',
            args0: [{type: 'field_number', name: 'SEC', value: 1, min: 0}],
            previousStatement: null, nextStatement: null, colour: 120,
        },
        {
            type: 'forever',
            message0: 'Wiederhole für immer %1',
            args0: [{type: 'input_statement', name: 'DO'}],
            previousStatement: null, colour: 120,
        },
        {
            type: 'repeat_n',
            message0: 'Wiederhole %1 mal %2',
            args0: [
                {type: 'field_number', name: 'N', value: 3, min: 1, precision: 1},
                {type: 'input_statement', name: 'DO'},
            ],
            previousStatement: null, nextStatement: null, colour: 120,
        },
    ]);

    Blockly.Blocks['when_sensor'] = {
        init(this: Blockly.Block) {
            this.appendDummyInput()
                .appendField('Wenn')
                .appendField(new Blockly.FieldDropdown(sensor_options), 'SENSOR')
                .appendField(new Blockly.FieldDropdown([['>', '>'], ['<', '<'], ['=', '===']]), 'OP')
                .appendField(new Blockly.FieldNumber(0), 'VAL')
                .appendField('dann');
            this.appendStatementInput('DO');
            this.setColour(60);
        },
    };

    Blockly.Blocks['sensor_value'] = {
        init(this: Blockly.Block) {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown(sensor_options), 'SENSOR');
            this.setOutput(true, 'Number');
            this.setColour(260);
        },
    };

    const ARROW_CW = "data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'><polyline points='23 4 23 10 17 10'/><path d='M20.49 15a9 9 0 1 1-2.12-9.36L23 10'/></svg>");
    const ARROW_CCW = "data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'><polyline points='1 4 1 10 7 10'/><path d='M3.51 15a9 9 0 1 0 2.13-9.36L1 10'/></svg>");

    Blockly.Blocks['motor_turn'] = {
        init(this: Blockly.Block) {
            this.appendDummyInput()
                .appendField('Drehe')
                .appendField(new Blockly.FieldDropdown(motor_options), 'MOTOR')
                .appendField(new Blockly.FieldDropdown([['langsam', '45'], ['schnell', '120']]), 'SPEED')
                .appendField(new Blockly.FieldDropdown([
                    [{src: ARROW_CW, width: 22, height: 22, alt: 'rechts'}, '1'],
                    [{src: ARROW_CCW, width: 22, height: 22, alt: 'links'}, '-1'],
                ]), 'DIR');
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(210);
        },
    };

    Blockly.Blocks['motor_spin'] = {
        init(this: Blockly.Block) {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown(motor_options), 'MOTOR')
                .appendField('dreht mit')
                .appendField(new Blockly.FieldNumber(90), 'SPEED')
                .appendField('°/s');
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(210);
        },
    };

    Blockly.Blocks['motor_release'] = {
        init(this: Blockly.Block) {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown(motor_options), 'MOTOR')
                .appendField('loslassen');
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(210);
        },
    };

    const gen = javascriptGenerator.forBlock;

    gen['motor_release'] = (block) =>
        `robot.release(${Number(block.getFieldValue('MOTOR'))});\n`;

    gen['on_start'] = (block, g) =>
        `robot.spawn(async () => {\n${g.blockToCode(block.getNextBlock())}});\n`;

    gen['when_sensor'] = (block, g) => {
        const sensor = JSON.stringify(block.getFieldValue('SENSOR'));
        const op = block.getFieldValue('OP');
        const val = Number(block.getFieldValue('VAL'));
        return `robot.when(() => robot.sensor(${sensor}) ${op} ${val}, async () => {\n${g.statementToCode(block, 'DO')}});\n`;
    };

    gen['sensor_value'] = (block) =>
        [`robot.sensor(${JSON.stringify(block.getFieldValue('SENSOR'))})`, Order.FUNCTION_CALL];

    gen['motor_turn'] = (block) =>
        `robot.spin(${Number(block.getFieldValue('MOTOR'))}, ${Number(block.getFieldValue('DIR')) * Number(block.getFieldValue('SPEED'))});\n`;

    gen['motor_spin'] = (block) =>
        `robot.spin(${Number(block.getFieldValue('MOTOR'))}, ${Number(block.getFieldValue('SPEED'))});\n`;

    gen['magnet_set'] = (block) =>
        `robot.magnet(${block.getFieldValue('ON') === '1'});\n`;

    gen['wait'] = (block) =>
        `await robot.wait(${Number(block.getFieldValue('SEC'))});\n`;

    gen['forever'] = (block, g) =>
        `while (true) {\n${g.statementToCode(block, 'DO')}  await robot.nextTick();\n}\n`;

    gen['repeat_n'] = (block, g) =>
        `for (let i = 0; i < ${Number(block.getFieldValue('N'))}; i++) {\n${g.statementToCode(block, 'DO')}  await robot.nextTick();\n}\n`;

    const HATS = ['on_start', 'when_sensor'];

    let ws: Blockly.WorkspaceSvg;
    let level_view: ReturnType<typeof ScrollableLevel>;

    onMount(function () {
        ws = Blockly.inject('blocklyDiv', {
            toolbox: {
                kind: 'categoryToolbox',
                contents: [
                    {
                        kind: 'category', name: 'Einfach', colour: '60',
                        contents: [
                            {kind: 'block', type: 'on_start'},
                            {kind: 'block', type: 'motor_turn'},
                            {kind: 'block', type: 'motor_release'},
                            {kind: 'block', type: 'magnet_set'},
                            {kind: 'block', type: 'wait'},
                            {kind: 'block', type: 'forever'},
                            {kind: 'block', type: 'repeat_n'},
                        ],
                    },
                    {
                        kind: 'category', name: 'Fortgeschritten', colour: '260',
                        contents: [
                            {kind: 'block', type: 'motor_spin'},
                            {kind: 'block', type: 'when_sensor'},
                            {kind: 'block', type: 'controls_if'},
                            {kind: 'block', type: 'logic_compare'},
                            {kind: 'block', type: 'math_number'},
                            {kind: 'block', type: 'sensor_value'},
                        ],
                    },
                ],
            },
        })
    })

    function on_click_start() {
        javascriptGenerator.init(ws);
        const code = ws.getTopBlocks(true)
            .filter((b) => HATS.includes(b.type))
            .map((b) => javascriptGenerator.blockToCode(b, true))
            .join('');
        const api = level_view.start();
        new Function('robot', code)(api);
    }

    function on_click_stop() {
        level_view.stop();
    }
</script>

<div class="size-full bg-white-l1">
    <div class="flex direction-horizontal">
        <div style="width: {left_pane_width}px; height: {left_pane_height}px;" id="blocklyDiv"></div>
        <div class="flex items-center justify-start shrink-0 flex-col" style:width="{right_pane_width}px">
            <ScrollableLevel bind:this={level_view} width={scene_preview_width} height={scene_preview_width * 3/4}
                             level={shared_state.levels[level_index]}/>
            <div class="flex flex-row justify-start gap-2 text-onyx-l0" style="width:{scene_preview_width}px">
                <!-- svelte-ignore a11y_consider_explicit_label -->
                <button onclick={on_click_start}>
                    <i class="fa-solid fa-play"></i>
                </button>
                <!-- svelte-ignore a11y_consider_explicit_label -->
                <button onclick={on_click_stop}>
                    <i class="fa-solid fa-stop"></i>
                </button>
                {#if onback}
                    <button class="ml-auto" onclick={() => { level_view.stop(); onback(); }}>Menü</button>
                {/if}
            </div>
        </div>
    </div>
</div>