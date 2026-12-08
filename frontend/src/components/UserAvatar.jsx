/**
 * UserAvatar component:
 * Displays a custom uploaded profile photo or a default illustrated avatar
 * matching the DermAI design mockup (Lavender Care theme).
 * Supports unisex patient avatar, female patient avatar, and doctor avatar.
 */

export function DefaultUnisexAvatar({ className = "" }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" className={`avatar-svg ${className}`}>
      <defs>
        <linearGradient id="unisexBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#EDE4FF" />
          <stop offset="100%" stopColor="#D9CBFB" />
        </linearGradient>
        <linearGradient id="unisexHairGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2D283E" />
          <stop offset="100%" stopColor="#1E192B" />
        </linearGradient>
        <linearGradient id="unisexSkinGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FEDEC6" />
          <stop offset="100%" stopColor="#F6C9AC" />
        </linearGradient>
        <linearGradient id="unisexShirtGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7E53EE" />
          <stop offset="100%" stopColor="#6234D9" />
        </linearGradient>
        <linearGradient id="unisexTrimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#9E78F8" />
          <stop offset="100%" stopColor="#8150EC" />
        </linearGradient>
      </defs>

      {/* Background circle */}
      <circle cx="50" cy="50" r="50" fill="url(#unisexBgGrad)" />

      {/* Subtle decorative health glow & sparkles */}
      <circle cx="82" cy="22" r="3" fill="#8A5CF6" opacity="0.35" />
      <path d="M18 32L19.2 35.8L23 37L19.2 38.2L18 42L16.8 38.2L13 37L16.8 35.8Z" fill="#FFA559" opacity="0.8" />
      <circle cx="85" cy="46" r="2" fill="#FFA559" opacity="0.75" />

      {/* Hair back base */}
      <ellipse cx="50" cy="45" rx="24" ry="24" fill="url(#unisexHairGrad)" />

      {/* Neck */}
      <rect x="44" y="63" width="12" height="15" rx="4" fill="#E8B494" />

      {/* Shoulders / Patient Crewneck / Scrub Top */}
      <path
        d="M23 96C23 79 34 73 50 73C66 73 77 79 77 96V100H23V96Z"
        fill="url(#unisexShirtGrad)"
      />
      {/* Crewneck / Collar Trim */}
      <path
        d="M40 73C44 79 50 81 50 81C50 81 56 79 60 73C56 75 53 76 50 76C47 76 44 75 40 73Z"
        fill="url(#unisexTrimGrad)"
      />
      {/* Neck skin exposed above crewneck */}
      <path
        d="M42 73C45 77 50 78 50 78C50 78 55 77 58 73Z"
        fill="url(#unisexSkinGrad)"
      />

      {/* Head / Face shape - clean oval */}
      <ellipse cx="50" cy="48" rx="19.5" ry="21" fill="url(#unisexSkinGrad)" />

      {/* Ears */}
      <circle cx="31" cy="48" r="4.5" fill="#F7CDB0" />
      <circle cx="69" cy="48" r="4.5" fill="#F7CDB0" />

      {/* Soft warm cheek tone */}
      <circle cx="38" cy="53" r="4" fill="#FF9A9A" opacity="0.3" />
      <circle cx="62" cy="53" r="4" fill="#FF9A9A" opacity="0.3" />

      {/* Friendly, neutral eyes */}
      <ellipse cx="42" cy="47" rx="2.4" ry="2.8" fill="#1E192B" />
      <ellipse cx="58" cy="47" rx="2.4" ry="2.8" fill="#1E192B" />
      {/* Catchlights */}
      <circle cx="43" cy="46" r="0.9" fill="#FFFFFF" />
      <circle cx="59" cy="46" r="0.9" fill="#FFFFFF" />

      {/* Clean, natural eyebrows */}
      <path d="M37 42C39 40.5 44 41 45.5 42" stroke="#2D283E" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M63 42C61 40.5 56 41 54.5 42" stroke="#2D283E" strokeWidth="1.8" strokeLinecap="round" />

      {/* Soft friendly smile */}
      <path d="M45.5 55.5C47.5 58 52.5 58 54.5 55.5" stroke="#9C4436" strokeWidth="1.9" strokeLinecap="round" />

      {/* Subtle nose bridge mark */}
      <path d="M50 49V51.5" stroke="#D19878" strokeWidth="1.5" strokeLinecap="round" />

      {/* Modern Unisex Haircut: textured, balanced, medium-short swept cut */}
      <path
        d="M29 44C28 32 37 24 50 24C63 24 72 32 71 44C67 36 61 31 52 31C43 31 35 34 29 44Z"
        fill="url(#unisexHairGrad)"
      />
      {/* Soft sideburn / hair framing */}
      <path
        d="M29 42C30 46 32 50 33 52C32 48 31 44 31 42Z"
        fill="url(#unisexHairGrad)"
      />
      <path
        d="M71 42C70 46 68 50 67 52C68 48 69 44 69 42Z"
        fill="url(#unisexHairGrad)"
      />
      {/* Front bangs swoop (subtle side parting) */}
      <path
        d="M34 32C41 33 46 38 48 42C44 39 39 37 34 32Z"
        fill="url(#unisexHairGrad)"
        opacity="0.95"
      />
      <path
        d="M51 31C58 33 64 37 66 42C62 38 57 35 51 31Z"
        fill="url(#unisexHairGrad)"
        opacity="0.95"
      />
    </svg>
  );
}

