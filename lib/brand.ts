/** Product name in one place so the brand can be changed before launch. */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_CORTEX_BRAND ?? "Cortex",
  tagline: "Your second brain, alive in 3D.",
  /** Source repository, linked from the browser edition. */
  repo: process.env.NEXT_PUBLIC_CORTEX_REPO ?? "https://github.com/LalithGoud225/cortex",
};
