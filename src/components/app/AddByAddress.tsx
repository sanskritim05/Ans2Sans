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
    categories.find((c) => c === initialCategory) ?? "Shopping",
  );
  const [address, setAddress] = useState(initialAddress ?? (isAddress ? query : ""));
  const [manual, setManual] = useState(false);
  const label = name.trim() || address.trim();
  const choose = (hit: Pick<Venue, "city" | "countryCode" | "lat" | "lng">) => {
    if (!address.trim()) return;
    onChoose({
      ...hit,
      address: address.trim(),
      name: label,
      category,
      kind: category,
      id:
        "address-" +
        encodeURIComponent(
          [normalizeName(hit.city), normalizeName(address), normalizeName(label)].join("|"),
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
          if (!address.trim()) return;
          setManual(false);
          if (address.trim() === submitted) void matches.refetch();
          else setSubmitted(address.trim());
        }}
      >
        <Field label="Place name" hint="Optional. Leave blank to use the address as the name.">
          <input
            className={inputCls}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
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
            required
            className={inputCls}
            value={address}
            placeholder="Street number, street, city and postal code"
            maxLength={200}
            onChange={(e) => {
              setAddress(e.target.value);
              setSubmitted("");
            }}
          />
        </Field>
        <button
          className={pillButton({ size: "sm" })}
          disabled={matches.isFetching || busy || !address.trim()}
        >
          {matches.isFetching ? "Searching…" : "Find address"}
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
        <AddressPin
          city={city}
          action={action}
          disabled={busy || !address.trim()}
          onChoose={choose}
        />
      )}
      {!manual && submitted && !matches.isFetching && (
        <div aria-live="polite" className="mt-3 space-y-2">
          {matches.isError ? (
            <p>Address search is unavailable. Try again or drop a pin.</p>
          ) : !matches.data?.length ? (
            <p>
              No matching street number found. Check the street, city and postal code, or drop a
              pin.
            </p>
          ) : (
            <>
              <p>
                Choose a map point for directions. Your address will stay as entered.{" "}
                <a
                  className="underline"
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                >
                  © OpenStreetMap contributors
                </a>
              </p>
              {matches.data.map((hit) => (
                <div key={hit.id} className="rounded-xl bg-card p-3">
                  <p className="mb-2">{hit.address}</p>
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