export function DefaultFemaleAvatar({ className = "" }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" className={`avatar-svg ${className}`}>
      <defs>
        <linearGradient id="avatarBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#EDE4FF" />
          <stop offset="100%" stopColor="#DCCBFA" />
        </linearGradient>
        <linearGradient id="avatarHairGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2A1E38" />
          <stop offset="100%" stopColor="#1B1324" />
        </linearGradient>
        <linearGradient id="avatarSkinGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFDFC7" />
          <stop offset="100%" stopColor="#F7CDB0" />
        </linearGradient>
        <linearGradient id="avatarShirtGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#8A5CF6" />
          <stop offset="100%" stopColor="#7044D4" />
        </linearGradient>
      </defs>

      {/* Background circle */}
      <circle cx="50" cy="50" r="50" fill="url(#avatarBgGrad)" />

      {/* Decorative sparkle */}
      <path d="M84 22L85.5 26.5L90 28L85.5 29.5L84 34L82.5 29.5L78 28L82.5 26.5Z" fill="#FFA559" opacity="0.85" />
      <circle cx="16" cy="38" r="2.5" fill="#CBB4F5" />

      {/* Hair back volume */}
      <circle cx="50" cy="45" r="28" fill="url(#avatarHairGrad)" />
      <ellipse cx="50" cy="48" rx="26" ry="30" fill="url(#avatarHairGrad)" />

      {/* Neck */}
      <rect x="44" y="62" width="12" height="15" rx="3" fill="#E8B494" />

      {/* Shoulders / Clothing */}
      <path
        d="M24 96C24 80 34 74 50 74C66 74 76 80 76 96V100H24V96Z"
        fill="url(#avatarShirtGrad)"
      />
      {/* V-Neckline */}
      <path d="M42 74C46 80 50 82 50 82C50 82 54 80 58 74Z" fill="url(#avatarSkinGrad)" />

      {/* Head / Face shape */}
      <ellipse cx="50" cy="49" rx="19" ry="21" fill="url(#avatarSkinGrad)" />

      {/* Soft Cheek Blush */}
      <circle cx="37" cy="53" r="4.5" fill="#FF9A9A" opacity="0.38" />
      <circle cx="63" cy="53" r="4.5" fill="#FF9A9A" opacity="0.38" />

      {/* Eyes */}
      <ellipse cx="42" cy="48" rx="2.4" ry="3" fill="#1B1324" />
      <ellipse cx="58" cy="48" rx="2.4" ry="3" fill="#1B1324" />
      {/* Eye catchlights */}
      <circle cx="43" cy="47" r="0.9" fill="#FFFFFF" />
      <circle cx="59" cy="47" r="0.9" fill="#FFFFFF" />

      {/* Eyebrows */}
      <path d="M38 43C40 41.5 44 42 45 43" stroke="#1B1324" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M62 43C60 41.5 56 42 55 43" stroke="#1B1324" strokeWidth="1.6" strokeLinecap="round" />

      {/* Gentle smile */}
      <path d="M46 56C48 58.5 52 58.5 54 56" stroke="#9C4436" strokeWidth="1.8" strokeLinecap="round" />

      {/* Nose bridge hint */}
      <path d="M50 50V52" stroke="#D19878" strokeWidth="1.4" strokeLinecap="round" />

      {/* Front bangs and hair style */}
      <path
        d="M32 46C32 32 40 26 50 26C60 26 68 32 68 46C65 40 58 35 50 36C42 35 35 40 32 46Z"
        fill="url(#avatarHairGrad)"
      />
      <path
        d="M31 46C33 55 35 64 38 68C34 62 31 52 31 46Z"
        fill="url(#avatarHairGrad)"
      />
      <path
        d="M69 46C67 55 65 64 62 68C66 62 69 52 69 46Z"
        fill="url(#avatarHairGrad)"
      />

      {/* Purple flower / hair accessory (signature detail from mockup) */}
      <circle cx="67" cy="38" r="4" fill="#8A5CF6" />
      <circle cx="67" cy="38" r="1.6" fill="#FFA559" />
    </svg>
  );
}

