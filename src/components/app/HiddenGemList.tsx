import { useState } from "react";
import { MapPin } from "lucide-react";
import { getCity } from "@/data/registry";
import { useApp } from "@/lib/store";
import type { Place } from "@/lib/types";
import { PlaceRow, SaveHeart } from "./cards";
import { PlaceDetails } from "./PlaceSheet";
import { Modal, pillButton } from "./ui";

export function HiddenGemList({ places }: { places: Place[] }) {
  const { today } = useApp();
  const [selected, setSelected] = useState<Place | null>(null);
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2">
        {places.map((p) => (
          <li key={p.id} className="relative min-w-0">
            <PlaceRow
              place={p}
              badge={
                <span>{[getCity(p.cityId)?.name, p.category].filter(Boolean).join(" · ")}</span>
              }
              right={
                <>
                  <button
                    type="button"
                    aria-label={`View ${p.name}`}
                    aria-haspopup="dialog"
                    className="absolute inset-0 rounded-3xl hover:ring-1 hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setSelected(p)}
                  />
                  <SaveHeart
                    refId={p.id}
                    kind={p.category === "Food" ? "restaurant" : "attraction"}
                    className="relative bg-secondary"
                  />
                </>
              }
            />
          </li>
        ))}
      </ul>
      {selected && (
        <Modal open title={selected.name} onClose={() => setSelected(null)}>
          <PlaceDetails place={selected} date={selected.eventDate ?? today} />
          <div className="mt-4 flex items-center gap-3">
            <a
              className={pillButton({ className: "flex-1" })}
              href={`https://www.google.com/maps/search/?api=1&query=${selected.lat},${selected.lng}`}
              target="_blank"
              rel="noreferrer"
            >
              <MapPin className="size-4" />
              View on map
            </a>
            <SaveHeart
              refId={selected.id}
              kind={selected.category === "Food" ? "restaurant" : "attraction"}
              className="bg-secondary"
            />
          </div>
        </Modal>
      )}
    </>
  );
}
