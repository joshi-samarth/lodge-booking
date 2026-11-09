// Tailwind v4 does not de-duplicate conflicting utilities: when a component's default
// classes (e.g. `bg-white`) and a caller's override (e.g. `bg-[#1F3442]`) both reach the
// DOM, whichever is later in the generated stylesheet wins — usually the default.
// `withOverrides` drops default color classes that the caller overrides (same variant
// prefix + same property), so overrides always work.

const COLOR_VALUE =
  /^(\[(#|rgb|hsl|var)|white$|black$|transparent$|current$|ivory|navy|sand|slate|copper|charcoal|forest|gold|foreground|background|primary|secondary|muted|accent|destructive|surface|popover|border|status-|rose-|red-|amber-|green-|emerald-|blue-|sky-|gray-|zinc-|stone-)/;

const NON_BG = /^(none|gradient|linear|radial|conic|cover|contain|center|top|bottom|left|right|fixed|local|scroll|no-repeat|repeat|clip|origin|blend|size)/;

function colorGroup(token) {
  const i = token.lastIndexOf(':');
  const prefix = i === -1 ? '' : token.slice(0, i + 1);
  const util = i === -1 ? token : token.slice(i + 1);
  const m = util.match(/^-?(bg|text|border|placeholder|ring)-(.+)$/);
  if (!m) return null;
  const [, kind, value] = m;
  if (kind === 'bg' ? NON_BG.test(value) : !COLOR_VALUE.test(value)) return null;
  return `${prefix}${kind}`;
}

export function withOverrides(defaults, overrides = '') {
  const overridden = new Set(
    overrides.split(/\s+/).map(colorGroup).filter(Boolean)
  );
  const kept = defaults
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !overridden.has(colorGroup(t)));
  return [...kept, ...overrides.split(/\s+/).filter(Boolean)].join(' ');
}
