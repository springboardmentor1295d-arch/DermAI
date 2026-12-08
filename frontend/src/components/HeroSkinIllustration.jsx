export default function HeroSkinIllustration() {
  return (
    <div className="hero-illustration-wrapper" aria-hidden="true">
      {/* Ambient background glow blobs */}
      <div className="hero-glow-blob hero-glow-blob-1" />
      <div className="hero-glow-blob hero-glow-blob-2" />

      <svg
        className="hero-illustration-svg"
        viewBox="0 0 420 380"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Gradients */}
          <linearGradient id="phoneBodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#F5EFFF" />
          </linearGradient>

          <linearGradient id="phoneScreenGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FAF7FF" />
            <stop offset="100%" stopColor="#F1E8FF" />
          </linearGradient>

          <linearGradient id="skinBaseGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFDFC7" />
            <stop offset="50%" stopColor="#F3CCA6" />
            <stop offset="100%" stopColor="#E2B792" />
          </linearGradient>

          <radialGradient id="lesionGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#3C2117" />
            <stop offset="55%" stopColor="#693724" />
            <stop offset="85%" stopColor="#9B563B" />
            <stop offset="100%" stopColor="#DCA180" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="shieldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8A5CF6" />
            <stop offset="100%" stopColor="#7044D4" />
          </linearGradient>

          <linearGradient id="scanBeamGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#7044D4" stopOpacity="0" />
            <stop offset="50%" stopColor="#8A5CF6" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#7044D4" stopOpacity="0.9" />
          </linearGradient>

          <filter id="softShadow" x="-10%" y="-10%" width="130%" height="130%">
            <feDropShadow dx="0" dy="16" stdDeviation="18" floodColor="#7044D4" floodOpacity="0.18" />
          </filter>

          <filter id="shieldShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="#7044D4" floodOpacity="0.32" />
          </filter>
        </defs>

        {/* Ambient background ring */}
        <circle cx="210" cy="190" r="160" stroke="#E9DEFF" strokeWidth="2" strokeDasharray="6 8" opacity="0.6" />
        <circle cx="210" cy="190" r="120" stroke="#DCCBFA" strokeWidth="1.5" opacity="0.4" />

        {/* Smartphone Container with 3D floating look */}
        <g filter="url(#softShadow)" transform="translate(130, 45) rotate(5)">
          {/* Phone outer bezel */}
          <rect
            x="0"
            y="0"
            width="170"
            height="260"
            rx="32"
            fill="url(#phoneBodyGrad)"
            stroke="#D6C5F5"
            strokeWidth="3"
          />

          {/* Screen area */}
          <rect
            x="10"
            y="12"
            width="150"
            height="236"
            rx="24"
            fill="url(#phoneScreenGrad)"
          />

          {/* Speaker / Camera Notch */}
          <rect x="62" y="16" width="46" height="5" rx="2.5" fill="#C5B4E8" />
          <circle cx="114" cy="18.5" r="2.5" fill="#8B7BB5" />

          {/* Skin Patch Window inside screen */}
          <g transform="translate(20, 36)">
            {/* Skin base */}
            <rect x="0" y="0" width="130" height="150" rx="16" fill="url(#skinBaseGrad)" />

            {/* Skin texture pores */}
            <circle cx="30" cy="40" r="1" fill="#CA9F7C" opacity="0.6" />
            <circle cx="85" cy="35" r="1.2" fill="#CA9F7C" opacity="0.5" />
            <circle cx="45" cy="110" r="1" fill="#CA9F7C" opacity="0.6" />
            <circle cx="105" cy="95" r="1" fill="#CA9F7C" opacity="0.5" />
            <circle cx="22" cy="80" r="1.2" fill="#CA9F7C" opacity="0.6" />

            {/* Melanocytic Mole */}
            <path
              d="M65 52 C77 50, 90 58, 88 74 C86 88, 76 96, 62 94 C48 92, 42 78, 46 66 C50 56, 56 53, 65 52 Z"
              fill="url(#lesionGrad)"
            />
            {/* Inner pigment variations */}
            <path
              d="M62 62 C69 61, 78 65, 76 74 C74 81, 68 85, 60 83 C53 82, 50 74, 53 68 C55 63, 58 62, 62 62 Z"
              fill="#26120B"
              opacity="0.85"
            />

            {/* Scanning Laser Beam (animated via CSS) */}
            <g className="hero-scan-beam">
              <rect x="4" y="20" width="122" height="28" fill="url(#scanBeamGrad)" opacity="0.75" />
              <line x1="4" y1="48" x2="126" y2="48" stroke="#7044D4" strokeWidth="2.5" strokeLinecap="round" />
            </g>

            {/* Scanner Bracket Corners */}
            <g stroke="#7044D4" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              {/* Top-left */}
              <path d="M12 28 V16 H24" />
              {/* Top-right */}
              <path d="M118 28 V16 H106" />
              {/* Bottom-left */}
              <path d="M12 122 V134 H24" />
              {/* Bottom-right */}
              <path d="M118 122 V134 H106" />
            </g>
          </g>

          {/* Status pill bottom of phone */}
          <rect x="25" y="196" width="120" height="26" rx="13" fill="#FFFFFF" stroke="#E3D7FA" strokeWidth="1" />
          <circle cx="39" cy="209" r="4" fill="#10B981" />
          <text x="50" y="213" fill="#4B3A82" fontSize="9.5" fontWeight="700" fontFamily="system-ui, sans-serif">
            Analysis Ready
          </text>
        </g>

        {/* Floating Health Shield (Top Left) */}
        <g className="floating-shield" filter="url(#shieldShadow)">
          <g transform="translate(65, 80)">
            {/* Shield outline */}
            <path
              d="M36 4 L64 16 C64 48, 48 68, 36 78 C24 68, 8 48, 8 16 Z"
              fill="url(#shieldGrad)"
              stroke="#FFFFFF"
              strokeWidth="2.5"
            />
            {/* Shield inner gloss */}
            <path
              d="M36 9 L58 19 C58 45, 46 61, 36 70 C36 45, 36 20, 36 9 Z"
              fill="#FFFFFF"
              opacity="0.2"
            />
            {/* Medical Cross */}
            <rect x="32" y="28" width="8" height="24" rx="3" fill="#FFFFFF" />
            <rect x="24" y="36" width="24" height="8" rx="3" fill="#FFFFFF" />
          </g>
        </g>

        {/* Floating Sparkles & Stars */}
        <g className="floating-star-1" transform="translate(340, 75)">
          <path
            d="M12 0 L14.5 8.5 L23 11 L14.5 13.5 L12 22 L9.5 13.5 L1 11 L9.5 8.5 Z"
            fill="#8A5CF6"
          />
        </g>

        <g className="floating-star-2" transform="translate(48, 230)">
          <path
            d="M10 0 L12 7 L19 9 L12 11 L10 18 L8 11 L1 9 L8 7 Z"
            fill="#FFC99F"
          />
        </g>

        <g className="floating-star-3" transform="translate(330, 260)">
          <path
            d="M9 0 L11 6.5 L17.5 8.5 L11 10.5 L9 17 L7 10.5 L0.5 8.5 L7 6.5 Z"
            fill="#7044D4"
          />
        </g>
      </svg>
    </div>
  );
}
