import type { ParameterKind, Preference } from '../../src/catalog/model'

export const MANUFACTURERS = [
  'Elbphoton',
  'Halvar Optik',
  'Isarwelle',
  'Kolbe Optoelektronik',
  'Nordlicht Devices',
  'Ostwind Photonik',
  'Perlach Systems',
  'Rheinspektral',
  'Tannau Laser',
  'Uferlicht',
  'Wendland Components',
  'Zweistern Optics',
]

type ParameterSeed = {
  id: number
  label: string
  kind: ParameterKind
  unit?: string
  preference?: Preference
  options?: Record<string, string>
}

export const PARAMETERS = {
  wellenlaenge: { id: 1, label: 'Wellenlänge', kind: 'range', unit: 'nm' },
  bandbreite: { id: 2, label: '3-dB-Bandbreite', kind: 'number', unit: 'GHz', preference: 'higher' },
  einfuegedaempfung: { id: 3, label: 'Einfügedämpfung', kind: 'number', unit: 'dB', preference: 'lower' },
  betriebstemperatur: { id: 4, label: 'Betriebstemperatur', kind: 'range', unit: '°C' },
  bauform: {
    id: 5,
    label: 'Bauform',
    kind: 'option',
    options: {
      chip: 'Chip',
      traeger: 'Chip auf Träger',
      butterfly: 'Butterfly, 14 Pins',
      to: 'TO-Gehäuse',
      smd: 'SMD',
      modul: 'Modul mit Faser',
      einschub: '19-Zoll-Einschub',
    },
  },
  ausgangsleistung: { id: 6, label: 'Ausgangsleistung', kind: 'number', unit: 'mW', preference: 'higher' },
  linienbreite: { id: 7, label: 'Linienbreite', kind: 'number', unit: 'kHz', preference: 'lower' },
  seitenmoden: { id: 8, label: 'Seitenmodenunterdrückung', kind: 'number', unit: 'dB', preference: 'higher' },
  schwellenstrom: { id: 9, label: 'Schwellenstrom', kind: 'number', unit: 'mA', preference: 'lower' },
  empfindlichkeit: { id: 10, label: 'Empfindlichkeit', kind: 'number', unit: 'A/W', preference: 'higher' },
  dunkelstrom: { id: 11, label: 'Dunkelstrom', kind: 'number', unit: 'nA', preference: 'lower' },
  halbwellenspannung: { id: 12, label: 'Halbwellenspannung', kind: 'number', unit: 'V', preference: 'lower' },
  extinktion: { id: 13, label: 'Extinktionsverhältnis', kind: 'number', unit: 'dB', preference: 'higher' },
  plattform: {
    id: 14,
    label: 'Materialplattform',
    kind: 'option',
    options: {
      inp: 'Indiumphosphid (InP)',
      ingaas: 'InGaAs auf InP',
      gesi: 'Germanium auf Silizium (GeSi)',
      gaas: 'Galliumarsenid (GaAs)',
      lnoi: 'Lithiumniobat-Dünnschicht (LNOI)',
      siph: 'Siliziumphotonik (SiPh)',
    },
  },
  verstaerkung: { id: 15, label: 'Kleinsignalverstärkung', kind: 'number', unit: 'dB', preference: 'higher' },
  rauschzahl: { id: 16, label: 'Rauschzahl', kind: 'number', unit: 'dB', preference: 'lower' },
  saettigungsleistung: { id: 17, label: 'Sättigungsleistung', kind: 'number', unit: 'dBm', preference: 'higher' },
  ausgaenge: { id: 18, label: 'Ausgänge', kind: 'number' },
  rueckflussdaempfung: { id: 19, label: 'Rückflussdämpfung', kind: 'number', unit: 'dB', preference: 'higher' },
  gleichfoermigkeit: { id: 20, label: 'Gleichförmigkeit', kind: 'number', unit: 'dB', preference: 'lower' },
  kanalraster: {
    id: 21,
    label: 'Kanalraster',
    kind: 'option',
    options: { '50ghz': '50 GHz', '100ghz': '100 GHz', '200ghz': '200 GHz', '400ghz': '400 GHz', '800ghz': '800 GHz' },
  },
  kanaele: { id: 22, label: 'Kanäle', kind: 'number' },
  kanaltrennung: { id: 23, label: 'Kanaltrennung', kind: 'number', unit: 'dB', preference: 'higher' },
  emissionswellenlaenge: { id: 24, label: 'Emissionswellenlänge', kind: 'number', unit: 'nm' },
  art: {
    id: 25,
    label: 'Art',
    kind: 'option',
    options: {
      dfb: 'DFB',
      ecl: 'Externer Resonator (ECL)',
      mzm: 'Mach-Zehnder (MZM)',
      iq: 'IQ',
      soa: 'Halbleiter (SOA)',
      edfa: 'Erbiumfaser (EDFA)',
    },
  },
} as const satisfies Record<string, ParameterSeed>

