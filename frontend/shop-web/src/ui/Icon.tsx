const paths = {
  brand: "M3 19h18M3 11h18M5 8V5h5v3m4 0V3h5v5M5 16v-2m4 2v-2m7 2v-2m3 2v-2",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  back: "M20 12H5m6-6-6 6 6 6",
  cart: "M5 8h14l2 13H3L5 8Zm4 1V6a3 3 0 1 1 6 0v3",
  person: "M20 21v-2a7 7 0 0 0-7-7h-2a7 7 0 0 0-7 7v2m12-15a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5m-4-9h.01",
  filter: "M4 6h7m4 0h5M4 12h3m4 0h9M4 18h10m4 0h2M11 4v4m-4 2v4m7 2v4",
  close: "m6 6 12 12M6 18 18 6",
  link: "M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2",
  box: "m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 10 9-5M3 8l9 5v8m5-15-9 5",
} as const;

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
