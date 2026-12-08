export default function AuthIllustration() {
  return (
    <div className="auth-illustration-wrap" aria-hidden="true">
      <svg
        viewBox="0 0 380 320"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="auth-illustration-svg"
      >
        <defs>
          <linearGradient id="skinGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F9D4B8" />
            <stop offset="100%" stopColor="#E8B594" />
          </linearGradient>

          <linearGradient id="hairGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3D2314" />
            <stop offset="100%" stopColor="#1E100A" />
          </linearGradient>

          <linearGradient id="shirtGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#B392F0" />
            <stop offset="100%" stopColor="#7044D4" />
          </linearGradient>

          <linearGradient id="phoneGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2E2A4A" />
            <stop offset="100%" stopColor="#181528" />
          </linearGradient>

          <linearGradient id="screenGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F6F0FF" />
            <stop offset="100%" stopColor="#E9DEFE" />
          </linearGradient>

          <linearGradient id="shieldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#7044D4" />
          </linearGradient>

          <linearGradient id="haloGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#DCCBFA" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#EDE5FF" stopOpacity="0.1" />
          </linearGradient>

          <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Ambient background halo circles */}
        <circle cx="180" cy="170" r="130" fill="url(#haloGrad)" />
        <circle cx="280" cy="90" r="45" fill="#DCCBFA" opacity="0.4" />
        <circle cx="80" cy="220" r="35" fill="#FFC99F" opacity="0.3" />

        {/* Floating sparkles */}
        <g className="floating-star-1">
          <path d="M70 70 Q75 80 85 85 Q75 90 70 100 Q65 90 55 85 Q65 80 70 70Z" fill="#8A5CF6" opacity="0.8" />
        </g>
        <g className="floating-star-2">
          <path d="M310 50 Q313 58 320 62 Q313 66 310 74 Q307 66 300 62 Q307 58 310 50Z" fill="#A78BFA" opacity="0.9" />
        </g>
        <g className="floating-star-3">
          <path d="M335 180 Q338 185 344 187 Q338 190 335 195 Q332 190 326 187 Q332 185 335 180Z" fill="#F59E0B" opacity="0.8" />
        </g>

        {/* Person Illustration */}
        <g id="character" transform="translate(15, 10)">
          {/* Hair back bun */}
          <circle cx="120" cy="115" r="34" fill="url(#hairGrad)" />
          <circle cx="115" cy="100" r="14" fill="#5D3A20" opacity="0.5" />

          {/* Shoulders & Torso */}
          <path
            d="M80 300 C80 230 110 215 155 215 C200 215 230 230 230 300 Z"
            fill="url(#shirtGrad)"
          />
          {/* Collar/neckline */}
          <path d="M135 215 C135 230 175 230 175 215 Z" fill="#E8B594" />

          {/* Neck */}
          <rect x="142" y="180" width="26" height="38" rx="6" fill="url(#skinGrad)" />

          {/* Head & Face */}
          <ellipse cx="155" cy="155" rx="34" ry="40" fill="url(#skinGrad)" />

          {/* Ears */}
          <ellipse cx="123" cy="158" rx="6" ry="10" fill="url(#skinGrad)" />

          {/* Hair front / bangs */}
          <path
            d="M125 150 C125 110 145 115 175 115 C195 115 192 135 192 145 C185 130 165 125 145 135 C135 140 128 145 125 150 Z"
            fill="url(#hairGrad)"
          />
          {/* Side tendril */}
          <path d="M124 150 C122 170 126 185 128 190 C126 185 124 170 126 150 Z" stroke="#3D2314" strokeWidth="3" strokeLinecap="round" />

          {/* Facial features */}
          {/* Eyes (smiling gentle eyes) */}
          <path d="M142 153 Q149 148 156 153" stroke="#3D2314" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <path d="M168 153 Q175 148 182 153" stroke="#3D2314" strokeWidth="2.5" strokeLinecap="round" fill="none" />

          {/* Cheeks blush */}
          <ellipse cx="145" cy="164" rx="7" ry="4" fill="#FF8A8A" opacity="0.4" />
          <ellipse cx="178" cy="164" rx="7" ry="4" fill="#FF8A8A" opacity="0.4" />

          {/* Nose */}
          <path d="M162 157 Q165 163 162 166" stroke="#C98B68" strokeWidth="2" strokeLinecap="round" fill="none" />

          {/* Friendly Smile */}
          <path d="M154 173 Q163 180 172 173" stroke="#B84A39" strokeWidth="2.5" strokeLinecap="round" fill="none" />

          {/* Left Arm holding phone */}
          <path
            d="M195 240 C215 235 240 215 245 180 C246 170 238 165 232 172 C228 178 220 200 205 220"
            fill="url(#shirtGrad)"
          />
          {/* Hand */}
          <ellipse cx="242" cy="172" rx="10" ry="14" fill="url(#skinGrad)" transform="rotate(-15 242 172)" />
          <path d="M246 160 C248 155 254 157 252 164 Z" fill="url(#skinGrad)" />
        </g>

        {/* Smartphone scanning device */}
        <g id="phone" transform="translate(230, 95) rotate(-8)">
          {/* Phone body */}
          <rect x="0" y="0" width="70" height="125" rx="14" fill="url(#phoneGrad)" filter="url(#softGlow)" />
          <rect x="0" y="0" width="70" height="125" rx="14" fill="url(#phoneGrad)" />
          {/* Screen */}
          <rect x="4" y="4" width="62" height="117" rx="10" fill="url(#screenGrad)" />

          {/* Screen contents: Skin Lesion view */}
          {/* Skin patch on screen */}
          <ellipse cx="35" cy="58" rx="24" ry="22" fill="#F4CAAA" />
          {/* Lesion spot */}
          <circle cx="34" cy="57" r="10" fill="#7A4325" />
          <circle cx="36" cy="56" r="6" fill="#4A2612" />

          {/* Scanner Reticle Brackets [ ] */}
          <path d="M16 42 L16 36 L24 36" stroke="#7044D4" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M54 42 L54 36 L46 36" stroke="#7044D4" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M16 74 L16 80 L24 80" stroke="#7044D4" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M54 74 L54 80 L46 80" stroke="#7044D4" strokeWidth="2.5" strokeLinecap="round" />

          {/* Scanning beam line */}
          <line x1="16" y1="58" x2="54" y2="58" stroke="#10B981" strokeWidth="2" strokeDasharray="3 2" className="scan-line-anim" />

          {/* Status pill on screen */}
          <rect x="15" y="94" width="40" height="12" rx="6" fill="#10B981" />
          <text x="35" y="103" fill="#FFFFFF" fontSize="6.5" fontWeight="bold" textAnchor="middle">AI SCAN</text>
        </g>

        {/* Floating Health Shield */}
        <g id="shield" className="floating-shield" transform="translate(290, 205)">
          <path
            d="M25 0 C40 0 50 10 50 22 C50 38 25 54 25 54 C25 54 0 38 0 22 C0 10 10 0 25 0 Z"
            fill="url(#shieldGrad)"
            filter="url(#softGlow)"
          />
          <path
            d="M25 0 C40 0 50 10 50 22 C50 38 25 54 25 54 C25 54 0 38 0 22 C0 10 10 0 25 0 Z"
            fill="url(#shieldGrad)"
          />
          {/* Medical cross in shield */}
          <rect x="22" y="14" width="6" height="20" rx="3" fill="#FFFFFF" />
          <rect x="15" y="21" width="20" height="6" rx="3" fill="#FFFFFF" />
        </g>
      </svg>
    </div>
  );
}
