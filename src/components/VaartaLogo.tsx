interface VaartaLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 rounded-[10px]',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-2xl',
  xl: 'w-16 h-16 rounded-[20px]',
};

const ICON_SIZES = {
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
  xl: 'w-8 h-8',
};

export function VaartaLogo({ size = 'md', className = '' }: VaartaLogoProps) {
  return (
    <div
      className={`${SIZE_CLASSES[size]} relative flex items-center justify-center shrink-0 select-none overflow-hidden ${className}`}
      style={{
        background: 'linear-gradient(145deg, #138B81 0%, #0A5852 100%)',
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 14px -4px rgba(10, 88, 82, 0.45)',
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={`${ICON_SIZES[size]} text-white`}
      >
        <path
          d="M4.5 6.8L10.45 18.1C10.96 19.07 12.35 19.08 12.87 18.11L19.5 5.9"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="19.2" cy="5.7" r="1.45" fill="#F2C879" />
      </svg>
    </div>
  );
}
