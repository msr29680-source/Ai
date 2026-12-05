export interface AircraftSpec {
  id: string;
  name: string;
  origin: string;
  generation: string;
  role: string;
  firstFlight: string;
  propulsion: string;
  maxMach: string;
  combatRadiusKm: number;
  serviceCeilingM: number;
  wingDesign: string;
  avionicsHighlight: string;
  summary: string;
  studioPresetId: 'delta_fighter' | 'twin_jet';
}

export const AIRCRAFT_CATALOG: AircraftSpec[] = [
  {
    id: 'mig-29',
    name: 'MiG-29 Fulcrum',
    origin: 'USSR / Russia',
    generation: '4th Generation',
    role: 'Air Superiority Fighter',
    firstFlight: '1977',
    propulsion: '2x Klimov RD-33 afterburning turbofans',
    maxMach: '2.25',
    combatRadiusKm: 700,
    serviceCeilingM: 18000,
    wingDesign: 'Swept blended wing-body with leading-edge root extensions (LERX)',
    avionicsHighlight: 'IRST optical-radar search & helmet-mounted sight integration',
    summary:
      'Designed for high agility and short-field operations, featuring dorsal auxiliary air intakes and dual vertical stabilizers.',
    studioPresetId: 'twin_jet',
  },
  {
    id: 'f-16',
    name: 'F-16 Fighting Falcon',
    origin: 'United States',
    generation: '4th / 4.5 Generation',
    role: 'Multirole Fighter',
    firstFlight: '1974',
    propulsion: '1x F110-GE-129 / F100-PW-229 turbofan',
    maxMach: '2.05',
    combatRadiusKm: 550,
    serviceCeilingM: 15240,
    wingDesign: 'Cropped delta-blended wing with forebody strakes & relaxed static stability',
    avionicsHighlight: 'Quad-redundant digital fly-by-wire & AESA radar (Block 70)',
    summary:
      'Pioneered relaxed static stability with fly-by-wire control, frameless bubble canopy visibility, and 9G sustained maneuvering.',
    studioPresetId: 'delta_fighter',
  },
  {
    id: 'f-22',
    name: 'F-22 Raptor',
    origin: 'United States',
    generation: '5th Generation',
    role: 'Air Dominance Stealth Fighter',
    firstFlight: '1997',
    propulsion: '2x Pratt & Whitney F119-PW-100 thrust-vectoring turbofans',
    maxMach: '2.25',
    combatRadiusKm: 850,
    serviceCeilingM: 19812,
    wingDesign: 'Clipped diamond-delta planform with chined radar-absorbent fuselage',
    avionicsHighlight: 'AN/APG-77 AESA radar, sensor fusion & 2D pitch thrust vectoring',
    summary:
      'Combines low-observable airframe shaping, Mach 1.8+ supercruise without afterburners, and extreme post-stall pitch authority.',
    studioPresetId: 'twin_jet',
  },
  {
    id: 'f-35',
    name: 'F-35 Lightning II',
    origin: 'United States & Partners',
    generation: '5th Generation',
    role: 'Stealth Multirole Fighter',
    firstFlight: '2006',
    propulsion: '1x Pratt & Whitney F135-PW-100 high-thrust turbofan',
    maxMach: '1.60',
    combatRadiusKm: 1239,
    serviceCeilingM: 15240,
    wingDesign: 'Trapezoidal stealth planform with diverterless supersonic inlets (DSI)',
    avionicsHighlight: 'AN/APG-81 AESA, 360-deg Electro-Optical Distributed Aperture System (DAS)',
    summary:
      'Built around deep multi-domain sensor fusion, helmet-mounted display projection, and diverterless supersonic intake geometry.',
    studioPresetId: 'delta_fighter',
  },
  {
    id: 'su-30',
    name: 'Su-30 Flanker-C/H',
    origin: 'Russia',
    generation: '4.5 Generation',
    role: 'Twin-Seat Heavy Multirole Fighter',
    firstFlight: '1989',
    propulsion: '2x Saturn AL-31FP thrust-vectoring turbofans',
    maxMach: '2.00',
    combatRadiusKm: 1500,
    serviceCeilingM: 17300,
    wingDesign: 'Integrated aerodynamic layout with foreplanes (canards) on MKI/SM variants',
    avionicsHighlight: 'N011M Bars PESA radar & dual-crew mission coordination',
    summary:
      'Long-range twin-engine platform noted for high fuel fraction, super-maneuverability, and tandem cockpit workload sharing.',
    studioPresetId: 'twin_jet',
  },
  {
    id: 'su-35',
    name: 'Su-35S Flanker-E',
    origin: 'Russia',
    generation: '4++ Generation',
    role: 'Air Superiority Fighter',
    firstFlight: '2008',
    propulsion: '2x Saturn AL-41F1S 3D thrust-vectoring turbofans',
    maxMach: '2.25',
    combatRadiusKm: 1600,
    serviceCeilingM: 18000,
    wingDesign: 'Refined blended wing-body with digital quadruple fly-by-wire',
    avionicsHighlight: 'Irbis-E PESA radar & OLS-35 infrared search-and-track',
    summary:
      'Single-seat evolution eliminating canards in favor of 3D thrust-vectoring nozzles and upgraded composite airframe weight savings.',
    studioPresetId: 'twin_jet',
  },
  {
    id: 'rafale',
    name: 'Dassault Rafale',
    origin: 'France',
    generation: '4.5 Generation',
    role: 'Omnirole Fighter',
    firstFlight: '1986',
    propulsion: '2x Snecma M88-2 modular turbofans',
    maxMach: '1.80',
    combatRadiusKm: 1850,
    serviceCeilingM: 15235,
    wingDesign: 'Close-coupled canard-delta wing with composite structure',
    avionicsHighlight: 'RBE2 AA AESA radar, SPECTRA electronic suite & Front Sector Optronics',
    summary:
      'Compact twin-engine delta-canard airframe engineered for carrier and land omnirole missions with extensive radar-absorbent composites.',
    studioPresetId: 'delta_fighter',
  },
  {
    id: 'typhoon',
    name: 'Eurofighter Typhoon',
    origin: 'European Consortium',
    generation: '4.5 Generation',
    role: 'Air Superiority & Multirole Fighter',
    firstFlight: '1994',
    propulsion: '2x Eurojet EJ200 afterburning turbofans',
    maxMach: '2.00',
    combatRadiusKm: 1389,
    serviceCeilingM: 19812,
    wingDesign: 'Long-coupled delta-canard with 82% carbon-fiber & composite skin',
    avionicsHighlight: 'CAPTOR-E AESA radar, PIRATE IRST & DASS defensive suite',
    summary:
      'Deliberately unstable delta-canard geometry delivering supersonic agility, high thrust-to-weight ratio, and supercruise capability.',
    studioPresetId: 'delta_fighter',
  },
  {
    id: 'j-10',
    name: 'Chengdu J-10 Vigorous Dragon',
    origin: 'China',
    generation: '4.5 Generation',
    role: 'Light/Medium Multirole Fighter',
    firstFlight: '1998',
    propulsion: '1x WS-10B / AL-31FN turbofan',
    maxMach: '1.80',
    combatRadiusKm: 1250,
    serviceCeilingM: 18000,
    wingDesign: 'Mid-mounted delta wing with forward canards & DSI intake (J-10C)',
    avionicsHighlight: 'AESA radar & integrated glass cockpit with digital fly-by-wire',
    summary:
      'Single-engine delta-canard design highlighting diverterless supersonic inlet optimization in later variants.',
    studioPresetId: 'delta_fighter',
  },
  {
    id: 'j-20',
    name: 'Chengdu J-20 Mighty Dragon',
    origin: 'China',
    generation: '5th Generation',
    role: 'Long-Range Stealth Air Superiority',
    firstFlight: '2011',
    propulsion: '2x WS-10C / WS-15 high-thrust turbofans',
    maxMach: '2.00',
    combatRadiusKm: 2000,
    serviceCeilingM: 20000,
    wingDesign: 'Canard-delta blended stealth airframe with canted all-moving vertical tails',
    avionicsHighlight: 'AESA radar, Electro-Optical Targeting System (EOTS) & 360-deg DAS',
    summary:
      'Long-fuselage 5th-generation airframe combining chined nose, DSI side intakes, canards, and ventral stability strakes.',
    studioPresetId: 'twin_jet',
  },
];

export const AVIATION_TOPICS = [
  'Fighter Aircraft History (1945–Present)',
  'Aircraft Generations (Gen 1 to Gen 5+)',
  'Supersonic Aerodynamics & Shockwaves',
  'Turbofan & Jet Propulsion Physics',
  'Pulse-Doppler & AESA Radar Fundamentals',
  'Digital Fly-By-Wire & Flight Control',
  'Airframe Composites & Titanium Structures',
  'Maintenance & Reliability Engineering',
];

export const SCIENCE_SUBJECTS = [
  'Physics',
  'Chemistry',
  'Biology',
  'Mathematics',
  'Astronomy',
  'Engineering',
  'Computer Science',
  'Artificial Intelligence',
  'Robotics',
  'Electronics',
];
