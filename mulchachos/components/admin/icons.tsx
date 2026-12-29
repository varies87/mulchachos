const P: Record<string, string> = {
  today: "M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z",
  requests: "M4 13.5 6.5 5h11L20 13.5V19H4zM4 13.5h4.5a3.5 3.5 0 0 0 7 0H20",
  followups: "M5 5h14v10.5H10.5L6.5 19v-3.5H5z",
  spring: "M12 20v-8M12 12c0-4 2.5-6.5 7-6.5 0 4.5-2.5 6.5-7 6.5zM12 14.5c0-3-2-5-6-5 0 3.500 2 5 6 5z",
  quotes: "M7 4h7l4 4v12H7zM14 4v4h4M10 12.5h5M10 16h5",
  schedule: "M5 6.500h14V20H5zM5 10.500h14M9 4v4M15 4v4",
  clients: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.500 19c0-3 2.400-5 5.500-5s5.500 2 5.500 5M16 11a2.500 2.500 0 1 0-1-4.800M17 14.200c2 .5 3.500 2.300 3.500 4.800",
  money: "M4 7h16v10H4zM12 14.300a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600M7 12h.01M17 12h.01",
  tools: "M6 4h12v16H6zM9 8h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01",
  pricing: "M12 4h7v7l-8.500 8.500-7-7zM15.500 7.500h.01",
  photos: "M4 6h16v13H4zM4 16l4.500-4.500 4 4 2.500-2.500 5 5M15.500 9.500h.01",
  reviews: "m12 4.500 2.300 4.800 5.200.7-3.800 3.600.9 5.200-4.600-2.500-4.600 2.500.9-5.200L4.500 10l5.200-.7z",
};

export default function Icon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={P[name]} />
    </svg>
  );
}
