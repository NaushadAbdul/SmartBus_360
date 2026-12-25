import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CampusScan 360 — Smart Attendance & Bus Tracker",
    short_name: "CampusScan 360",
    description:
      "Smart college barcode attendance, live digital registers, and real-time campus bus GPS tracking.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b192c",
    theme_color: "#0b192c",
    orientation: "portrait",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