export type ParameterKey = keyof typeof PARAMETERS

export type CategoryKey = 'laserdioden' | 'photodetektoren' | 'modulatoren' | 'verstaerker' | 'splitter' | 'filter'

type CategorySeed = {
  id: number
  name: string
  singular: string
  parameters: ParameterKey[]
  optional: ParameterKey[]
  columns: ParameterKey[]
}

export const CATEGORIES: Record<CategoryKey, CategorySeed> = {
  laserdioden: {
    id: 1,
    name: 'Laserdioden',
    singular: 'Laserdiode',
    parameters: [
      'emissionswellenlaenge',
      'art',
      'ausgangsleistung',
      'linienbreite',
      'seitenmoden',
      'schwellenstrom',
      'betriebstemperatur',
      'bauform',
    ],
    optional: ['linienbreite', 'seitenmoden', 'schwellenstrom'],
    columns: ['ausgangsleistung', 'linienbreite', 'seitenmoden'],
  },
  photodetektoren: {
    id: 2,
    name: 'Photodetektoren',
    singular: 'Photodetektor',
    parameters: [
      'wellenlaenge',
      'bandbreite',
      'empfindlichkeit',
      'dunkelstrom',
      'plattform',
      'betriebstemperatur',
      'bauform',
    ],
    optional: ['dunkelstrom'],
    columns: ['bandbreite', 'empfindlichkeit', 'dunkelstrom'],
  },
  modulatoren: {
    id: 3,
    name: 'Modulatoren',
    singular: 'Modulator',
    parameters: [
      'wellenlaenge',
      'art',
      'bandbreite',
      'halbwellenspannung',
      'einfuegedaempfung',
      'extinktion',
      'plattform',
      'betriebstemperatur',
      'bauform',
    ],
    optional: ['extinktion'],
    columns: ['bandbreite', 'halbwellenspannung', 'einfuegedaempfung'],
  },
  verstaerker: {
    id: 4,
    name: 'Optische Verstärker',
    singular: 'Optischer Verstärker',
    parameters: [
      'wellenlaenge',
      'art',
      'verstaerkung',
      'rauschzahl',
      'saettigungsleistung',
      'betriebstemperatur',
      'bauform',
    ],
    optional: ['saettigungsleistung'],
    columns: ['verstaerkung', 'rauschzahl', 'saettigungsleistung'],
  },
  splitter: {
    id: 5,
    name: 'Splitter',
    singular: 'Splitter',
    parameters: [
      'wellenlaenge',
      'ausgaenge',
      'einfuegedaempfung',
      'gleichfoermigkeit',
      'rueckflussdaempfung',
      'betriebstemperatur',
      'bauform',
    ],
    optional: ['gleichfoermigkeit', 'rueckflussdaempfung'],
    columns: ['ausgaenge', 'einfuegedaempfung', 'gleichfoermigkeit'],
  },
  filter: {
    id: 6,
    name: 'Wellenlängenfilter',
    singular: 'Wellenlängenfilter',
    parameters: [
      'wellenlaenge',
      'kanaele',
      'kanalraster',
      'einfuegedaempfung',
      'kanaltrennung',
      'betriebstemperatur',
      'bauform',
    ],
    optional: ['kanaltrennung'],
    columns: ['kanaele', 'einfuegedaempfung', 'kanaltrennung'],
  },
}
