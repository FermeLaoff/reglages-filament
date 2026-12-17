/**
 * Types du moteur de règles.
 * Le moteur est indépendant de l'interface : il prend des entrées (imprimante, filament,
 * objectif, hauteur de couche) et renvoie une liste de réglages tracés (valeur + source + explication).
 */

export type MaterialId = 'PLA' | 'PETG' | 'TPU' | 'ABS' | 'ASA' | 'PA' | 'PC';
export type ObjectiveId = 'equilibre' | 'solidite' | 'flexibilite' | 'detail' | 'rapidite' | 'etancheite';
export type TabId = 'Filament' | 'Qualité' | 'Solidité' | 'Vitesse' | 'Supports' | 'Multi-matériaux' | 'Autres';
export type ExtruderType = 'direct' | 'bowden';
export type EnclosureType = 'fermee' | 'ouverte';
export type NozzleMaterial = 'laiton' | 'inox' | 'acier_trempe';

/** D'où vient une valeur. */
export type Source =
  | 'fabricant' // saisi par l'utilisateur depuis l'étiquette / la fiche technique
  | 'base' // base de données intégrée (valeurs génériques de la matière)
  | 'calcul' // dérivé par une règle à partir d'autres valeurs
  | 'machine' // limite ou caractéristique de l'imprimante
  | 'reference' // repris du profil système Anycubic
  | 'estimation' // valeur par défaut raisonnable sans donnée fiable : à vérifier
  | 'manuel'; // modifié à la main par l'utilisateur

export type Confidence = 'haute' | 'moyenne' | 'faible';

export interface Range {
  min: number;
  max: number;
}

export interface Sourced<T> {
  value: T;
  source: Source;
  confidence: Confidence;
  note?: string;
}

// ---------------------------------------------------------------- Données (JSON)

export interface RetractionProfile {
  length: number;
  speed: number;
  deretractSpeed: number;
  zHop: number;
  minTravel: number;
}

export interface SpeedFractions {
  outer: number;
  inner: number;
  infill: number;
  solid: number;
  top: number;
  gap: number;
  support: number;
  supportInterface: number;
  bridge: number;
}

export interface AccelerationProfile {
  default: number;
  outer: number;
  inner: number;
  top: number;
  infill: number;
  solid: number;
  initial: number;
  bridge: number;
  travel: number;
}

export interface HardnessProfile {
  maxVolumetricSpeed: number;
  printSpeed: Range;
  retractionFactor: number;
}

export interface MaterialData {
  id: MaterialId;
  label: string;
  flexible: boolean;
  abrasive: boolean;
  orcaType: string;
  nozzleTemp: Range;
  bedTemp: Range;
  printSpeed: Range;
  maxVolumetricSpeed: number;
  density: number;
  flowRatio: number;
  /** Position dans la plage de température buse (0 = min, 1 = max). */
  tempPosition: number;
  bedPosition: number;
  firstLayerNozzleDelta: number;
  firstLayerBedDelta: number;
  firstLayerSpeed: number;
  speedFractions: SpeedFractions;
  travelSpeed: number;
  acceleration: AccelerationProfile;
  jerk: number;
  fan: {
    min: number;
    max: number;
    noFanFirstLayers: number;
    auxiliary: number;
    overhang: number;
    layerTimeForMax: number;
    minLayerTime: number;
    slowDownMinSpeed: number;
  };
  retraction: { direct: RetractionProfile; bowden: RetractionProfile };
  pressureAdvance: { enable: boolean; value: number };
  drying: { tempC: string; hours: string } | null;
  enclosure: 'recommandee' | 'inutile' | 'deconseillee';
  airFiltration?: boolean;
  bedRelease: 'colle' | 'colle-conseillee' | null;
  elephantFoot: number;
  brim?: { type: string; width: number };
  hardnessProfiles?: Record<string, HardnessProfile | string>;
  defaultHardness?: string;
  /** Réglages complémentaires de l'onglet Filament (lot 3), avec leur source. */
  filamentExtra: {
    vitrification: number;
    overhangFanThreshold: string;
    fullFanSpeedLayer: number;
    reduceFanStopStart: boolean;
    exhaustDuring: number;
    exhaustComplete: number;
    source: string;
  };
}

export interface ManufacturerData {
  nozzleTemp?: Range;
  bedTemp?: Range;
  printSpeed?: Range;
  /** "on", "off" ou un pourcentage. */
  fan?: 'on' | 'off' | number;
  density?: number;
  diameter?: number;
}

export interface FilamentData {
  id: string;
  brand: string;
  model: string;
  material: MaterialId;
  hardness?: string;
  abrasive?: boolean;
  manufacturer: ManufacturerData;
  source: string;
  confidence: Confidence;
}

