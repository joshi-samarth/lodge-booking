import { withOverrides } from '../../utils/classNames.js';

// Classes that control how a container lays out its *children* (spacing, flex/grid flow).
// Card renders children inside an inner wrapper, so these must be applied to that wrapper —
// otherwise e.g. `space-y-6` lands on a div with a single child and does nothing.
const CHILD_LAYOUT_CLASS =
  /^(?:[\w-]+:)*-?(?:space-[xy]-|divide-|gap-|items-|justify-|content-|place-|grid-cols-|grid-rows-|flex-(?:col|row|wrap|nowrap)(?:-reverse)?$|flex$|grid$)/;

function splitLayoutClasses(className) {
  const outer = [];
  const inner = [];
  for (const token of className.split(/\s+/).filter(Boolean)) {
    (CHILD_LAYOUT_CLASS.test(token) ? inner : outer).push(token);
  }
  return { outer: outer.join(' '), inner: inner.join(' ') };
}

export default function Card({
  children,
  className = '',
  header,
  footer,
  hoverable = false,
  ...props
}) {
  const { outer, inner } = splitLayoutClasses(className);

  // A background or text colour passed by the caller replaces the default instead of
  // competing with it (both would have equal CSS weight, so the winner was arbitrary).
  const tokens = outer.split(/\s+/).filter(Boolean);
  const hasBg = tokens.some((t) => /^bg-/.test(t));
  const hasDarkBg = tokens.some((t) => /^dark:bg-/.test(t));
  const hasText = tokens.some((t) => /^text-(ivory|white|black|navy|copper|slate|foreground|\[#|[a-z]+-\d{2,3}$)/.test(t));
  const hasDarkText = tokens.some((t) => /^dark:text-/.test(t));
  const bgClass = `${hasBg ? '' : 'bg-white'} ${hasDarkBg || hasBg ? '' : 'dark:bg-[#1B2A32]'}`;
  const textClass = `${hasText ? '' : 'text-[#1F3442]'} ${hasDarkText || hasText ? '' : 'dark:text-[#F7F5F0]'}`;

  return (
    <div
      className={`${bgClass} ${textClass} rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs transition-colors ${
        hoverable ? 'hover:shadow-md hover:border-[#B77952]/40 dark:hover:border-[#D79B72]/40 transition-all duration-200' : ''
      } ${outer}`}
      {...props}
    >
      {header && (
        <div className="px-5 py-3.5 border-b border-[#DCD7CF] dark:border-[#40515A] font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
          {header}
        </div>
      )}
      <div className={`p-5 sm:p-6 ${inner}`}>{children}</div>
      {footer && (
        <div className="px-5 py-3.5 border-t border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0]/60 dark:bg-[#243640]/60 rounded-b-xl text-[#1F3442] dark:text-[#F7F5F0]">
          {footer}
        </div>
      )}
    </div>
  );
}
