import React, { useState, useRef, useEffect } from "react";
import { Sparkles, Bot, Mail, MessageCircle, Globe, CalendarCheck } from "lucide-react";

export const HeroRobot3D = () => {
  const containerRef = useRef(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [isHovering, setIsHovering] = useState(false);

  // Smooth Interactive 3D tilt tracking mouse
  const handleMouseMove = (e) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    // Calculate rotation angles (max ±12 degrees for natural subtle tilt)
    const rotateY = ((x - centerX) / centerX) * 11;
    const rotateX = -((y - centerY) / centerY) * 11;

    setTilt({ x: rotateX, y: rotateY });
  };

  const handleMouseEnter = () => setIsHovering(true);

  const handleMouseLeave = () => {
    setIsHovering(false);
    setTilt({ x: 0, y: 0 });
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="relative w-full max-w-[460px] aspect-square flex items-center justify-center select-none cursor-pointer"
      style={{ perspective: 1200 }}
    >
      {/* 1. Deep Cosmic Ambient Glow Layers */}
      <div className="absolute inset-2 rounded-full bg-gradient-to-tr from-cyan-500/15 via-rose-500/15 to-amber-500/20 blur-3xl pointer-events-none" />
      <div className="absolute -inset-4 rounded-full bg-gradient-to-br from-indigo-600/10 via-amber-500/10 to-rose-600/10 blur-2xl pointer-events-none" />

      {/* 2. Interactive 3D Tilt Wrapper */}
      <div
        className="relative w-full h-full flex items-center justify-center transition-transform duration-200 ease-out"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: "preserve-3d",
        }}
      >
        {/* Holographic Ground Base & Energy Floor */}
        <div
          className="absolute bottom-6 w-64 h-16 pointer-events-none"
          style={{ transform: "translateZ(-30px)" }}
        >
          {/* Holographic grid rings */}
          <svg
            viewBox="0 0 200 60"
            className="w-full h-full opacity-40 overflow-visible"
          >
            <defs>
              <linearGradient
                id="holo-grid-grad"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.2" />
                <stop offset="50%" stopColor="#f59e0b" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            <ellipse
              cx="100"
              cy="30"
              rx="90"
              ry="22"
              fill="none"
              stroke="url(#holo-grid-grad)"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
            <ellipse
              cx="100"
              cy="30"
              rx="65"
              ry="15"
              fill="none"
              stroke="url(#holo-grid-grad)"
              strokeWidth="1.5"
            />
            <ellipse
              cx="100"
              cy="30"
              rx="38"
              ry="8"
              fill="#f59e0b"
              fillOpacity="0.12"
              stroke="#f59e0b"
              strokeWidth="1.8"
            />
          </svg>

          {/* Synchronized Expanding/Contracting 3D Shadow */}
          <div className="absolute inset-x-8 top-3 h-8 bg-black/60 rounded-full blur-md animate-float-shadow" />
        </div>

        {/* 3. Floating 3D Robot Unit (Smooth Continuous Hover Animation) */}
        <div
          className="relative z-10 w-72 sm:w-80 h-72 sm:h-80 flex items-center justify-center animate-float-robot"
          style={{ transform: "translateZ(30px)" }}
        >
          <svg
            viewBox="0 0 320 320"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full drop-shadow-[0_20px_35px_rgba(0,0,0,0.65)]"
          >
            <defs>
              {/* Metallic Ceramic White Body Gradients */}
              <linearGradient
                id="r-chassis-grad"
                x1="20%"
                y1="0%"
                x2="80%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="45%" stopColor="#e2e8f0" />
                <stop offset="85%" stopColor="#cbd5e1" />
                <stop offset="100%" stopColor="#94a3b8" />
              </linearGradient>

              <linearGradient
                id="r-chassis-highlight"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
                <stop offset="60%" stopColor="#ffffff" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>

              {/* Titanium Chrome Joint Gradients */}
              <linearGradient
                id="r-chrome-grad"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#64748b" />
                <stop offset="50%" stopColor="#334155" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>

              {/* Dark Visor Glass Gradient with Ambient Blue Reflectivity */}
              <linearGradient
                id="r-visor-glass"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="40%" stopColor="#0c1222" />
                <stop offset="100%" stopColor="#030712" />
              </linearGradient>

              {/* Neon Glow Filters */}
              <filter
                id="glow-cyan"
                x="-30%"
                y="-30%"
                width="160%"
                height="160%"
              >
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>

              <filter
                id="glow-amber"
                x="-30%"
                y="-30%"
                width="160%"
                height="160%"
              >
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>

              {/* Thruster Flame Gradient */}
              <linearGradient
                id="r-thruster-grad"
                x1="50%"
                y1="0%"
                x2="50%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="25%" stopColor="#00d2ff" stopOpacity="0.9" />
                <stop offset="70%" stopColor="#3b82f6" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
              </linearGradient>

              {/* Gold/Crimson Accent Stripe Gradient */}
              <linearGradient
                id="r-accent-stripe"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#00d2ff" />
                <stop offset="40%" stopColor="#3b82f6" />
                <stop offset="75%" stopColor="#f43f5e" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>

            {/* A. Anti-Gravity Thruster Beam Underneath */}
            <path
              d="M142 248 L178 248 L190 286 C170 292 150 292 130 286 Z"
              fill="url(#r-thruster-grad)"
              className="animate-thruster"
            />
            <ellipse
              cx="160"
              cy="252"
              rx="18"
              ry="4.5"
              fill="#00d2ff"
              filter="url(#glow-cyan)"
            />

            {/* B. Articulated Left Arm (Viewer's Left - Welcoming wave/gesture) */}
            <g>
              {/* Shoulder Ball Joint */}
              <circle cx="106" cy="180" r="14" fill="url(#r-chrome-grad)" />
              <circle
                cx="106"
                cy="180"
                r="11"
                fill="none"
                stroke="#00d2ff"
                strokeWidth="1.2"
                opacity="0.8"
              />

              {/* Bicep & Forearm */}
              <path
                d="M102 184 C92 195 82 208 78 218 C74 228 80 236 90 232 C98 228 108 214 114 200 Z"
                fill="url(#r-chassis-grad)"
              />
              {/* Hand Node */}
              <circle cx="82" cy="226" r="9.5" fill="url(#r-chrome-grad)" />
              <circle
                cx="82"
                cy="226"
                r="4.5"
                fill="#00d2ff"
                filter="url(#glow-cyan)"
              />
            </g>

            {/* C. Articulated Right Arm (Viewer's Right - Sleek Hover Float) */}
            <g>
              {/* Shoulder Ball Joint */}
              <circle cx="214" cy="180" r="14" fill="url(#r-chrome-grad)" />
              <circle
                cx="214"
                cy="180"
                r="11"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.2"
                opacity="0.8"
              />

              {/* Bicep & Forearm */}
              <path
                d="M218 184 C228 195 238 208 242 218 C246 228 240 236 230 232 C222 228 212 214 206 200 Z"
                fill="url(#r-chassis-grad)"
              />
              {/* Hand Node */}
              <circle cx="238" cy="226" r="9.5" fill="url(#r-chrome-grad)" />
              <circle
                cx="238"
                cy="226"
                r="4.5"
                fill="#f59e0b"
                filter="url(#glow-amber)"
              />
            </g>

            {/* D. Lower Floating Torso / Chibi Pod */}
            <path
              d="M124 212 C124 242 140 252 160 252 C180 252 196 242 196 212 Z"
              fill="url(#r-chrome-grad)"
            />

            {/* E. 3D Ceramic Chest Plate & Main Torso */}
            <path
              d="M116 166 C116 154 130 148 160 148 C190 148 204 154 204 166 C204 196 194 224 160 224 C126 224 116 196 116 166 Z"
              fill="url(#r-chassis-grad)"
              stroke="#e2e8f0"
              strokeWidth="2"
            />
            {/* Specular Highlight on Chest */}
            <path
              d="M128 156 C140 152 160 152 172 154 C170 168 158 172 138 170 Z"
              fill="url(#r-chassis-highlight)"
            />

            {/* AutoBiz Brand Decal Stripe on Torso */}
            <path
              d="M136 172 C148 174 172 174 184 172"
              stroke="url(#r-accent-stripe)"
              strokeWidth="3"
              strokeLinecap="round"
            />

            {/* F. Quantum AI Core / Arc Reactor (Pulsing Energy Center) */}
            <g
              className="animate-pulse-core"
              style={{ transformOrigin: "160px 194px" }}
            >
              {/* Outer Golden Housing Ring */}
              <circle
                cx="160"
                cy="194"
                r="17"
                fill="#0f172a"
                stroke="#f59e0b"
                strokeWidth="2"
              />
              <circle
                cx="160"
                cy="194"
                r="13"
                fill="#0284c7"
                fillOpacity="0.25"
                stroke="#00d2ff"
                strokeWidth="1.5"
              />
              {/* Inner Glowing Core */}
              <circle
                cx="160"
                cy="194"
                r="8"
                fill="#00d2ff"
                filter="url(#glow-cyan)"
              />
              <circle cx="160" cy="194" r="4" fill="#ffffff" />
            </g>

            {/* G. Articulated Titanium Neck Joint */}
            <rect
              x="146"
              y="136"
              width="28"
              height="16"
              rx="5"
              fill="url(#r-chrome-grad)"
            />
            <line
              x1="148"
              y1="144"
              x2="172"
              y2="144"
              stroke="#f59e0b"
              strokeWidth="2"
            />

            {/* H. Antenna on Head (Communication Beacon) */}
            <g>
              <rect
                x="157"
                y="46"
                width="6"
                height="22"
                rx="3"
                fill="url(#r-chrome-grad)"
              />
              {/* Golden Pulsing Beacon Orb */}
              <circle
                cx="160"
                cy="44"
                r="8"
                fill="#f59e0b"
                filter="url(#glow-amber)"
              />
              <circle cx="160" cy="44" r="4" fill="#ffffff" />
              {/* Pulsing signal rings */}
              <circle
                cx="160"
                cy="44"
                r="14"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.2"
                className="animate-beacon-ring"
                style={{ transformOrigin: "160px 44px" }}
              />
            </g>

            {/* I. Ear Audio Sensor Nodes (Left & Right) */}
            <rect
              x="82"
              y="92"
              width="14"
              height="26"
              rx="6"
              fill="url(#r-chrome-grad)"
            />
            <circle
              cx="89"
              cy="105"
              r="4"
              fill="#00d2ff"
              filter="url(#glow-cyan)"
            />

            <rect
              x="224"
              y="92"
              width="14"
              height="26"
              rx="6"
              fill="url(#r-chrome-grad)"
            />
            <circle
              cx="231"
              cy="105"
              r="4"
              fill="#f59e0b"
              filter="url(#glow-amber)"
            />

            {/* J. Realistic 3D Glossy Spherical Helmet */}
            <path
              d="M92 105 C92 64 122 58 160 58 C198 58 228 64 228 105 C228 142 198 146 160 146 C122 146 92 142 92 105 Z"
              fill="url(#r-chassis-grad)"
              stroke="#e2e8f0"
              strokeWidth="2.5"
            />
            {/* Top Helmet Specular Arc Highlight */}
            <path
              d="M112 70 C128 62 160 62 188 64 C184 72 168 76 132 76 Z"
              fill="url(#r-chassis-highlight)"
            />

            {/* K. Glossy Deep Space Dark Visor Glass */}
            <path
              d="M104 104 C104 78 126 74 160 74 C194 74 216 78 216 104 C216 130 194 134 160 134 C126 134 104 130 104 104 Z"
              fill="url(#r-visor-glass)"
              stroke="#334155"
              strokeWidth="2"
            />

            {/* Visor Realistic Diagonal Glass Sheen */}
            <path
              d="M116 82 L148 82 L132 126 L108 126 Z"
              fill="#ffffff"
              fillOpacity="0.08"
            />
            <path
              d="M152 82 L162 82 L146 126 L138 126 Z"
              fill="#ffffff"
              fillOpacity="0.05"
            />

            {/* L. Expressive Digital Glowing Cyan LED Eyes */}
            <g>
              {/* Left Eye (Curved friendly pill) */}
              <rect
                x="124"
                y="94"
                width="22"
                height="16"
                rx="8"
                fill="#00d2ff"
                filter="url(#glow-cyan)"
              />
              <rect
                x="128"
                y="97"
                width="14"
                height="10"
                rx="5"
                fill="#ffffff"
              />

              {/* Right Eye (Curved friendly pill) */}
              <rect
                x="174"
                y="94"
                width="22"
                height="16"
                rx="8"
                fill="#00d2ff"
                filter="url(#glow-cyan)"
              />
              <rect
                x="178"
                y="97"
                width="14"
                height="10"
                rx="5"
                fill="#ffffff"
              />

              {/* Subtle Friendly Smile Curve on Visor */}
              <path
                d="M152 118 Q160 123 168 118"
                stroke="#00d2ff"
                strokeWidth="2.5"
                strokeLinecap="round"
                filter="url(#glow-cyan)"
              />
            </g>
          </svg>
        </div>

        {/* 4. Luxury Dark Glass Speech Bubble (Top Right 3D Layer) */}
        <div
          className="absolute -top-3 sm:top-2 right-0 sm:right-2 z-30 animate-float-badge-1"
          style={{ transform: "translateZ(55px)" }}
        >
          <div className="bg-surface/95 backdrop-blur-md border border-accentBorder px-4 py-2.5 rounded-2xl shadow-card max-w-[215px] flex items-start gap-2.5">
            <div className="p-1.5 rounded-lg bg-accentSoft border border-accentBorder text-accent-text shrink-0 mt-0.5">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-ink-text leading-snug">
                Just tell me what you want to automate...
              </p>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="w-1.5 h-1.5 rounded-full bg-status-ok animate-pulse" />
                <span className="text-[10px] font-bold text-accent-text uppercase tracking-wider">
                  AI Ready
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 5. Floating 3D Integration Icons (At Various Depths & Staggered Animations) */}
        {/* Email / Mail Badge (Top Left) */}
        <div
          className="absolute top-10 left-3 sm:left-6 z-20 animate-float-badge-1 group"
          style={{ transform: "translateZ(45px)" }}
        >
          <div className="bg-surface/95 backdrop-blur-md p-2.5 rounded-2xl shadow-card border border-border hover:border-accentBorder hover:scale-110 transition-all">
            <div className="w-8 h-8 rounded-xl ab-status-danger flex items-center justify-center shadow-xs">
              <Mail className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* WhatsApp Badge (Bottom Left) */}
        <div
          className="absolute bottom-16 left-0 sm:left-4 z-20 animate-float-badge-2 group"
          style={{ transform: "translateZ(40px)" }}
        >
          <div className="bg-surface/90 backdrop-blur-md p-2.5 rounded-2xl shadow-xl border border-border hover:border-accentBorder hover:scale-110 transition-all">
            <div className="w-8 h-8 rounded-xl bg-accentSoft border border-accentBorder flex items-center justify-center text-accent-text shadow-xs">
              <MessageCircle className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Web Form Badge (Top Right) */}
        <div
          className="absolute top-24 right-2 sm:right-6 z-20 animate-float-badge-3 group"
          style={{ transform: "translateZ(50px)" }}
        >
          <div className="bg-surface/95 backdrop-blur-md p-2.5 rounded-2xl shadow-card border border-border hover:border-accentBorder hover:scale-110 transition-all">
            <div className="w-8 h-8 rounded-xl ab-status-info flex items-center justify-center shadow-xs">
              <Globe className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Calendar / Tasks Badge (Bottom Right) */}
        <div
          className="absolute bottom-10 right-4 sm:right-8 z-20 animate-float-badge-4 group"
          style={{ transform: "translateZ(42px)" }}
        >
          <div className="bg-surface/95 backdrop-blur-md p-2.5 rounded-2xl shadow-card border border-border hover:border-accentBorder hover:scale-110 transition-all">
            <div className="w-8 h-8 rounded-xl ab-status-warn flex items-center justify-center shadow-xs">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* AI Bot / Tasks Badge (Center Left subtle) */}
        <div
          className="hidden sm:block absolute top-1/2 -left-3 z-20 animate-float-badge-5 group"
          style={{ transform: "translateZ(35px)" }}
        >
          <div className="bg-surface/95 backdrop-blur-md p-2 rounded-xl shadow-card border border-border hover:border-accentBorder hover:scale-110 transition-all">
            <div className="w-7 h-7 rounded-lg bg-accentSoft border border-accentBorder flex items-center justify-center text-accent-text shadow-xs">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HeroRobot3D;
