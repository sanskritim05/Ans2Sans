import { getPlace } from "@/data/registry";
import type { BookDesign, Photo } from "@/lib/types";
import "./book-art.css";

type Frame = BookDesign["frame"];
export function PaperArt({ frame }: { frame: Frame }) {
  return (
    <span className="book-paper" aria-hidden="true">
      {(frame === "vinyl" || frame === "merlot") && (
        <img className="book-vinyl" alt="" src="/scrapbook/13.png" />
      )}
      {frame === "checkers" && (
        <span className="book-ace">
          A<br />♥
        </span>
      )}
      {frame === "noir" && <span className="book-stars">✦ ✧ ✦</span>}
    </span>
  );
}

export function TemplatePreview({ design }: { design: BookDesign }) {
  return (
    <span className="book-preview" data-frame={design.frame} aria-hidden="true">
      <PaperArt frame={design.frame} />
      <span className="mini-photo" />
      {["blue", "cocoa", "noir"].includes(design.frame) ? (
        <img
          alt=""
          src="/scrapbook/12.png"
          className="absolute w-[62%] bottom-[-4%] right-0 rotate-6"
        />
      ) : (
        <span className="mini-photo" />
      )}
      {design.pieces[1] && (
        <img className="absolute right-1 top-1 w-[32%]" alt="" src={design.pieces[1].src} />
      )}
    </span>
  );
}

type PhotoProps = {
  photo: Photo;
  caption: string;
  by?: string | undefined;
  frame: Frame;
  index: number;
};
export function MemoryPhoto({ photo, caption, by, frame, index }: PhotoProps) {
  const camera = (frame === "blue" || frame === "noir" || frame === "cocoa") && index === 0;
  const film =
    frame === "film" ||
    ((frame === "blue" || frame === "noir" || frame === "cocoa") && index % 2 === 1);
  const name = getPlace(photo.placeId)?.name;
  const shot = <img className="memory-shot" src={photo.src} alt={name ?? caption} />;
  return (
    <figure className="memory-print" data-mount={camera ? "camera" : film ? "film" : "instant"}>
      {camera ? (
        <div className="camera-body">
          <img src="/scrapbook/12.png" className="camera-shell" alt="" />
          {shot}
        </div>
      ) : (
        shot
      )}
      <figcaption>
        <span>{caption || name}</span>
        {(by || (name && caption && name !== caption)) && (
          <small>{[name !== caption && name, by && "by " + by].filter(Boolean).join(" · ")}</small>
        )}
      </figcaption>
    </figure>
  );
}

export function TemplatePhotos({
  photos,
  frame,
  caption,
  by,
}: {
  photos: Photo[];
  frame: Frame;
  caption: (p: Photo) => string;
  by: ((p: Photo) => string | undefined) | undefined;
}) {
  const prints = photos.map((p, i) => (
    <MemoryPhoto key={p.id} frame={frame} index={i} photo={p} caption={caption(p)} by={by?.(p)} />
  ));
  if (frame === "film" && prints.length > 1) {
    return (
      <div className="negative-strips">
        <div>{prints.slice(0, 2)}</div>
        {prints.length > 2 && <div>{prints.slice(2)}</div>}
      </div>
    );
  }
  return (
    <div className="memory-spread" data-count={photos.length}>
      {prints}
    </div>
  );
}
