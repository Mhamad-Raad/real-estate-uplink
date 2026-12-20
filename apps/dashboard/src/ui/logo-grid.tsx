import { cn } from './cn';

/** Row by row, as in the logo. The squares never mirror. */
const SQUARES = [
  'bg-purple',
  'bg-purple',
  'bg-text',
  'bg-purple',
  'bg-purple-dark',
  'bg-purple',
  'bg-text',
  'bg-purple',
  'bg-purple',
] as const;

type LogoGridProps = { readonly size?: number; readonly isBlinking?: boolean };

/** The 3×3 logo mark. Blinking, it is the loader. */
export const LogoGrid = ({ size = 40, isBlinking = false }: LogoGridProps) => (
  <span
    aria-hidden
    dir="ltr"
    className="grid shrink-0 grid-cols-3"
    style={{ width: size, height: size, gap: size / 10 }}
  >
    {SQUARES.map((tone, index) => (
      <span
        key={index}
        className={cn(tone, isBlinking && 'animate-logo-blink motion-reduce:animate-none')}
        style={isBlinking ? { animationDelay: `${index * 90}ms` } : undefined}
      />
    ))}
  </span>
);

export const LogoGridLoader = ({
  label,
  size = 24,
}: {
  readonly label: string;
  readonly size?: number;
}) => (
  <span role="status" className="inline-flex">
    <LogoGrid size={size} isBlinking />
    <span className="sr-only">{label}</span>
  </span>
);
