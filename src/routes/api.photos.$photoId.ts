import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/photos/$photoId")({
  server: {
    handlers: {
      GET: async ({ params }) => (await import("@/server/photos")).readPhoto(params.photoId),
    },
  },
});
