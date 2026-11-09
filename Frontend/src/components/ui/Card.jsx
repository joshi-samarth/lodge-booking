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

  return (
    <div
      className={withOverrides(
        `bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs text-[#1F3442] dark:text-[#F7F5F0] transition-colors ${
          hoverable ? 'hover:shadow-md hover:border-[#B77952]/40 dark:hover:border-[#D79B72]/40 transition-all duration-200' : ''
        }`,
        outer
      )}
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
