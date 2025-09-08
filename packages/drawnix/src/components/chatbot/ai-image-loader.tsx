import React from 'react';

// Minimal, elegant circular loader based on the SVG you provided.
export const AiImageLoader: React.FC<{ size?: number; color?: string }> = ({
  size = 160,
  color = '#9497A0',
}) => {
  // Inject the color into the gradient/stroke via currentColor so we can theme easily
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="loading image"
      style={{ color }}
    >
      <radialGradient id="a10" cx=".66" fx=".66" cy=".3125" fy=".3125" gradientTransform="scale(1.5)">
        <stop offset="0" stopColor="currentColor" />
        <stop offset=".3" stopColor="currentColor" stopOpacity=".9" />
        <stop offset=".6" stopColor="currentColor" stopOpacity=".6" />
        <stop offset=".8" stopColor="currentColor" stopOpacity=".3" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </radialGradient>
      <circle
        transformOrigin="center"
        fill="none"
        stroke="url(#a10)"
        strokeWidth="15"
        strokeLinecap="round"
        strokeDasharray="200 1000"
        strokeDashoffset="0"
        cx="100"
        cy="100"
        r="70"
      >
        <animateTransform
          type="rotate"
          attributeName="transform"
          calcMode="spline"
          dur="2s"
          values="0 100 100;360 100 100"
          keyTimes="0;1"
          keySplines="0 0 1 1"
          repeatCount="indefinite"
        />
      </circle>
      <circle
        transformOrigin="center"
        fill="none"
        opacity=".2"
        stroke="currentColor"
        strokeWidth="15"
        strokeLinecap="round"
        cx="100"
        cy="100"
        r="70"
      />
    </svg>
  );
};
