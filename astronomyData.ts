export type Language = "uz" | "en";

export type SimulationMode =
  | "solar_system"
  | "milky_way"
  | "black_hole"
  | "moon_phases"
  | "hr_diagram"
  | "exoplanet_transit";

export interface CelestialBody {
  id: string;
  name: Record<Language, string>;
  category: Record<Language, string>;
  color: string;
  accentColor: string;
  radiusPx: number;
  orbitRadiusPx: number;
  distanceAU: number;
  orbitalPeriodDays: number;
  orbitalVelocityKms: number;
  tempK: number;
  massDisplay: string;
  diameterKm: number;
  eccentricity: number;
  axialTiltDeg: number;
  moonsCount: number;
  hasRing?: boolean;
  summary: Record<Language, string>;
  keyFormula: string;
}

export interface AstronomyLesson {
  id: string;
  number: string;
  title: Record<Language, string>;
  subtitle: Record<Language, string>;
  durationMin: number;
  level: Record<Language, string>;
  image?: string;
  simMode: SimulationMode;
  focusBodyId?: string;
  moonAngleDeg?: number;
  stellarMassSolar?: number;
  planetRadiusEarth?: number;
  formula: string;
  formulaLabel: Record<Language, string>;
  concepts: Record<Language, string[]>;
  tutorPrompt: Record<Language, string>;
}

