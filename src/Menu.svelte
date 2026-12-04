<script lang="ts">
    import App from "./App.svelte";
    import {shared_state} from "./lib/global.svelte";

    let level_selector = $state(0);

    const steps = [
        {title: "Bauen", text: "Setze Balken, Gelenke, Motoren und einen Magneten zu einem Roboterarm zusammen."},
        {title: "Programmieren", text: "Ziehe Blöcke zusammen und sage dem Roboter, was er tun soll."},
        {title: "Starten", text: "Bring den Ball ins Ziel, und zwar so schnell du kannst."},
    ];
</script>

{#if level_selector === 0}
    <main class="min-h-full w-full bg-white-l1 text-onyx-l0 flex flex-col items-center gap-12 px-6 py-16">
        <header class="flex flex-col items-center gap-6 text-center">
            <svg viewBox="0 0 220 120" class="w-64" aria-hidden="true">
                <rect x="20" y="104" width="180" height="8" rx="4" fill="hsl(0, 0%, 14%)"/>
                <rect x="70" y="94" width="40" height="10" rx="3" fill="hsl(0, 0%, 10%)"/>
                <rect x="86" y="50" width="8" height="46" rx="3" fill="hsl(0, 0%, 14%)"/>
                <circle cx="90" cy="50" r="9" fill="hsl(0, 0%, 7%)"/>
                <rect x="90" y="43" width="46" height="8" rx="3" fill="hsl(0, 0%, 14%)"/>
                <rect x="134" y="38" width="16" height="18" rx="3" fill="hsl(0, 0%, 0%)"/>
                <circle cx="180" cy="92" r="9" fill="hsl(0, 0%, 0%)"/>
            </svg>
            <h1 class="text-6xl font-bold tracking-tight">Robotio</h1>
            <p class="max-w-xl text-lg">
                Baue einen kleinen Roboter und programmiere ihn mit Blöcken, um einen Ball ins Ziel zu bringen.
            </p>
        </header>

        <section class="grid w-full max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
            {#each steps as step, i}
                <div class="flex flex-col gap-2 rounded-4xl bg-white-l0 p-6 border border-white-l2">
                    <span class="flex size-8 items-center justify-center rounded-full bg-onyx-l1 text-white-l0 text-sm font-bold">{i + 1}</span>
                    <h2 class="text-xl font-bold">{step.title}</h2>
                    <p class="text-sm">{step.text}</p>
                </div>
            {/each}
        </section>

        <section class="flex w-full max-w-3xl flex-col gap-4">
            <h2 class="text-2xl font-bold">Level wählen</h2>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {#each shared_state.levels as level, i}
                    <button
                            class="flex flex-col items-start gap-1 rounded-4xl bg-onyx-l1 p-6 text-left text-white-l0 cursor-pointer transition hover:bg-onyx-l3"
                            onclick={() => level_selector = i + 1}>
                        <span class="text-xl font-bold">Level {i + 1}</span>
                        <span class="text-sm text-white-l3">{level.width} × {level.height}</span>
                    </button>
                {/each}
            </div>
        </section>
    </main>
{:else}
    <App level_index={level_selector - 1} onback={() => level_selector = 0}/>
{/if}