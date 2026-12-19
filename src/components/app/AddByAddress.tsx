import { AddressPin } from "./AddressPin";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Category, City } from "@/lib/types";
import { findAddresses, normalizeName, type Venue } from "@/services/place-search";
import { Field, inputCls, pillButton } from "./ui";

const categories: Category[] = [
  "Shopping",
  "Food",
  "Landmark",
  "Museum",
  "Entertainment",
  "Nature",
  "Beach",
  "Adventure",
  "Neighborhood",
];

export function AddByAddress({
  query,
  initialAddress,
  initialCategory,
  city,
  onChoose,
  busy = false,
  action = "Add to trip",
}: {
  query: string;
  initialAddress?: string | undefined;
  initialCategory?: string | undefined;
  city?: City | undefined;
  onChoose: (v: Venue) => void;
  busy?: boolean;
  action?: string;
}) {
  const isAddress = !initialAddress && /^\d+[-–—\w]*\s+/.test(query);
  const [name, setName] = useState(isAddress ? "" : query);
  const [category, setCategory] = useState<Category>(
    categories.find((c) => c === initialCategory) ??
      (/\b(shop|store|boutique)\b/i.test(query) ? "Shopping" : "Landmark"),
  );
  const [address, setAddress] = useState(initialAddress ?? (isAddress ? query : ""));
  const [manual, setManual] = useState(false);
  const searchText = address.trim() || name.trim();
  const label = name.trim() || address.trim();
  const choose = (
    hit: Pick<Venue, "city" | "countryCode" | "lat" | "lng"> & { address?: string; name?: string },
  ) => {
    if (!searchText) return;
    onChoose({
      ...hit,
      address: address.trim() || hit.address || label,
      name: !address.trim() && hit.name ? hit.name : label,
      category,
      kind: category,
      id:
        "address-" +
        encodeURIComponent(
          [normalizeName(hit.city), normalizeName(searchText), normalizeName(label)].join("|"),
        ),
    });
  };
  const [submitted, setSubmitted] = useState("");
  const matches = useQuery({
    queryKey: ["address", submitted, city?.lat, city?.lng],
    enabled: !!submitted,
    queryFn: ({ signal }) => findAddresses(submitted, signal, city),
    staleTime: 15 * 60_000,
    retry: false,
  });
  return (
    <details
      open={initialAddress ? true : undefined}
      className="my-3 rounded-2xl bg-secondary px-4 py-3 text-sm"
    >
      <summary className="cursor-pointer font-bold text-primary">Add by address</summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!searchText) return;
          setManual(false);
          if (searchText === submitted) void matches.refetch();
          else setSubmitted(searchText);
        }}
      >
        <Field
          label="Place name"
          hint="Enter a place like Roosevelt Island, or leave this blank to use the street address."
        >
          <input
            className={inputCls}
            maxLength={120}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!address.trim()) setSubmitted("");
            }}
          />
        </Field>
        <Field label="Category">
          <select
            className={inputCls}
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label={city ? `Street address near ${city.name}` : "Street address and city"}>
          <input
            className={inputCls}
            value={address}
            placeholder="Optional when searching by place name"
            maxLength={200}
            onChange={(e) => {
              setAddress(e.target.value);
              setSubmitted("");
            }}
          />
        </Field>
        <button
          className={pillButton({ size: "sm" })}
          disabled={matches.isFetching || busy || !searchText}
        >
          {matches.isFetching ? "Searching…" : address.trim() ? "Find address" : "Find place"}
        </button>
        <button
          type="button"
          className="ml-3 py-2 font-bold text-primary underline"
          aria-expanded={manual}
          onClick={() => setManual(!manual)}
        >
          {manual ? "Hide map" : "Drop a pin"}
        </button>
      </form>
      {manual && (
        <AddressPin city={city} action={action} disabled={busy || !searchText} onChoose={choose} />
      )}
      {!manual && submitted && !matches.isFetching && (
        <div aria-live="polite" className="mt-3 space-y-2">
          {matches.isError ? (
            <p>We couldn’t reach the map services. Try again or drop a pin.</p>
          ) : !matches.data?.length && !/^\d/.test(submitted) ? (
            <p>No matching place found. Try adding the city or drop a pin.</p>
          ) : !matches.data?.length ? (
            <p>
              No matching street number found. Check the street, city and postal code, or drop a
              pin.
            </p>
          ) : (
            <>
              <p>
                Choose the right location for directions.{" "}
                <a
                  className="underline"
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                >
                  © OpenStreetMap contributors
                </a>{" "}
                ·{" "}
                <a
                  className="underline"
                  href="https://geosearch.planninglabs.nyc/attribution"
                  target="_blank"
                  rel="noreferrer"
                >
                  NYC GeoSearch
                </a>
              </p>
              {matches.data.map((hit) => (
                <div key={hit.id} className="rounded-xl bg-card p-3">
                  <p className="mb-2">
                    {"name" in hit && !hit.address.startsWith(String(hit.name))
                      ? String(hit.name) + " · "
                      : ""}
                    {hit.address}
                  </p>
                  <a
                    className="mr-3 inline-block py-2 font-bold text-primary underline"
                    href={`https://www.openstreetmap.org/?mlat=${hit.lat}&mlon=${hit.lng}#map=19/${hit.lat}/${hit.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View map
                  </a>
                  <button
                    type="button"
                    className={pillButton({ size: "sm" })}
                    disabled={busy}
                    onClick={() => choose(hit)}
                  >
                    {action}
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </details>
  );
}
