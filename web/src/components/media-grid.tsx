import { smallMediaUrl } from "@/lib/format";

// Twitter-style media grid: 1, 2, 3, or 4 images.
// A single image keeps its natural aspect ratio, like X does, but is capped so
// it can't dwarf the text. Multi-image layouts use cropped grids with a lower
// height cap to keep cards compact.

export function MediaGrid({ urls, isCompact = false }: { urls: string[]; isCompact?: boolean }) {
  const imgs = urls.slice(0, 4);
  const count = imgs.length;
  const frame = `${isCompact ? "mt-2" : "mt-3"} overflow-hidden ${
    isCompact ? "rounded-[9px]" : "rounded-[13px]"
  } border border-line`;
  const img = "block h-full w-full object-cover";
  const multiCap = isCompact ? "max-h-40" : "max-h-60";

  if (count === 1) {
    return (
      <div className={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={smallMediaUrl(imgs[0])}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className={`block h-auto w-full object-cover ${
            isCompact ? "max-h-40" : "max-h-64"
          }`}
        />
      </div>
    );
  }

  if (count === 2) {
    return (
      <div className={`${frame} ${multiCap} grid aspect-[2/1] grid-cols-2 gap-0.5`}>
        {imgs.map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={smallMediaUrl(src)}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className={img}
          />
        ))}
      </div>
    );
  }

  if (count === 3) {
    return (
      <div className={`${frame} ${multiCap} grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-0.5`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={smallMediaUrl(imgs[0])}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className={`${img} row-span-2`}
        />
        {imgs.slice(1).map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={smallMediaUrl(src)}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className={img}
          />
        ))}
      </div>
    );
  }

  // 4 images: 2×2 grid, slightly wide cells to keep the card compact
  return (
    <div className={`${frame} ${multiCap} grid aspect-[3/2] grid-cols-2 gap-0.5`}>
      {imgs.map((src) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={smallMediaUrl(src)}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className={img}
        />
      ))}
    </div>
  );
}