export const CELESTIAL_BODIES: CelestialBody[] = [
  {
    id: "sun",
    name: { uz: "Quyosh", en: "Sun" },
    category: { uz: "G2V sariq karlik yulduz", en: "G2V Yellow Dwarf Star" },
    color: "#F59E0B",
    accentColor: "#FDE68A",
    radiusPx: 26,
    orbitRadiusPx: 0,
    distanceAU: 0,
    orbitalPeriodDays: 0,
    orbitalVelocityKms: 0,
    tempK: 5778,
    massDisplay: "1.989 × 10³⁰ kg",
    diameterKm: 1392700,
    eccentricity: 0,
    axialTiltDeg: 7.25,
    moonsCount: 0,
    summary: {
      uz: "Quyosh tizimi massasining 99.86% qismini tashkil etuvchi markaziy yulduz. Yadroda soniyasiga 600 mln tonna vodorod geliyga aylanadi.",
      en: "Contains 99.86% of the Solar System's mass. Fuses 600 million tons of hydrogen into helium every second in its core.",
    },
    keyFormula: "L = 4πR²σT⁴",
  },
  {
    id: "mercury",
    name: { uz: "Merkuriy", en: "Mercury" },
    category: { uz: "Toshli ichki sayyora", en: "Terrestrial Planet" },
    color: "#94A3B8",
    accentColor: "#CBD5E1",
    radiusPx: 5,
    orbitRadiusPx: 62,
    distanceAU: 0.39,
    orbitalPeriodDays: 88,
    orbitalVelocityKms: 47.36,
    tempK: 440,
    massDisplay: "3.301 × 10²³ kg",
    diameterKm: 4879,
    eccentricity: 0.2056,
    axialTiltDeg: 0.03,
    moonsCount: 0,
    summary: {
      uz: "Quyoshga eng yaqin va eng tez harakatlanuvchi sayyora. Atmosferasi deyarli yo'qligi sabab harorat keskin o'zgaradi.",
      en: "Closest and fastest planet around the Sun. Lacks a substantial atmosphere, causing extreme day-night temperature swings.",
    },
    keyFormula: "v = √(GM / r)",
  },
  {
    id: "venus",
    name: { uz: "Venera", en: "Venus" },
    category: { uz: "Toshli sayyora", en: "Terrestrial Planet" },
    color: "#EAB308",
    accentColor: "#FEF08A",
    radiusPx: 7.5,
    orbitRadiusPx: 92,
    distanceAU: 0.72,
    orbitalPeriodDays: 224.7,
    orbitalVelocityKms: 35.02,
    tempK: 737,
    massDisplay: "4.867 × 10²⁴ kg",
    diameterKm: 12104,
    eccentricity: 0.0067,
    axialTiltDeg: 177.4,
    moonsCount: 0,
    summary: {
      uz: "Zich CO₂ atmosferasi tufayli kuchli issiqxona effekti yuz bergan eng issiq sayyora. O'z o'qi atrofida teskari yo'nalishda aylanadi.",
      en: "Hottest planet due to a runaway CO₂ greenhouse effect. Rotates in retrograde motion opposite to most planets.",
    },
    keyFormula: "T_eq = T_☉ √(R_☉ / 2a) (1 - A)^(1/4)",
  },
  {
    id: "earth",
    name: { uz: "Yer", en: "Earth" },
    category: { uz: "Hayot mavjud toshli sayyora", en: "Habitable Terrestrial Planet" },
    color: "#0EA5E9",
    accentColor: "#38BDF8",
    radiusPx: 8,
    orbitRadiusPx: 128,
    distanceAU: 1.0,
    orbitalPeriodDays: 365.25,
    orbitalVelocityKms: 29.78,
    tempK: 288,
    massDisplay: "5.972 × 10²⁴ kg",
    diameterKm: 12742,
    eccentricity: 0.0167,
    axialTiltDeg: 23.44,
    moonsCount: 1,
    summary: {
      uz: "Yuzasida suyuq suv va himoya magnit maydoniga ega yagona ma'lum sayyora. 23.44° o'q og'ishi fasllar almashinuvini ta'minlaydi.",
      en: "Only known world with liquid surface oceans and a protective magnetosphere. Its 23.44° axial tilt drives the seasons.",
    },
    keyFormula: "T² = a³ (Kepler III)",
  },
  {
    id: "mars",
    name: { uz: "Mars", en: "Mars" },
    category: { uz: "Toshli sayyora", en: "Terrestrial Planet" },
    color: "#EF4444",
    accentColor: "#FCA5A5",
    radiusPx: 6,
    orbitRadiusPx: 168,
    distanceAU: 1.52,
    orbitalPeriodDays: 687,
    orbitalVelocityKms: 24.07,
    tempK: 210,
    massDisplay: "6.417 × 10²³ kg",
    diameterKm: 6779,
    eccentricity: 0.0934,
    axialTiltDeg: 25.19,
    moonsCount: 2,
    summary: {
      uz: "Temir oksidi tufayli qizil ko'rinuvchi sayyora. Unda Quyosh tizimidagi eng baland tog' — Olimp (21.9 km) joylashgan.",
      en: "Known as the Red Planet due to iron oxide dust. Home to Olympus Mons, the tallest volcano in the Solar System (21.9 km).",
    },
    keyFormula: "g = GM / R² = 3.72 m/s²",
  },
  {
    id: "jupiter",
    name: { uz: "Yupiter", en: "Jupiter" },
    category: { uz: "Gaz giganti", en: "Gas Giant" },
    color: "#D97706",
    accentColor: "#FCD34D",
    radiusPx: 16,
    orbitRadiusPx: 235,
    distanceAU: 5.2,
    orbitalPeriodDays: 4333,
    orbitalVelocityKms: 13.07,
    tempK: 165,
    massDisplay: "1.898 × 10²⁷ kg",
    diameterKm: 139820,
    eccentricity: 0.0489,
    axialTiltDeg: 3.13,
    moonsCount: 95,
    summary: {
      uz: "Eng yirik sayyora: massasi qolgan barcha sayyoralar yig'indisidan 2.5 barobar katta. Katta Qizil Dog' — asrlar davomida tinmayotgan antitsiklon.",
      en: "Largest planet, 2.5× more massive than all other planets combined. Features the Great Red Spot, a centuries-old storm.",
    },
    keyFormula: "v_esc = √(2GM / R) = 59.5 km/s",
  },
  {
    id: "saturn",
    name: { uz: "Saturn", en: "Saturn" },
    category: { uz: "Halqali gaz giganti", en: "Ringed Gas Giant" },
    color: "#EAB308",
    accentColor: "#FDE047",
    radiusPx: 13.5,
    orbitRadiusPx: 298,
    distanceAU: 9.58,
    orbitalPeriodDays: 10759,
    orbitalVelocityKms: 9.68,
    tempK: 134,
    massDisplay: "5.683 × 10²⁶ kg",
    diameterKm: 116460,
    eccentricity: 0.0565,
    axialTiltDeg: 26.73,
    moonsCount: 146,
    hasRing: true,
    summary: {
      uz: "Muz va tosh bo'laklaridan tashkil topgan keng halqa tizimi bilan mashhur. O'rtacha zichligi suvnikidan ham past (0.687 g/sm³).",
      en: "Famed for its vast icy ring system. Its mean density (0.687 g/cm³) is lower than liquid water.",
    },
    keyFormula: "R_Roche ≈ 2.44 R_p (ρ_p / ρ_m)^(1/3)",
  },
  {
    id: "uranus",
    name: { uz: "Uran", en: "Uranus" },
    category: { uz: "Muz giganti", en: "Ice Giant" },
    color: "#06B6D4",
    accentColor: "#67E8F9",
    radiusPx: 10,
    orbitRadiusPx: 356,
    distanceAU: 19.22,
    orbitalPeriodDays: 30687,
    orbitalVelocityKms: 6.8,
    tempK: 76,
    massDisplay: "8.681 × 10²⁵ kg",
    diameterKm: 50724,
    eccentricity: 0.0457,
    axialTiltDeg: 97.77,
    moonsCount: 28,
    summary: {
      uz: "97.77° ga og'gan holda go'yo yonboshlab aylanadigan muz giganti. Atmosferasidagi metan gazi unga moviy tus beradi.",
      en: "An ice giant tilted 97.77°, rolling along its orbital plane. Atmospheric methane absorbs red light, giving it a cyan hue.",
    },
    keyFormula: "F = G M₁ M₂ / r²",
  },
  {
    id: "neptune",
    name: { uz: "Neptun", en: "Neptune" },
    category: { uz: "Muz giganti", en: "Ice Giant" },
    color: "#3B82F6",
    accentColor: "#93C5FD",
    radiusPx: 9.8,
    orbitRadiusPx: 410,
    distanceAU: 30.05,
    orbitalPeriodDays: 60190,
    orbitalVelocityKms: 5.43,
    tempK: 72,
    massDisplay: "1.024 × 10²⁶ kg",
    diameterKm: 49244,
    eccentricity: 0.0113,
    axialTiltDeg: 28.32,
    moonsCount: 16,
    summary: {
      uz: "Matematik hisob-kitoblar orqali oldindan bashorat qilinib topilgan birinchi sayyora. Shamol tezligi 2,100 km/soat gacha yetadi.",
      en: "First planet predicted mathematically before telescopic observation. Hosts supersonic winds reaching 2,100 km/h.",
    },
    keyFormula: "Δa → T = 164.8 yr",
  },
];

