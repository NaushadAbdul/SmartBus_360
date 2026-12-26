import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Amrita Sai — Smart Attendance & Bus Tracker",
    short_name: "Amrita Sai",
    description:
      "Amrita Sai smart college barcode attendance, live digital registers, and real-time campus bus GPS tracking.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b192c",
    theme_color: "#0b192c",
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
