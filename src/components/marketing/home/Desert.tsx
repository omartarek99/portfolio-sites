/**
 * The "Purple Desert" backdrop of the hero and the closing scene: a short looping video (from
 * getlayers.ai, re-encoded in public/home) over its own still, so nothing flashes while it loads.
 * Light mode brightens it and lays a pale wash on top (--vz-d-* in globals.css). Under reduced
 * motion the video is hidden and only the still shows.
 */
export function Desert() {
  return (
    <div className="vz-desert absolute inset-0 bg-[url(/home/desert.webp)] bg-cover bg-center">
      <video
        className="vz-desert-video size-full object-cover"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        poster="/home/desert.webp"
        aria-hidden="true"
        tabIndex={-1}
      >
        <source src="/home/desert.webm" type="video/webm" />
        <source src="/home/desert.mp4" type="video/mp4" />
      </video>
      <div className="vz-desert-wash absolute inset-0" />
    </div>
  )
}