export const ASTRONOMY_LESSONS: AstronomyLesson[] = [
  {
    id: "kepler-orbits",
    number: "01",
    title: {
      uz: "Kepler qonunlari va Quyosh tizimi",
      en: "Kepler's Laws & Orbital Mechanics",
    },
    subtitle: {
      uz: "Sayyoralarning ellipslar bo'ylab harakati va orbital tezlik",
      en: "Elliptical orbits, orbital velocities, and planetary periods",
    },
    durationMin: 12,
    level: { uz: "Boshlang'ich", en: "Foundations" },
    simMode: "solar_system",
    focusBodyId: "earth",
    formula: "T² = a³",
    formulaLabel: {
      uz: "T — davr (yil), a — katta yarim o'q (a.b.)",
      en: "T = orbital period (yr), a = semi-major axis (AU)",
    },
    concepts: {
      uz: [
        "Sayyoralar Quyosh atrofida ellips orbita bo'ylab harakatlanadi",
        "Quyoshga yaqinlashganda (perigeliy) tezlik ortadi",
        "Masofa ortishi bilan orbital davr kubik ildizga nisbatan o'sadi",
      ],
      en: [
        "Planets orbit the Sun in ellipses with the Sun at one focus",
        "Orbital speed increases near perihelion (equal areas in equal times)",
        "Period squared scales with semi-major axis cubed",
      ],
    },
    tutorPrompt: {
      uz: "Keplerning 3 ta qonunini hozirgi Quyosh tizimi simulyatsiyasi misolida, Yer va Yupiter farqi bilan tushuntirib ber.",
      en: "Explain Kepler's three laws using the Solar System simulator, comparing Earth and Jupiter.",
    },
  },
  {
    id: "moon-eclipses",
    number: "02",
    title: {
      uz: "Oy fazalari va Tutilish mexanikasi",
      en: "Lunar Phases & Eclipse Geometry",
    },
    subtitle: {
      uz: "Yangi oydan To'lin oygacha va Quyosh-Oy tutilish shartlari",
      en: "Phase angles, umbra/penumbra shadows, and syzygy alignment",
    },
    durationMin: 10,
    level: { uz: "Boshlang'ich", en: "Foundations" },
    simMode: "moon_phases",
    moonAngleDeg: 135,
    formula: "θ = (t / 29.53) × 360°",
    formulaLabel: {
      uz: "Sinodik oy davri = 29.53 sutka",
      en: "Synodic lunar month = 29.53 days",
    },
    concepts: {
      uz: [
        "Oy fazalari Yer soyasi tufayli emas, Quyosh yoritish burchagi sababli o'zgaradi",
        "To'lin oy (180°) va Yangi oy (0°) tutilishlar uchun zarur holat",
        "Oy orbitasi ekliptikaga 5.14° og'gani uchun har oyda tutilish bo'lmaydi",
      ],
      en: [
        "Moon phases result from viewing geometry, not Earth's shadow",
        "Full Moon (180°) and New Moon (0°) align for lunar/solar eclipses",
        "5.14° orbital inclination prevents eclipses every month",
      ],
    },
    tutorPrompt: {
      uz: "Oy fazalari qanday almashishini va nega har oyda Quyosh tutilishi bo'lmasligini tushuntirib ber.",
      en: "Explain how lunar phases work and why eclipses do not happen every single month.",
    },
  },
  {
    id: "stellar-evolution",
    number: "03",
    title: {
      uz: "Yulduzlar hayoti va G-R diagrammasi",
      en: "Stellar Evolution & the H-R Diagram",
    },
    subtitle: {
      uz: "Massa, spektral sinflar (OBAFGKM) va yulduzlar taqdiri",
      en: "Mass-luminosity relation, spectral types, and stellar lifetimes",
    },
    durationMin: 15,
    level: { uz: "O'rta", en: "Intermediate" },
    simMode: "hr_diagram",
    stellarMassSolar: 1.0,
    formula: "L / L_☉ ≈ (M / M_☉)³·⁵",
    formulaLabel: {
      uz: "Yulduz massasi yorqinlik va umr davomiyligini belgilaydi",
      en: "Stellar mass governs both luminosity and nuclear lifespan",
    },
    concepts: {
      uz: [
        "Bosh ketma-ketlikda yulduzlar vodorod sintez qiladi",
        "O-sinf yulduzlari issiq va ko'k (>30,000 K), M-sinf esa salqin va qizil",
        "Massiv yulduzlar yoqilg'ini tez sarflab o'ta yangi portlashi bilan tugaydi",
      ],
      en: [
        "Main sequence stars fuse hydrogen into helium in hydrostatic equilibrium",
        "Spectral classes O-B-A-F-G-K-M run from hottest blue to coolest red",
        "High-mass stars burn rapidly and end in core-collapse supernovae",
      ],
    },
    tutorPrompt: {
      uz: "Gertsshprung-Ressel (G-R) diagrammasini qanday o'qish kerak? Quyosh (1 M☉) va 15 M☉ yulduz taqdirini taqqosla.",
      en: "How do we read the Hertzsprung-Russell diagram? Compare the fate of a 1 M☉ star like the Sun with a 15 M☉ star.",
    },
  },
  {
    id: "exoplanet-transit",
    number: "04",
    title: {
      uz: "Ekzosayyoralar va Hayot zonasi",
      en: "Exoplanet Transits & Habitable Zones",
    },
    subtitle: {
      uz: "Tranzit fotometriyasi orqali uzoq dunyolarni kashf etish",
      en: "Detecting distant worlds via starlight dimming curves",
    },
    durationMin: 14,
    level: { uz: "O'rta", en: "Intermediate" },
    image: "/src/assets/images/exoplanet_habitable_zone_1797564396149.jpg",
    simMode: "exoplanet_transit",
    planetRadiusEarth: 2.2,
    formula: "ΔF = (R_p / R_*)²",
    formulaLabel: {
      uz: "Yorug'lik pasayish chuqurligi sayyora radiusini aniqlaydi",
      en: "Transit flux dip reveals the planet-to-star radius ratio",
    },
    concepts: {
      uz: [
        "Sayyora yulduz oldidan o'tganda yulduz yorqinligi biroz kamayadi",
        "Tushish chuqurligi sayyora o'lchamiga kvadratik bog'liq",
        "Suyuq suv saqlanishi mumkin bo'lgan hudud Hayot zonasi deyiladi",
      ],
      en: [
        "A transiting planet blocks a tiny fraction of its host star's flux",
        "Transit depth scales with the square of the planet's radius",
        "The habitable zone permits liquid water on a rocky surface",
      ],
    },
    tutorPrompt: {
      uz: "Olimlar ekzosayyorani ko'rmasdan turib, tranzit yorug'lik egri chizig'idan uning hajmi va orbitasini qanday hisoblaydi?",
      en: "How do astronomers determine an exoplanet's radius and orbit from a transit light curve without directly imaging it?",
    },
  },
  {
    id: "black-holes",
    number: "05",
    title: {
      uz: "Qora tuynuklar va Umumnisbiylik",
      en: "Black Holes & General Relativity",
    },
    subtitle: {
      uz: "Hodisalar gorizonti, akkretsiya diski va gravitatsion linza",
      en: "Event horizons, relativistic accretion, and spacetime curvature",
    },
    durationMin: 16,
    level: { uz: "Chuqurlashtirilgan", en: "Advanced" },
    image: "/src/assets/images/black_hole_accretion_1797564394738.jpg",
    simMode: "black_hole",
    stellarMassSolar: 30,
    formula: "R_s = 2GM / c²",
    formulaLabel: {
      uz: "Shvartsshild radiusi — yorug'lik qocholmaydigan chegara",
      en: "Schwarzschild radius — boundary of no return",
    },
    concepts: {
      uz: [
        "Yulduz yadro yoqilg'isi tugagach, gravitatsion kollaps qora tuynuk yaratishi mumkin",
        "Hodisalar gorizontida ikkinchi kosmik tezlik yorug'lik tezligiga teng",
        "Akkretsiya diski rentgen nurlanishining kuchli manbaidir",
      ],
      en: [
        "Core collapse of massive stars (>20 M☉) can form stellar-mass black holes",
        "At the event horizon, escape velocity equals the speed of light",
        "Superheated gas in accretion disks emits intense X-ray radiation",
      ],
    },
    tutorPrompt: {
      uz: "Qora tuynukning hodisalar gorizonti, Shvartsshild radiusi va vaqt sekinlashuvini oddiy va aniq tushuntirib ber.",
      en: "Explain the event horizon, Schwarzschild radius, and gravitational time dilation around a black hole clearly.",
    },
  },
  {
    id: "cosmology-galaxies",
    number: "06",
    title: {
      uz: "Galaktikalar va Somon Yo'li 3D",
      en: "Galaxies & The Milky Way 3D",
    },
    subtitle: {
      uz: "Spiral tarmoqlar, Sagittarius A* va Koinot kengayishi",
      en: "Spiral arms, Sagittarius A*, and cosmic expansion",
    },
    durationMin: 18,
    level: { uz: "Chuqurlashtirilgan", en: "Advanced" },
    image: "/src/assets/images/spiral_galaxy_deep_space_1797564394693.jpg",
    simMode: "milky_way",
    focusBodyId: "sun",
    formula: "v = H₀ · d",
    formulaLabel: {
      uz: "H₀ ≈ 70 km/s/Mpk — Xabbl doimiysi",
      en: "H₀ ≈ 70 km/s/Mpc — Hubble constant",
    },
    concepts: {
      uz: [
        "Uzoq galaktikalar spektrida qizil siljish koinot kengayishini isbotlaydi",
        "Relikt mikroto'lqin nurlanish (CMB) 380,000 yoshdagi Koinot aksi",
        "Qorong'u materiya va qorong'u energiya Koinotning ~95% qismini egallaydi",
      ],
      en: [
        "Cosmological redshift shows space itself is expanding between galaxies",
        "Cosmic Microwave Background is thermal light from 380,000 years post-Big Bang",
        "Dark matter and dark energy comprise ~95% of the universe's energy budget",
      ],
    },
    tutorPrompt: {
      uz: "Xabbl qonuni, qizil siljish va qorong'u energiya Koinot kelajagiga qanday ta'sir qilishini tushuntir.",
      en: "Explain Hubble's law, redshift, and how dark energy shapes the expansion and fate of the universe.",
    },
  },
];

