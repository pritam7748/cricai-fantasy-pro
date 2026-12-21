interface TeamCrestProps {
  code: string;
  color: string;
  accent?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function TeamCrest({ code, color, accent = '#ffffff', size = 'md' }: TeamCrestProps) {
  const dims =
    size === 'sm'
      ? 'h-6 w-6 text-[9px]'
      : size === 'lg'
        ? 'h-12 w-12 text-sm sm:h-14 sm:w-14 sm:text-base'
        : 'h-8 w-8 text-[10px]';

  return (
    <div
      className={`${dims} inline-flex shrink-0 items-center justify-center rounded-full font-extrabold tracking-tight text-white shadow-sm ring-2 ring-white`}
      style={{
        background: `linear-gradient(135deg, ${color} 0%, ${color}dd 70%, ${accent}55 100%)`,
      }}
      aria-hidden="true"
    >
      <span className="drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]">{code.slice(0, 3)}</span>
    </div>
  );
}
