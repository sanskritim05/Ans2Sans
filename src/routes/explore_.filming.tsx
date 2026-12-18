import { createFileRoute } from "@tanstack/react-router";
import { FilmingSearch } from "@/components/app/FilmingBoard";
import { Page, PageHeader } from "@/components/app/ui";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/explore_/filming")({
  head: () => seo("Filming locations", "Visit real places from your favorite movies and TV shows."),
  component: Filming,
});

function Filming() {
  return (
    <Page wide>
      <PageHeader
        title="Movie & TV filming locations"
        subtitle="Search a title and choose a stop for your trip."
        backTo="/explore"
      />
      <FilmingSearch />
    </Page>
  );
}
