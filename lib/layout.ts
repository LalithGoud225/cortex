/**
 * Brain geometry. Regions ("lobes") are anchored to fixed slots on a
 * brain-shaped ellipsoid so the knowledge graph reads as a brain rather than
 * a hairball. Coordinates: +x right hemisphere, +y up, +z front.
 */
export const BRAIN_RADII = { x: 150, y: 115, z: 185 } as const;

export const LOBE_SLOTS: Array<{ name: string; pos: [number, number, number] }> = [
  { name: "Left frontal", pos: [-70, 45, 105] },
  { name: "Right frontal", pos: [70, 45, 105] },
  { name: "Left parietal", pos: [-75, 70, -25] },
  { name: "Right parietal", pos: [75, 70, -25] },
  { name: "Left temporal", pos: [-110, -35, 25] },
  { name: "Right temporal", pos: [110, -35, 25] },
  { name: "Occipital", pos: [0, 20, -135] },
  { name: "Cerebellum", pos: [0, -75, -95] },
  { name: "Prefrontal", pos: [0, 15, 150] },
  { name: "Crown", pos: [0, 95, 30] },
  { name: "Left deep", pos: [-40, -10, -50] },
  { name: "Right deep", pos: [40, -10, -50] },
];

export const REGION_PALETTE = [
  "#ff9f43", // amber
  "#7c9cff", // periwinkle
  "#2ee6a6", // mint
  "#ff5fa2", // pink
  "#ffd84d", // yellow
  "#b48cff", // violet
  "#4dd8ff", // cyan
  "#ff6b6b", // coral
  "#a6e22e", // lime
  "#f8a5c2", // rose
  "#70a1ff", // blue
  "#eccc68", // sand
];

export function slotFor(index: number): [number, number, number] {
  if (index < LOBE_SLOTS.length) return LOBE_SLOTS[index].pos;
  // Beyond the named slots, spiral points over the ellipsoid surface (scaled in).
  const golden = Math.PI * (3 - Math.sqrt(5));
  const i = index - LOBE_SLOTS.length;
  const y = 1 - ((i * 7 + 3) % 20) / 10;
  const r = Math.sqrt(1 - y * y);
  const theta = golden * (i + 1) * 5;
  return [
    Math.round(Math.cos(theta) * r * BRAIN_RADII.x * 0.7),
    Math.round(y * BRAIN_RADII.y * 0.7),
    Math.round(Math.sin(theta) * r * BRAIN_RADII.z * 0.7),
  ];
}

export function colorFor(index: number): string {
  return REGION_PALETTE[index % REGION_PALETTE.length];
}

/** Is a point inside the brain ellipsoid (scaled by k)? Returns the ellipsoid "radius" of the point. */
export function ellipsoidRadius(x: number, y: number, z: number): number {
  return Math.sqrt((x / BRAIN_RADII.x) ** 2 + (y / BRAIN_RADII.y) ** 2 + (z / BRAIN_RADII.z) ** 2);
}