export function DefaultDoctorAvatar({ className = "" }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" className={`avatar-svg ${className}`}>
      <circle cx="50" cy="50" r="50" fill="#E6F4EA" />
      {/* Body / Doctor coat */}
      <path d="M22 96C22 78 35 72 50 72C65 72 78 78 78 96V100H22V96Z" fill="#FFFFFF" stroke="#D1D5DB" strokeWidth="1.5" />
      <path d="M42 72L50 84L58 72Z" fill="#10B981" />
      {/* Stethoscope around neck */}
      <path d="M38 74C38 86 62 86 62 74" stroke="#7044D4" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <circle cx="50" cy="90" r="4.5" fill="#7044D4" />
      <circle cx="50" cy="90" r="2" fill="#FFFFFF" />
      {/* Head */}
      <circle cx="50" cy="46" r="20" fill="#FFDFC7" />
      {/* Hair */}
      <path d="M30 42C30 28 40 22 50 22C60 22 70 28 70 42C66 32 58 30 50 30C42 30 34 32 30 42Z" fill="#374151" />
      {/* Eyes and smile */}
      <circle cx="43" cy="45" r="2.2" fill="#1F2937" />
      <circle cx="57" cy="45" r="2.2" fill="#1F2937" />
      <path d="M46 53C48 55 52 55 54 53" stroke="#9C4436" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export default function UserAvatar({
  avatarUrl = null,
  avatarType = "unisex",
  role = null,
  size = "md",
  className = "",
  alt = "User Avatar",
}) {
  const sizeClass = {
    xs: "avatar-size-xs", // 28px
    sm: "avatar-size-sm", // 36px
    md: "avatar-size-md", // 52px
    lg: "avatar-size-lg", // 72px
    xl: "avatar-size-xl", // 100px
    "2xl": "avatar-size-2xl", // 120px
  }[size] || "avatar-size-md";

  if (avatarUrl) {
    return (
      <div className={`user-avatar-frame ${sizeClass} ${className}`}>
        <img src={avatarUrl} alt={alt} className="user-avatar-img" />
      </div>
    );
  }

  const effectiveType = (role === "clinician" && avatarType === "unisex") ? "doctor" : avatarType;

  return (
    <div className={`user-avatar-frame ${sizeClass} ${className}`}>
      {effectiveType === "doctor" ? (
        <DefaultDoctorAvatar />
      ) : effectiveType === "female" ? (
        <DefaultFemaleAvatar />
      ) : (
        <DefaultUnisexAvatar />
      )}
    </div>
  );
}
