import { MovablePhoto } from "./MovablePhoto";
import { SheetPiece } from "./SheetPiece";
import { sheetUrl, type Clipping } from "@/lib/book-clippings";
import { getPlace } from "@/data/registry";
import type { BookDesign, Photo } from "@/lib/types";
import "./book-art.css";

type Frame = BookDesign["frame"];
const backgrounds: Partial<Record<Frame, number>> = { garden: 33, cab: 34, liberty: 35 };
const accents: Partial<Record<Frame, Clipping[]>> = {
  archive: ["Garden path"],
  honey: ["Memories heading"],
  soda: ["Red star"],
  citrus: ["Pink butterfly paper", "Love note"],
  coast: ["Koi pond", "Painted sea"],
  cosmos: ["Moonlit clouds", "Galaxy", "Golden river"],
  pond: ["Painted bridge", "Lily pads"],
  broadway: ["Manhattan", "Metro card"],
};
const usesCamera = (frame: Frame) => ["blue", "noir", "cocoa", "soda", "honey"].includes(frame);
export function PaperArt({ frame }: { frame: Frame }) {
  return (
    <span className="book-paper">
      {backgrounds[frame] && (
        <img alt="" className="sheet-back" src={sheetUrl(backgrounds[frame])} />
      )}
      {accents[frame]?.map((name, i) => (
        <MovablePhoto
          as="span"
          key={name}
          photoId={"@" + frame + "-" + name}
          aria-label={name}
          className={`paper-accent accent-${i}`}
        >
          <SheetPiece name={name} className="block w-full aspect-square" />
        </MovablePhoto>
      ))}
      {frame === "soda" && (
        <MovablePhoto as="span" photoId="@soda record" className="soda-record">
          <img src="/scrapbook/13.png" alt="" />
        </MovablePhoto>
      )}
      {(frame === "vinyl" || frame === "merlot") && (
        <MovablePhoto as="span" photoId="@record" className="book-vinyl">
          <img className="w-full" alt="" src="/scrapbook/13.png" />
        </MovablePhoto>
      )}
      {frame === "checkers" && (
        <MovablePhoto as="span" photoId="@playing card" className="book-ace">
          A<br />♥
        </MovablePhoto>
      )}
      {frame === "noir" && (
        <MovablePhoto as="span" photoId="@stars" className="book-stars">
          ✦ ✧ ✦
        </MovablePhoto>
      )}
    </span>
  );
}

export function TemplatePreview({ design }: { design: BookDesign }) {
  return (
    <span className="book-preview" data-frame={design.frame} aria-hidden="true">
      <PaperArt frame={design.frame} />
      <span className="mini-photo" />
      {usesCamera(design.frame) ? (
        <img
          alt=""
          src="/scrapbook/12.png"
          className="absolute w-[62%] bottom-[-4%] right-0 rotate-6"
        />
      ) : (
        <span className="mini-photo" />
      )}
      {design.pieces[1]?.clipping ? (
        <SheetPiece
          name={design.pieces[1].clipping}
          className="absolute right-1 top-1 w-[35%] aspect-square rotate-6 drop-shadow-sm"
        />
      ) : (
        design.pieces[1] && (
          <img className="absolute right-1 top-1 w-[32%]" alt="" src={design.pieces[1].src} />
        )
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
  const camera = usesCamera(frame) && index === 0;
  const film = frame === "film" || frame === "broadway" || (usesCamera(frame) && index % 2 === 1);
  const name = getPlace(photo.placeId)?.name;
  const shot = <img className="memory-shot" src={photo.src} alt={name ?? caption} />;
  return (
    <MovablePhoto
      photoId={photo.id}
      aria-label={caption || name || String(index + 1)}
      className="memory-print"
      data-mount={camera ? "camera" : film ? "film" : "instant"}
    >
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
    </MovablePhoto>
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
  if ((frame === "film" || frame === "broadway") && prints.length > 1) {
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
