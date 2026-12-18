import React from 'react';

interface BrandMarkProps {
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'h-7 w-7' }) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="36" height="36" rx="10" className="fill-[#047857] dark:fill-[#10B981]" />
    <path
      d="M11 19.5C11 15.91 13.91 13 17.5 13H19C22.04 13 24.5 15.46 24.5 18.5C24.5 21.54 22.04 24 19 24H14.5L11 26.5V19.5Z"
      className="fill-[#FFFFFF] dark:fill-[#031F16]"
    />
    <circle cx="15.5" cy="18.5" r="1.4" className="fill-[#047857] dark:fill-[#10B981]" />
    <circle cx="20.5" cy="18.5" r="1.4" className="fill-[#047857] dark:fill-[#10B981]" />
  </svg>
);