export interface PrinterData {
  id: string;
  brand: string;
  model: string;
  nozzleDiameters: number[];
  defaultNozzle: number;
  extruder: ExtruderType;
  enclosure: EnclosureType;
  multiMaterial?: { name: string; optional: boolean };
  nozzleMaterial: NozzleMaterial;
  buildPlate: string;
  limits: {
    maxNozzleTemp: number;
    maxBedTemp: number;
    maxSpeed: number;
    maxAcceleration: number;
    minLayerHeight: number;
    maxLayerHeight: number;
  };
  orca: {
    printerName: Record<string, string>;
    processInherits: Record<string, string>;
    nozzleVariants: string[];
    presetVersion: string;
    filamentInherits?: Record<string, string>;
    /** Slicer cible de l'export (affiché dans les instructions d'import). */
    slicer?: string;
  };
  /** Processus Standard de référence, par diamètre de buse (fichiers de src/data/reference/). */
  reference?: Record<string, string>;
  /** Rétraction du profil imprimante système (sert à expliquer les réglages non forcés par le filament). */
  machineRetraction?: Record<string, string>;
  source: string;
  confidence: Confidence;
}

export interface ObjectiveData {
  id: ObjectiveId;
  label: string;
  description: string;
  wallLoops: number;
  wallLoopsFlexible: number;
  topThickness: number;
  bottomThickness: number;
  infillDensity: number;
  infillDensityFlexible: number;
  infillPattern: string;
  speedFactor: { outer: number; inner: number; infill: number; top: number };
  tempShift: number;
  onlyOneWallTop: boolean;
  ironing: boolean;
  wallGenerator: 'classic' | 'arachne';
  wallSequence: string;
  seamPosition: string;
}

export interface ParamMeta {
  key: string;
  kind: 'filament' | 'process';
  tab: TabId;
  section: string;
  label: string;
  labelSlicer?: string;
  labelEn?: string;
  unit?: string;
  /** floatOrPercent : nombre (mm, mm/s) ou chaîne « 80% » ; lines : liste de chaînes (une par ligne). */
  type: 'number' | 'percent' | 'floatOrPercent' | 'bool' | 'enum' | 'text' | 'lines';
  options?: Record<string, string>;
  exportAliases?: string[];
  /** Paramètre marqué « beta » dans le slicer. */
  beta?: boolean;
  /** Clé relevée dans un export de la version 2.0.0.7, absente des sources publiques. */
  v2007?: boolean;
  /** Paramètre vu sur une capture d'Anycubic Slicer Next 2.0.0.7. */
  seen2007?: boolean;
  /** Valeur par défaut du slicer (PrintConfig.cpp), sous forme de texte. */
  slicerDefault?: string;
}

/** Nature d'une valeur générée : règle matière + objectif, ou valeur par défaut justifiée. */
export type Basis = 'regle' | 'defaut';

// ---------------------------------------------------------------- Entrées utilisateur

export interface PrinterInput {
  printerId: string;
  nozzleDiameter: number;
  extruder: ExtruderType;
  enclosure: EnclosureType;
  hasMultiMaterial: boolean;
  nozzleMaterial: NozzleMaterial;
}

export interface FilamentInput {
  /** Filament de la base (optionnel) : ses données servent de valeurs par défaut. */
  filamentId?: string;
  brand?: string;
  model?: string;
  material: MaterialId;
  hardness?: string;
  color?: string;
  abrasive?: boolean;
  /** Données saisies depuis l'étiquette : prioritaires sur la base. */
  manufacturer?: ManufacturerData;
  price?: number;
}

export interface GenerationInput {
  printer: PrinterInput;
  filament: FilamentInput;
  objective: ObjectiveId;
  layerHeight: number;
}

// ---------------------------------------------------------------- Sorties

export type SettingValue = number | string | boolean;

export interface Setting {
  key: string;
  kind: 'filament' | 'process';
  tab: TabId;
  section: string;
  label: string;
  unit?: string;
  type: ParamMeta['type'];
  options?: Record<string, string>;
  value: SettingValue;
  reason: string;
  source: Source;
  confidence: Confidence;
  basis: Basis;
  beta?: boolean;
}

export type WarningLevel = 'danger' | 'attention' | 'info';

export interface Warning {
  id: string;
  level: WarningLevel;
  title: string;
  message: string;
  keys?: string[];
  /** Correction proposée : valeurs à appliquer en un clic (absente pour les alertes de contexte). */
  fix?: { key: string; value: SettingValue }[];
}

/** Données résolues (saisie + base) avec leur provenance, utilisées par toutes les règles. */
export interface ResolvedContext {
  input: GenerationInput;
  printer: PrinterData;
  material: MaterialData;
  objective: ObjectiveData;
  filamentLabel: string;
  hardness?: string;
  nozzle: number;
  layerHeight: number;
  nozzleTemp: Sourced<Range>;
  bedTemp: Sourced<Range>;
  printSpeed: Sourced<Range>;
  maxVolumetricSpeed: Sourced<number>;
  density: Sourced<number>;
  diameter: Sourced<number>;
  fan: Sourced<'on' | 'off' | number>;
  abrasive: boolean;
  retractionFactor: number;
}

export interface VolumetricCheck {
  key: string;
  label: string;
  speed: number;
  lineWidth: number;
  layerHeight: number;
  flow: number;
  cap: number;
}

export interface GenerationResult {
  context: ResolvedContext;
  settings: Setting[];
  warnings: Warning[];
  /** Explication lisible du plafond de débit volumique. */
  volumetricFormula: string;
}
