const P: Record<string, string> = {
  inbox: "M4 13l2-7h12l2 7v6H4zM4 13h5l1 2h4l1-2h5",
  folder: "M3 6h7l2 2h9v11H3z",
  doc: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  plus: "M12 5v14M5 12h14",
  chev: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  warn: "M12 4l9 16H3zM12 10v4M12 17.5v.01",
  check: "M5 12.5l4.5 4.5L19 7.5",
  circlecheck: "M12 21a9 9 0 100-18 9 9 0 000 18zM8 12.5l3 3 5-6",
  upload: "M12 16V5m0 0L8 9m4-4l4 4M5 19h14",
  filter: "M4 6h16M7 12h10M10 18h4",
  search: "M11 18a7 7 0 110-14 7 7 0 010 14zM20 20l-4-4",
  download: "M12 4v11m0 0l-4-4m4 4l4-4M5 20h14",
  zoomin: "M11 18a7 7 0 110-14 7 7 0 010 14zM20 20l-4-4M11 8v6M8 11h6",
  zoomout: "M11 18a7 7 0 110-14 7 7 0 010 14zM20 20l-4-4M8 11h6",
  full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  gear: "M12 15a3 3 0 100-6 3 3 0 000 6zM19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 00-2-1.2L14 3h-4l-.6 2.6a7 7 0 00-2 1.2l-2.3-.9-2 3.4 2 1.5A7 7 0 005 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-.9a7 7 0 002 1.2L10 21h4l.6-2.6a7 7 0 002-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z",
  settings: "M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M10 15v6",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  clock: "M12 8v4l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  shield: "M12 3 3 6v6c0 5 9 9 9 9s9-4 9-9V6zm-4 9 3 3 5-6",
  spark: "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M18 6 6 18",
  archive: "M3 4h18v5H3z M5 9v11h14V9M9 13h6",
  refresh: "M20 6v6h-6M20 11a8 8 0 10-2 6",
};
export default function Icon({ n }: { n: keyof typeof P | string }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={P[n] ?? P.doc} />
    </svg>
  );
}
