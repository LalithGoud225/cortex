import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cortex — your second brain",
    short_name: "Cortex",
    description: "Your knowledge as a living 3D brain.",
    start_url: "/",
    display: "standalone",
    background_color: "#05060d",
    theme_color: "#05060d",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
    share_target: {
      action: "/",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  } as MetadataRoute.Manifest;
}
