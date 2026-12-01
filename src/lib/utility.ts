export function css_color(name: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function clamp(min: number, max: number, value: number) {
    return Math.max(min, Math.min(max, value));
}