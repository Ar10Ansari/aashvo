import React from 'react';

/**
 * The hero illustration, cut into depth layers. Every layer is a full-size SVG on the same
 * 1440x270 canvas, so the layers line up when stacked and can drift apart on scroll.
 * Fills run past the bottom edge (y = 340) so a layer that drifts never shows a gap.
 */
const LayerSvg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg
    viewBox="0 0 1440 270"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="absolute inset-0 w-full h-full overflow-visible"
    preserveAspectRatio="xMidYMax slice"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

/** Warm horizon wash behind everything. */
export const SkyLayer: React.FC = () => (
  <LayerSvg>
    <defs>
      <linearGradient
        id="skyHorizonGrad"
        x1="720"
        y1="0"
        x2="720"
        y2="270"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stopColor="#F5F3ED" stopOpacity="0" />
        <stop offset="58%" stopColor="#EBE6DA" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#D7E3DC" stopOpacity="0.65" />
      </linearGradient>
    </defs>
    <rect y="-40" width="1440" height="380" fill="url(#skyHorizonGrad)" />
  </LayerSvg>
);

/** Sky glow: the wide soft bloom that sits behind the house and lifts gently on scroll. */
export const GlowLayer: React.FC = () => (
  <LayerSvg>
    <defs>
      <radialGradient id="ambientSunBloom" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#F3DCBA" stopOpacity="0.9" />
        <stop offset="38%" stopColor="#DFBF91" stopOpacity="0.42" />
        <stop offset="72%" stopColor="#D9B98C" stopOpacity="0.14" />
        <stop offset="100%" stopColor="#D9B98C" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="720" cy="128" r="230" fill="url(#ambientSunBloom)" />
  </LayerSvg>
);

/** The sun itself: a bright disc that starts hidden behind the house and climbs over the roof. */
export const SunLayer: React.FC = () => (
  <LayerSvg>
    <defs>
      <radialGradient id="sunCore" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFF6E0" stopOpacity="0.96" />
        <stop offset="58%" stopColor="#F6DDB5" stopOpacity="0.72" />
        <stop offset="100%" stopColor="#F3DCBA" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="720" cy="124" r="58" fill="url(#sunCore)" />
  </LayerSvg>
);

/** Far mountain ridge: the slowest land layer. */
export const FarHillsLayer: React.FC = () => (
  <LayerSvg>
    <path
      d="M0 176C260 144 460 184 720 150C980 116 1240 168 1440 144V340H0V176Z"
      fill="#3B5B4C"
      fillOpacity="0.18"
    />
  </LayerSvg>
);

/** Mid-ground ridge. */
export const MidRidgeLayer: React.FC = () => (
  <LayerSvg>
    <path
      d="M0 198C330 166 610 206 910 170C1170 139 1350 180 1440 188V340H0V198Z"
      fill="#244737"
      fillOpacity="0.38"
    />
  </LayerSvg>
);

// Canopy path, fill, opacity and an optional trunk [x, y, width, height] per tree.
const TREES: ReadonlyArray<readonly [string, string, number, (readonly number[])?]> = [
  [
    'M350 186 C332 186 324 162 332 140 C338 124 352 118 358 130 C366 116 382 126 382 148 C382 172 370 186 350 186 Z',
    '#1F3E2F',
    1,
    [352, 176, 3, 26],
  ],
  [
    'M408 192 C394 192 388 176 394 160 C399 148 412 146 418 158 C426 150 436 160 434 176 C432 188 420 192 408 192 Z',
    '#2B503E',
    1,
    [410, 182, 2.5, 20],
  ],
  [
    'M245 190 C235 190 230 172 238 156 C244 144 256 146 260 158 C268 152 276 164 274 178 C272 188 260 190 245 190 Z',
    '#3B5B4C',
    0.65,
  ],
  [
    'M1070 188 C1054 188 1046 166 1054 146 C1060 130 1074 128 1080 140 C1088 128 1102 138 1100 158 C1098 178 1086 188 1070 188 Z',
    '#1F3E2F',
    1,
    [1072, 178, 3, 24],
  ],
  [
    'M1018 194 C1006 194 1001 180 1007 166 C1012 156 1023 156 1028 166 C1035 160 1043 170 1040 182 C1038 192 1028 194 1018 194 Z',
    '#2B503E',
    1,
    [1020, 184, 2.5, 18],
  ],
  [
    'M1195 190 C1185 190 1180 172 1188 156 C1194 144 1206 146 1210 158 C1218 152 1226 164 1224 178 C1222 188 1210 190 1195 190 Z',
    '#3B5B4C',
    0.65,
  ],
];

/** Cypress and olive trees either side of the house. */
export const TreesLayer: React.FC = () => (
  <LayerSvg>
    <g opacity="0.92">
      {TREES.map(([d, fill, opacity, trunk]) => (
        <React.Fragment key={d}>
          <path d={d} fill={fill} opacity={opacity} />
          {trunk && (
            <rect
              x={trunk[0]}
              y={trunk[1]}
              width={trunk[2]}
              height={trunk[3]}
              rx={trunk[2] / 2}
              fill="#14291F"
            />
          )}
        </React.Fragment>
      ))}
    </g>
  </LayerSvg>
);

