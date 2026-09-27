import { createFileRoute } from "@tanstack/react-router";
import BeatRoomApp from "@/components/beatroom/BeatRoomApp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Beat Room — Beat the distance" },
      { name: "description", content: "Beat Room: il social network per sessioni di freestyle rap a distanza." },
      { property: "og:title", content: "Beat Room — Beat the distance" },
      { property: "og:description", content: "Il social network per sessioni di freestyle rap a distanza." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BeatRoomApp,
});