export const HR_REFERENCE_STARS: Array<{
  name: string;
  tempK: number;
  lumSolar: number;
  type: "ms" | "giant" | "supergiant" | "wd";
  color: string;
}> = [
  { name: "Sirius B", tempK: 25200, lumSolar: 0.056, type: "wd", color: "#BAE6FD" },
  { name: "Procyon B", tempK: 7740, lumSolar: 0.00055, type: "wd", color: "#E0F2FE" },
  { name: "Proxima Cen", tempK: 3042, lumSolar: 0.0017, type: "ms", color: "#F87171" },
  { name: "Barnard's Star", tempK: 3134, lumSolar: 0.0035, type: "ms", color: "#FB7185" },
  { name: "Alpha Cen B", tempK: 5260, lumSolar: 0.5, type: "ms", color: "#FBBF24" },
  { name: "Quyosh / Sun", tempK: 5778, lumSolar: 1.0, type: "ms", color: "#FDE047" },
  { name: "Sirius A", tempK: 9940, lumSolar: 25.4, type: "ms", color: "#E0F2FE" },
  { name: "Vega", tempK: 9602, lumSolar: 40.1, type: "ms", color: "#BAE6FD" },
  { name: "Spica", tempK: 25300, lumSolar: 20512, type: "ms", color: "#60A5FA" },
  { name: "Aldebaran", tempK: 3910, lumSolar: 439, type: "giant", color: "#FB923C" },
  { name: "Arcturus", tempK: 4286, lumSolar: 170, type: "giant", color: "#F97316" },
  { name: "Betelgeuse", tempK: 3600, lumSolar: 126000, type: "supergiant", color: "#EF4444" },
  { name: "Rigel", tempK: 12100, lumSolar: 120000, type: "supergiant", color: "#93C5FD" },
];