const vGrad = (
  id: string,
  stops: ReadonlyArray<readonly [string, string, number?]>,
  horizontal = false,
) => (
  <linearGradient id={id} x1="0" y1="0" x2={horizontal ? 1 : 0} y2={horizontal ? 0 : 1}>
    {stops.map(([offset, color, opacity]) => (
      <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity ?? 1} />
    ))}
  </linearGradient>
);

const vLines = (xs: readonly number[], y1: number, y2: number, stroke: string, width: number) =>
  xs.map((x) => <line key={x} x1={x} y1={y1} x2={x} y2={y2} stroke={stroke} strokeWidth={width} />);

/** The pavilion: the scene's focal point, lit from inside. */
export const HouseLayer: React.FC = () => (
  <LayerSvg>
    <defs>
      {vGrad('interiorAtriumGlow', [
        ['0%', '#FFFBF0', 0.96],
        ['65%', '#F9DFB2', 0.84],
        ['100%', '#E4B97B', 0.72],
      ])}
      {vGrad(
        'timberSoffit',
        [
          ['0%', '#8E673D'],
          ['50%', '#B88E5E'],
          ['100%', '#8E673D'],
        ],
        true,
      )}
      {vGrad('travertineStone', [
        ['0%', '#F3EFE6'],
        ['100%', '#DFD5C3'],
      ])}
      {vGrad('pavilionObsidian', [
        ['0%', '#1B3629'],
        ['100%', '#0E2017'],
      ])}
    </defs>
    {/* Upper mezzanine: glazing, privacy fins, cedar louvers, roof and oak soffit */}
    <rect x="614" y="88" width="212" height="28" rx="2" fill="url(#pavilionObsidian)" />
    <rect x="626" y="94" width="132" height="17" rx="1" fill="url(#interiorAtriumGlow)" />
    {vLines([670, 714], 94, 111, '#182F24', 1.2)}
    <g opacity="0.85">{vLines([768, 776, 784, 792, 800, 808], 93, 112, '#B88E5E', 1.5)}</g>
    <rect x="598" y="82" width="244" height="5" rx="2" fill="#0F2018" />
    <rect x="602" y="87" width="236" height="2.5" rx="1" fill="url(#timberSoffit)" />
    {/* Lower floor: structure, cantilevered roof with a specular edge, oak soffit */}
    <rect x="556" y="116" width="328" height="50" rx="2" fill="url(#pavilionObsidian)" />
    <rect x="530" y="110" width="380" height="6.5" rx="2" fill="#0B1912" />
    <rect x="534" y="110" width="372" height="1" rx="0.5" fill="#E8D2AF" fillOpacity="0.45" />
    <rect x="536" y="116.5" width="368" height="2.5" rx="1" fill="url(#timberSoffit)" />
    {/* Curtain glass, the entry atrium in a bronze frame, and mullions */}
    <rect x="572" y="122" width="120" height="40" rx="1.5" fill="url(#interiorAtriumGlow)" />
    <rect x="748" y="122" width="120" height="40" rx="1.5" fill="url(#interiorAtriumGlow)" />
    <rect
      x="702"
      y="122"
      width="36"
      height="40"
      rx="1.5"
      fill="#FFF7E2"
      fillOpacity="0.72"
      stroke="#C7A26F"
      strokeWidth="1"
    />
    {vLines([720], 122, 162, '#183024', 1)}
    {vLines([612, 652, 788, 828], 122, 162, '#183024', 1.2)}
    {/* Travertine plinth terrace */}
    <rect x="518" y="166" width="404" height="10" rx="2" fill="url(#travertineStone)" />
    <rect x="536" y="176" width="368" height="6" rx="1.5" fill="#C9BCAA" />
  </LayerSvg>
);

/** Foreground: the dark reflecting court and the warm shimmer the house throws on it. */
export const ForegroundLayer: React.FC = () => (
  <LayerSvg>
    <defs>
      {vGrad('waterReflectBasin', [
        ['0%', '#173226'],
        ['45%', '#234737'],
        ['100%', '#11241B'],
      ])}
      <linearGradient
        id="waterShimmer"
        x1="720"
        y1="184"
        x2="720"
        y2="270"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stopColor="#F6DDB5" stopOpacity="0.34" />
        <stop offset="55%" stopColor="#D9B98C" stopOpacity="0.14" />
        <stop offset="100%" stopColor="#D9B98C" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path
      d="M0 218C320 202 620 226 940 208C1180 194 1360 212 1440 216V340H0V218Z"
      fill="url(#waterReflectBasin)"
    />
    <ellipse cx="720" cy="212" rx="190" ry="26" fill="url(#waterShimmer)" />
  </LayerSvg>
);
