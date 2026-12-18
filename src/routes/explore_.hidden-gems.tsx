import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Gem, Search } from "lucide-react";
import { HiddenGemList } from "@/components/app/HiddenGemList";
import { Chip, EmptyState, Page, PageHeader, inputCls, pillButton } from "@/components/app/ui";
import { getCity } from "@/data/registry";
import { useRegistry } from "@/lib/hooks";
import { seo } from "@/lib/seo";
import { useApp } from "@/lib/store";
import { matchesPlace } from "@/services/place-search";

export const Route = createFileRoute("/explore_/hidden-gems")({
  head: () => seo("Hidden gems", "Find quieter places in cities you've explored."),
  component: HiddenGems,
});

const initial = { query: "", city: "", category: "", price: "", time: "", saved: false };

function HiddenGems() {
  const { state, isSaved } = useApp();
  useRegistry();
  const [filters, setFilters] = useState(initial);
  const gems = Object.values(state.places).filter((p) => p.tags.includes("Hidden gems"));
  const cities = [...new Set(gems.map((p) => p.cityId))]
    .map((id) => getCity(id))
    .filter((c) => !!c)
    .sort((a, b) => a.name.localeCompare(b.name));
  const categories = [...new Set(gems.map((p) => p.category))].sort();
  const results = gems.filter((p) => {
    if (filters.city && p.cityId !== filters.city) return false;
    if (filters.category && p.category !== filters.category) return false;
    if (filters.saved && !isSaved(p.id)) return false;
    if (filters.price === "free" && p.cost !== 0) return false;
    if (filters.price === "under20" && p.cost > 20) return false;
    if (filters.price === "over20" && p.cost <= 20) return false;
    if (filters.time === "short" && p.duration > 60) return false;
    if (filters.time === "medium" && (p.duration <= 60 || p.duration > 120)) return false;
    if (filters.time === "long" && p.duration <= 120) return false;
    if (!filters.query.trim()) return true;
    const city = getCity(p.cityId);
    return matchesPlace(
      { ...p, description: [p.description, city?.name, city?.country].join(" ") },
      filters.query,
    );
  });
  const active = Object.values(filters).some(Boolean);
  return (
    <Page wide>
      <PageHeader
        title="Hidden gems"
        subtitle="Quieter spots from cities you’ve explored"
        backTo="/explore"
      />
      {!gems.length ? (
        <EmptyState
          icon={<Gem />}
          title="No hidden gems yet"
          body="Explore a city to discover its hidden gems."
        >
          <Link to="/explore" className={pillButton()}>
            Explore cities
          </Link>
        </EmptyState>
      ) : (
        <>
          <section aria-label="Filter hidden gems" className="mb-5 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
              <input
                className={inputCls + " pl-12"}
                type="search"
                placeholder="Search places, neighborhoods or cities…"
                aria-label="Search hidden gems"
                value={filters.query}
                onChange={(e) => setFilters({ ...filters, query: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <select
                aria-label="City"
                className={inputCls + " min-w-0"}
                value={filters.city}
                onChange={(e) => setFilters({ ...filters, city: e.target.value })}
              >
                <option value="">All cities</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.country}
                  </option>
                ))}
              </select>
              <select
                aria-label="Category"
                className={inputCls + " min-w-0"}
                value={filters.category}
                onChange={(e) => setFilters({ ...filters, category: e.target.value })}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                aria-label="Price per person"
                className={inputCls + " min-w-0"}
                value={filters.price}
                onChange={(e) => setFilters({ ...filters, price: e.target.value })}
              >
                <option value="">All prices</option>
                <option value="free">Free</option>
                <option value="under20">$20 or less</option>
                <option value="over20">Over $20</option>
              </select>
              <select
                aria-label="Visit length"
                className={inputCls + " min-w-0"}
                value={filters.time}
                onChange={(e) => setFilters({ ...filters, time: e.target.value })}
              >
                <option value="">Any duration</option>
                <option value="short">Up to 1 hour</option>
                <option value="medium">Over 1 to 2 hours</option>
                <option value="long">Over 2 hours</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Chip
                selected={filters.saved}
                onClick={() => setFilters({ ...filters, saved: !filters.saved })}
              >
                Saved only
              </Chip>
              {active && (
                <button
                  className="text-sm font-bold text-primary underline"
                  onClick={() => setFilters(initial)}
                >
                  Clear filters
                </button>
              )}
              <p className="ml-auto text-sm font-semibold text-muted-foreground" role="status">
                {results.length} of {gems.length} places
              </p>
            </div>
          </section>
          {results.length ? (
            <HiddenGemList places={results} />
          ) : (
            <EmptyState
              icon={<Gem />}
              title="No matching gems"
              body="Try another search or clear your filters to see all places."
            />
          )}
        </>
      )}
    </Page>
  );
}
