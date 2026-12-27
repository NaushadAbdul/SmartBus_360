import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SMARTBUS-360 — Smart Bus & Attendance",
    short_name: "SMARTBUS-360",
    description:
      "SMARTBUS-360 for Amrita Sai — barcode attendance, live digital registers, and real-time campus bus GPS tracking.",
    start_url: "/",
    display: "standalone",
    background_color: "#12332b",
    theme_color: "#173f35",
    orientation: "portrait",
    icons: [
      {
        src: "/amrita-sai-logo.png",
        sizes: "256x256",
        type: "image/png",
      },
    ],
  };
}
