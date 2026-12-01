import { createFileRoute } from "@tanstack/react-router";
import BeatRoomApp from "@/components/beatroom/BeatRoomApp";

// Shared profile link: the app opens and, once signed in, shows this profile (see profile-link.ts).
export const Route = createFileRoute("/u/$username")({
  head: ({ params }) => ({
    meta: [
      { title: `@${params.username} on Beat Room` },
      { name: "description", content: `Open @${params.username}'s profile on Beat Room, the social network for remote freestyle rap sessions.` },
      { property: "og:title", content: `@${params.username} on Beat Room` },
      { property: "og:description", content: `Freestyle with @${params.username} on Beat Room.` },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BeatRoomApp,
});
