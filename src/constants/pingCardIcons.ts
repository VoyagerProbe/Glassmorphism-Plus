// Fixed 16-unit geometry for Iconify. No network lookup or task-supplied SVG.
function glyph(path: string) {
  return {
    width: 16,
    height: 16,
    body: `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>`,
  }
}

function toolbarGlyph(body: string, stroke = 1.85) {
  return {
    width: 24,
    height: 24,
    body: `<g fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`,
  }
}

export const pingCardIcons = {
  refresh: glyph('M13.6 6A5.8 5.8 0 1 0 13.5 10M13.6 2.4V6H10'),
  // Square, independent of the stretched event-bar SVG.
  barOutage: {
    width: 10,
    height: 10,
    body: '<path d="M2 2L8 8M8 2L2 8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>',
  },
  // Same four squares, table and magnifier, built from local SVG primitives.
  grid: toolbarGlyph('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>', 2),
  table: toolbarGlyph('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M10 3V21M3 10H21"/>', 2),
  search: toolbarGlyph('<circle cx="10" cy="10" r="7"/><path d="M15 15L21 21"/>', 2),
  timeline: toolbarGlyph('<path d="M2.5 10.5H6L9 4.5l4 10 3.2-7 2.1 3h3.2"/><path d="M3 19h3.2m4.2 0h3.2m4.2 0H21" stroke-width="2.2"/>'),
  events: toolbarGlyph('<path d="M9 5.5h12M9 12h12M9 18.5h8.5"/><path stroke="none" fill="currentColor" d="M4.3 3.25 6.55 5.5 4.3 7.75 2.05 5.5ZM4.3 9.75 6.55 12 4.3 14.25 2.05 12ZM4.3 16.25 6.55 18.5 4.3 20.75 2.05 18.5Z"/>'),
  clock: glyph('M14.5 8a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M8 4v4l3 1.7'),
  chart: glyph('M1.5 2v11.5h13M4 9l3.2-4 3 2L14 3'),
  close: glyph('M3.7 3.7l8.6 8.6m0-8.6-8.6 8.6'),
  previous: glyph('M10 3 5 8l5 5'),
  next: glyph('M6 3l5 5-5 5'),
  info: glyph('M14.5 8a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M8 4.8v.2M7.2 7.6H8v3.7h.8'),
}
