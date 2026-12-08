const ICON: Record<string, string> = {
  home: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
  farms: '<path d="M12 21c0-5 .4-8 1-11"/><path d="M13 10C11 6 7 5 4 6c3 .3 5 2 6 4"/><path d="M13 10c2-4 6-5 9-3-3 0-6 1-7 4"/><path d="M13 10c-1-4 0-7 2-8 .3 3 0 5-1 8"/><path d="M8 21h8"/>',
  pay: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><path d="M7 15h4"/>',
  buyers: '<path d="M2 7h11v9H2z"/><path d="M13 10h5l3 3v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  back: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  sum: '<path d="M7 4h10M7 20h10M7 4l6 8-6 8"/>',
  market: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="8" cy="8" r="1.4"/>',
  map: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/>',
  harvest: '<circle cx="9" cy="14" r="5"/><circle cx="16.5" cy="11" r="4"/><path d="M12 6c0-2 1-3 3-3"/>',
  truck: '<path d="M2 7h11v9H2z"/><path d="M13 10h5l3 3v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  workers: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6"/><path d="M16 5a3.5 3.5 0 0 1 0 6.5"/><path d="M18 14c2 .8 3.2 2.8 3.5 6"/>',
  charts: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M3 20h18"/>',
  bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 20h18"/>',
  file: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 16h5"/>',
  stock: '<path d="M3 8 12 3l9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16v4M17 18h4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 7.5v.5"/>',
  wallet: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 7V6a2 2 0 0 1 2-2h10"/><path d="M15.5 13.5h1.5"/>',
  sms: '<path d="M4 5h16v11H9l-5 4z"/>',
  whatsapp: '<path d="M12 3C7 3 3 6.8 3 11.2c0 1.6.5 3.1 1.3 4.4L3 21l5.6-1.4C9.8 20.2 10.9 20.5 12 20.5c5 0 9-3.8 9-8.3S17 3 12 3z"/>',
  check: '<path d="M5 13l4 4L19 7"/>',
  out: '<path d="M10 4H5v16h5"/><path d="m14 8 4 4-4 4"/><path d="M18 12H9"/>',
};

export function Ic({ name }: { name: string }) {
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICON[name] || "" }}
    />
  );
}

export const THEMES = ["cream", "forest", "forest-multi", "emerald", "coconut", "midnight-mint", "lime", "night", "ocean", "terracotta", "sand", "plum"];

export const LOGOS = [
  "classic", "whole-coconut", "palm-field", "harvest-bunch", "lease-tree-tag", "truck-nuts", "climber-tree",
  "palm-arc", "frond-swoosh", "grove-dots", "lease-link", "sun-canopy", "drop-leaf",
];

const LOGO_SRC: Record<string, string> = {
  classic: "/media/coco-logo.jpg",
  "whole-coconut": "/media/logo-whole-coconut.jpg",
  "palm-field": "/media/logo-palm-field.jpg",
  "harvest-bunch": "/media/logo-harvest-bunch.jpg",
  "lease-tree-tag": "/media/logo-lease-tree-tag.jpg",
  "truck-nuts": "/media/logo-truck-nuts.jpg",
  "climber-tree": "/media/logo-climber-tree.jpg",
  "palm-arc": "/media/logo-palm-arc.svg",
  "frond-swoosh": "/media/logo-frond-swoosh.svg",
  "grove-dots": "/media/logo-grove-dots.svg",
  "lease-link": "/media/logo-lease-link.svg",
  "sun-canopy": "/media/logo-sun-canopy.svg",
  "drop-leaf": "/media/logo-drop-leaf.svg",
};

export function logoSrc(logo: string) {
  return LOGO_SRC[logo] || LOGO_SRC.classic;
}

export function groveSrc(look: string) {
  return look === "sketch" ? "/media/sketch-grove-wide.jpg" : "/media/photo-grove-wide.jpg";
}

export function truckSrc(look: string) {
  return look === "sketch" ? "/media/sketch-truck.jpg" : "/media/photo-truck.jpg";
}
