// Decorative cover plates. The adjacent heading names the story.
const plates = {
  "small-pull-requests-are-a-kindness": {
    paper: "#efbd62",
    ink: "#b93926",
    drawing: <g>
      <path d="M220 325V85m0 185c0-90 200-45 200-140V85" fill="none" stroke="#122842" strokeWidth="23"/>
      <circle cx="220" cy="310" r="36"/><circle cx="220" cy="90" r="36"/><circle cx="420" cy="90" r="36"/>
    </g>,
  },
  "same-questions-for-every-candidate": {
    paper: "#9bbdb5",
    ink: "#b83927",
    drawing: <g>
      <path d="M125 82h270v154H222l-67 55v-55h-30z"/>
      <path fill="#132844" d="M278 176h236v128h-28v50l-68-50H278z"/>
      <path stroke="#fff1d6" strokeWidth="15" d="M321 229h149m-149 32h85"/>
    </g>,
  },
  "publishing-the-salary-range": {
    paper: "#edaa8c",
    ink: "#a82e37",
    drawing: <g>
      <path d="M140 316V205h90v111zm130 0V140h90v176zm130 0V79h90v237z"/>
      <path stroke="#122842" strokeWidth="12" d="M105 318h430M138 152 485 41"/>
    </g>,
  },
  "what-support-taught-us-about-status-updates": {
    paper: "#b3c9da",
    ink: "#bc4025",
    drawing: <g>
      <path d="M122 102h396v211H122z"/>
      <path fill="#122842" d="m122 102 198 151 198-151z"/>
      <circle cx="485" cy="102" r="49" fill="#fff2d5"/>
    </g>,
  },
  "writing-things-down-across-time-zones": {
    paper: "#edc481",
    ink: "#b73e28",
    drawing: <g>
      <circle cx="235" cy="200" r="128"/><circle cx="405" cy="200" r="128" fill="#132844"/>
      <path d="M235 115v85l-54 36" stroke="#132844" strokeWidth="14" fill="none"/>
      <path d="M405 115v85l58 32" stroke="#fff1d6" strokeWidth="14" fill="none"/>
    </g>,
  },
  "a-design-system-is-decisions-you-stopped-re-arguing": {
    paper: "#94b7bc",
    ink: "#bc3b27",
    drawing: <g>
      <circle cx="243" cy="126" r="69"/><rect x="328" y="57" width="138" height="138" rx="23" fill="#122842"/>
      <path d="M174 343h138V205z" fill="#fff2d5"/><path d="m397 202 73 73-73 73-73-73z"/>
    </g>,
  },
  "threat-modeling-in-forty-minutes": {
    paper: "#bbb4d1",
    ink: "#cc492c",
    drawing: <g>
      <path d="m320 45 144 52v84q0 108-144 176-144-68-144-176V97z"/>
      <circle cx="320" cy="163" r="38" fill="#122842"/><path fill="#122842" d="M308 183h24l15 86h-54z"/>
    </g>,
  },
  "the-first-week-is-a-handoff-not-a-test": {
    paper: "#e9a895",
    ink: "#c2472d",
    drawing: <g>
      <path fill="#132844" d="M188 325V67h245v258z"/><path d="m188 67 154 44v254l-154-40z"/>
      <circle cx="309" cy="228" r="11" fill="#132844"/><path d="M374 325h59l147 66H401z" fill="#fff2d5"/>
    </g>,
  },
};

export function ArticleCover({ slug }: { slug: string }) {
  const plate = Object.hasOwn(plates, slug)
    ? plates[slug as keyof typeof plates]
    : Object.values(plates)[0];

  return (
    <svg aria-hidden="true" viewBox="0 0 640 400" className="block w-full" fill={plate.ink}>
      <rect width="640" height="400" fill={plate.paper} />
      <circle cx="320" cy="200" r="188" fill="#fff5d9" opacity=".32" />
      <path d="M0 328h640M0 72h640M116 0v400M524 0v400" stroke="#122842" opacity=".13" />
      {plate.drawing}
    </svg>
  );
}
