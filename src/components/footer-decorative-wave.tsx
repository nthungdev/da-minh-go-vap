import { cn } from "@/utils/common";

interface FooterDecorativeWaveProps {
  className?: string;
}

/**
 * Remastered decorative layered wave graphic placed directly above the primary footer.
 * The base wave uses `currentColor` (`text-primary`) to blend seamlessly into `bg-primary`.
 */
export function FooterDecorativeWave({ className }: FooterDecorativeWaveProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1440 278"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn(
        "pointer-events-none -mb-px block h-auto w-full text-primary select-none",
        className,
      )}
    >
      {/* Base wave extending flush to the bottom edge using currentColor (#0b6f7f) */}
      <path
        fill="currentColor"
        d="M0 98 C145 76 335 80 560 116 C790 153 965 186 1135 186 C1258 186 1360 164 1440 128 L1440 278 L0 278 Z"
      />

      {/* Upper-right tapered wisp (dark shadow underside and mid-teal edge) */}
      <path
        fill="var(--color-chill-950, #023d4a)"
        d="M995 182 C1142 182 1265 153 1368 96 C1276 161 1148 188 1000 183 Z"
      />
      <path
        fill="var(--color-chill-900, #0e5b6b)"
        d="M1015 181 C1146 179 1268 148 1368 96 C1272 153 1144 180 1018 179 Z"
      />

      {/* Lower-left layered wave ribbons */}
      <path
        fill="var(--color-keppel-400, #58b09c)"
        d="M0 98 C145 74 330 78 585 119 C612 123 632 127 652 132 C405 92 175 84 0 112 Z"
      />
      <path
        fill="var(--color-chill-900, #0e5b6b)"
        d="M0 118 C155 90 340 91 560 120 C345 98 155 100 0 127 Z"
      />
      <path
        fill="var(--color-chill-4, #70c7d0)"
        fillOpacity="0.82"
        d="M0 130 C165 98 365 97 622 134 C648 138 666 141 684 146 C420 107 185 106 0 142 Z"
      />
      <path
        fill="var(--color-chill-950, #023d4a)"
        d="M0 142 C165 108 380 109 642 147 C670 151 694 156 716 162 C448 123 190 122 0 163 Z"
      />
      <path
        fill="var(--color-chill-900, #0e5b6b)"
        d="M0 163 C185 125 415 126 655 158 C418 133 190 132 0 171 Z"
      />

      {/* Lower-right sweeping cyan and dark shadow ribbons */}
      <path
        fill="var(--color-chill-4, #70c7d0)"
        fillOpacity="0.82"
        d="M612 140 C772 184 965 256 1165 256 C1272 256 1365 244 1440 222 L1440 234 C1365 257 1270 267 1165 266 C958 265 768 192 608 143 Z"
      />
      <path
        fill="var(--color-chill-950, #023d4a)"
        d="M690 156 C842 188 994 228 1155 229 C1268 230 1362 212 1440 183 L1440 192 C1362 221 1266 238 1152 237 C988 235 838 193 684 159 Z"
      />
      <path
        fill="var(--color-chill-950, #023d4a)"
        d="M745 170 C902 211 1034 242 1175 243 C1280 244 1368 230 1440 204 L1440 212 C1368 238 1278 252 1172 251 C1026 250 894 217 738 173 Z"
      />

      {/* High arch and continuous right-trough sweep */}
      <path
        fill="var(--color-chill-950, #023d4a)"
        d="M40 84 C150 6 272 -6 420 34 C548 68 662 112 775 148 C652 122 522 92 382 58 C252 24 148 21 40 84 Z"
      />
      <path
        fill="var(--color-chill-700, #008596)"
        d="M40 84 C150 5 272 -7 420 33 C564 71 702 120 865 158 C710 128 555 88 404 50 C264 13 150 15 40 84 Z"
      />
      <path
        fill="var(--color-keppel-500, #3a9280)"
        d="M715 130 C845 162 968 182 1105 186 C1240 190 1345 172 1440 132 L1440 174 C1335 208 1228 217 1098 209 C958 200 838 168 715 130 Z"
      />
      <path
        fill="var(--color-keppel-400, #58b09c)"
        d="M40 84 C150 3 272 -9 420 31 C608 80 806 160 1032 182 C1192 197 1325 174 1440 124 L1440 143 C1325 188 1188 206 1025 190 C798 168 598 92 412 44 C268 9 150 12 40 84 Z"
      />

      {/* Pale-mint highlight ribbon slicing through the center crossing */}
      <path
        fill="var(--color-chill-1, #daf2f3)"
        d="M168 113 C330 105 495 117 680 149 C845 178 995 206 1145 208 C1235 209 1308 197 1364 174 C1310 203 1232 217 1142 216 C990 214 840 184 676 155 C492 123 330 110 168 113 Z"
      />
    </svg>
  );
}
