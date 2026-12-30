import type { SpecValue } from '../../src/catalog/model'
import type { CategoryKey, ParameterKey } from './dictionary'
import type { Random } from './random'

export type SampleValues = Partial<Record<ParameterKey, SpecValue>>
export type Sample = { code: string; title: string; summary: string; price: [number, number]; values: SampleValues }

const EMPTY: SpecValue = { min: null, typ: null, max: null, option: null, condition: null }
const spec = (value: Partial<SpecValue>): SpecValue => ({ ...EMPTY, ...value })
const option = (key: string) => spec({ option: key })

function round(value: number, digits = 2): number {
  return value === 0 ? 0 : Number(value.toPrecision(digits))
}

const BANDWIDTHS = [0.7, 1.2, 2.5, 5, 8, 10, 12, 18, 20, 25, 30, 35, 40, 45, 50, 56, 60, 67, 70, 75, 90, 100, 110]
const POWERS = [5, 7, 10, 13, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250]
const upTo = (steps: number[], limit: number) => steps.filter((step) => step <= limit)

const TEMPERATURES = [
  [0, 70],
  [-5, 75],
  [-20, 70],
  [-40, 85],
  [15, 35],
] as const

function temperature(random: Random): SpecValue {
  const [min, max] = random.pick(TEMPERATURES)
  return spec({ min, max })
}

function laserSummary(random: Random, laser: { external: boolean; centre: number; power: number }): string {
  const isTelecom = laser.centre > 1200
  if (laser.external) {
    return isTelecom
      ? 'Schmalbandige Quelle für kohärente Übertragung und faseroptische Sensorik. Über Strom und Temperatur fein abstimmbar.'
      : 'Schmalbandige Quelle für Interferometrie und Spektroskopie. Über Strom und Temperatur fein abstimmbar.'
  }
  if (laser.power >= 80) {
    return isTelecom
      ? 'Hohe Ausgangsleistung im Dauerstrichbetrieb, zum Beispiel als gemeinsame Quelle für mehrere Modulatoren.'
      : 'Hohe Ausgangsleistung im Dauerstrichbetrieb, zum Beispiel zur Frequenzverdopplung.'
  }
  if (!isTelecom) return 'Einmodiger Betrieb ohne Modensprünge, zum Beispiel für Spektroskopie und Messtechnik.'
  return random.pick([
    'Einmodiger Betrieb über den gesamten Temperaturbereich, mit integrierter Monitordiode.',
    'Für direkte Modulation bis 10 Gbit/s und als Dauerstrichquelle geeignet.',
  ])
}

export const GENERATORS: Record<CategoryKey, (random: Random) => Sample> = {
  laserdioden(random) {
    const external = random.chance(0.35)
    const centre = random.pick(
      external
        ? [1064, 1310, 1530.33, 1540.56, 1550.12, 1560.61, 1570.42]
        : [852, 976, 1064, 1270, 1290, 1310, 1330, 1490, 1535, 1545, 1550, 1560, 1577, 1610],
    )
    const tolerance = external ? 0.1 : 1.5
    const packaging = external ? 'butterfly' : random.pick(['chip', 'traeger', 'butterfly', 'butterfly', 'to'])
    const power = random.pick(upTo(POWERS, external ? 60 : centre > 1200 ? 150 : 250))
    const linewidth = round(external ? random.logBetween(8, 150) : random.logBetween(400, 6000))
    const threshold = round(random.between(6, 14) + power / 12)
    return {
      code: `${external ? 'EC' : 'DFB'}${Math.round(centre)}-${power}`,
      title: `${external ? 'Laser mit externem Resonator' : 'DFB-Laser'} ${Math.round(centre)} nm, ${power} mW`,
      summary: laserSummary(random, { external, centre, power }),
      price: external ? [2500, 9000] : packaging === 'butterfly' ? [900, 3500] : [120, 900],
      values: {
        emissionswellenlaenge: spec({
          min: round(centre - tolerance, 6),
          typ: centre,
          max: round(centre + tolerance, 6),
          condition: 'bei 25 °C',
        }),
        art: option(external ? 'ecl' : 'dfb'),
        ausgangsleistung: spec({ min: round(power * 0.85), typ: power }),
        linienbreite: spec({ typ: linewidth, max: round(linewidth * random.between(1.5, 2.5)) }),
        ...(random.chance(0.85) ? { seitenmoden: spec({ min: Math.round(random.between(33, 50)) }) } : {}),
        schwellenstrom: spec({ typ: threshold, max: round(threshold * 1.6), condition: 'bei 25 °C' }),
        betriebstemperatur: temperature(random),
        bauform: option(packaging),
      },
    }
  },

  photodetektoren(random) {
    const platform = random.weighted({ ingaas: 6, gesi: 3, gaas: 1 })
    const bandwidth = random.pick(platform === 'gaas' ? upTo(BANDWIDTHS, 30) : BANDWIDTHS)
    // fast diodes are small: less responsivity, less dark current
    const speed = Math.log10(bandwidth / 0.5) / Math.log10(240)
    const responsivity = round((platform === 'gaas' ? 0.62 : 1.08) - 0.5 * speed + random.between(-0.05, 0.05))
    const leakage = platform === 'gesi' ? random.logBetween(8, 90) : random.logBetween(0.3, 12)
    const dark = round(leakage * (1.4 - speed))
    const name =
      platform === 'gesi' ? 'Germanium-Photodiode' : platform === 'gaas' ? 'GaAs-Photodiode' : 'InGaAs-Photodiode'
    const range =
      platform === 'gaas'
        ? [750, 870]
        : platform === 'gesi'
          ? [1260, 1580]
          : random.pick([
              [950, 1650],
              [1260, 1620],
              [1500, 1625],
            ])
    return {
      code: `PD${String(bandwidth).replace('.', 'G')}`,
      title: `${name} ${String(bandwidth).replace('.', ',')} GHz`,
      summary:
        bandwidth > 60
          ? 'Wellenleitergekoppelt, mit integriertem Bias-Netzwerk. Für Empfänger ab 100 GBaud und Messtechnik im Zeitbereich.'
          : bandwidth > 15
            ? 'Für digitale Empfänger und analoge Funkübertragung über Glasfaser. Betrieb mit oder ohne Vorspannung.'
            : bandwidth > 3
              ? 'Für Empfänger bis 10 Gbit/s. Geringe Kapazität, auch mit vorgesetzter Linse erhältlich.'
              : 'Große aktive Fläche für unkritische Justage. Geeignet für Leistungsmessung und langsame Regelkreise.',
      price: bandwidth > 40 ? [3500, 14_000] : bandwidth > 10 ? [600, 3500] : [60, 600],
      values: {
        wellenlaenge: spec({ min: range[0] ?? null, max: range[1] ?? null }),
        bandbreite: random.chance(0.8)
          ? spec({ min: round(bandwidth * 0.88), typ: bandwidth, condition: 'bei −2 V' })
          : spec({ typ: bandwidth, condition: 'bei −2 V' }),
        empfindlichkeit: spec({
          min: round(responsivity * 0.9),
          typ: responsivity,
          condition: platform === 'gaas' ? 'bei 850 nm' : 'bei 1550 nm',
        }),
        dunkelstrom: spec({ typ: dark, max: round(dark * random.between(3, 8)), condition: 'bei −2 V, 25 °C' }),
        plattform: option(platform),
        betriebstemperatur: temperature(random),
        bauform: option(
          bandwidth > 25 ? random.pick(['chip', 'traeger', 'modul']) : random.pick(['chip', 'to', 'smd', 'modul']),
        ),
      },
    }
  },

  modulatoren(random) {
    const platform = random.weighted({ lnoi: 4, inp: 4, siph: 3 })
    const bandwidth = random.pick(platform === 'lnoi' ? BANDWIDTHS.slice(9) : upTo(BANDWIDTHS, 70).slice(6))
    const voltage = round(
      { lnoi: 1.4, inp: 1.1, siph: 3.2 }[platform] * (0.8 + bandwidth / 60) + random.between(0, 0.6),
    )
    const loss = round({ lnoi: 3.4, inp: 5.2, siph: 6.8 }[platform] + random.between(-0.8, 1.6))
    const platformName = { lnoi: 'Lithiumniobat', inp: 'Indiumphosphid', siph: 'Silizium' }[platform]
    const iq = random.chance(0.4)
    return {
      code: `${iq ? 'IQ' : 'MZ'}${bandwidth}`,
      title: `${iq ? 'IQ-Modulator' : 'Mach-Zehnder-Modulator'} ${bandwidth} GHz, ${platformName}`,
      summary: iq
        ? 'Zwei verschachtelte Interferometer für komplexe Modulationsformate, mit thermischen Phasenstellern und Monitordioden.'
        : random.pick([
            'Wanderwellenelektroden mit 50 Ohm Abschluss. Für Intensitätsmodulation und optische Schalter.',
            'Gegentaktbetrieb ohne Chirp. Arbeitspunkt über einen getrennten Anschluss einstellbar.',
          ]),
      price: iq ? [6000, 22_000] : [1800, 9000],
      values: {
        wellenlaenge: random.chance(0.75) ? spec({ min: 1528, max: 1568 }) : spec({ min: 1260, max: 1360 }),
        art: option(iq ? 'iq' : 'mzm'),
        bandbreite: spec({ min: round(bandwidth * 0.9), typ: bandwidth }),
        halbwellenspannung: spec({ typ: voltage, max: round(voltage * 1.25), condition: 'bei 1 GHz' }),
        einfuegedaempfung: spec({ typ: loss, max: round(loss + random.between(0.6, 1.8)) }),
        ...(random.chance(0.8) ? { extinktion: spec({ min: Math.round(random.between(17, 32)) }) } : {}),
        plattform: option(platform),
        betriebstemperatur: temperature(random),
        bauform: option(random.pick(['chip', 'traeger', 'modul', 'modul'])),
      },
    }
  },

  verstaerker(random) {
    const fibre = random.chance(0.45)
    const gain = Math.round(fibre ? random.between(18, 36) : random.between(9, 27))
    const noise = round(fibre ? random.between(4.2, 5.8) : random.between(5.8, 9.5))
    const saturation = Math.round(fibre ? random.between(13, 30) : random.between(6, 19))
    const band = random.pick(fibre ? (['C', 'L'] as const) : (['O', 'S', 'C'] as const))
    const range = { O: [1270, 1350], S: [1470, 1525], C: [1529, 1565], L: [1570, 1608] }[band]
    const packaging = fibre ? random.pick(['modul', 'einschub']) : random.pick(['chip', 'traeger', 'butterfly'])
    return {
      code: `${fibre ? 'EDFA' : 'SOA'}${gain}${band}`,
      title: `${fibre ? 'Erbium-Faserverstärker' : 'Halbleiterverstärker'} ${band}-Band, ${gain} dB`,
      summary: fibre
        ? 'Mit geregelter Pumpleistung und Überwachung von Ein- und Ausgang. Konstante Verstärkung oder konstante Leistung wählbar.'
        : 'Polarisationsunabhängig. Als Leitungsverstärker, optisches Tor oder zur Wellenlängenkonversion einsetzbar.',
      price: packaging === 'einschub' ? [6000, 18_000] : fibre ? [2500, 8000] : [900, 4000],
      values: {
        wellenlaenge: spec({ min: range[0] ?? null, max: range[1] ?? null }),
        art: option(fibre ? 'edfa' : 'soa'),
        verstaerkung: spec({ min: gain - 2, typ: gain }),
        rauschzahl: spec({ typ: noise, max: round(noise + random.between(0.4, 1.2)) }),
        ...(random.chance(0.9) ? { saettigungsleistung: spec({ typ: saturation }) } : {}),
        betriebstemperatur: temperature(random),
        bauform: option(packaging),
      },
    }
  },

  splitter(random) {
    const outputs = 2 ** Math.round(random.between(1, 7))
    const loss = round(3.01 * Math.log2(outputs) + random.between(0.5, 1.6), 3)
    const broadband = random.chance(0.6)
    return {
      code: `SP1X${outputs}`,
      title: `Planarer Splitter 1 × ${outputs}`,
      summary: broadband
        ? 'Breitbandig vom O- bis zum L-Band, für passive optische Netze.'
        : 'Für das C-Band, mit geringer Streuung zwischen den Ausgängen.',
      price: [20 + 4 * outputs, 60 + 10 * outputs],
      values: {
        wellenlaenge: broadband ? spec({ min: 1260, max: 1650 }) : spec({ min: 1528, max: 1567 }),
        ausgaenge: spec({ typ: outputs }),
        einfuegedaempfung: spec({ typ: loss, max: round(loss + random.between(0.3, 0.9), 3) }),
        ...(random.chance(0.9)
          ? { gleichfoermigkeit: spec({ max: round(0.3 + Math.log2(outputs) * random.between(0.12, 0.3)) }) }
          : {}),
        rueckflussdaempfung: spec({ min: random.pick([50, 55, 60]) }),
        betriebstemperatur: temperature(random),
        bauform: option(random.pick(['chip', 'modul', 'modul', 'einschub'])),
      },
    }
  },

  filter(random) {
    const grid = random.weighted({ '50ghz': 2, '100ghz': 5, '200ghz': 3, '400ghz': 1, '800ghz': 1 })
    const channels = random.pick(
      { '50ghz': [40, 80, 96], '100ghz': [16, 32, 40, 48], '200ghz': [8, 16, 20], '400ghz': [4, 8], '800ghz': [4] }[
        grid
      ],
    )
    const loss = round(random.between(2.4, 5.2) + channels / 60)
    const isolation = Math.round(random.between(20, 36))
    return {
      code: `AWG${channels}-${grid.replace('ghz', '')}`,
      title: `AWG-Multiplexer ${channels} × ${grid.replace('ghz', '')} GHz`,
      summary: random.pick([
        'Athermisch, ohne Stromversorgung.',
        'Mit Heizer und Temperaturfühler zur Feinabstimmung auf das ITU-Raster.',
        'Flache Durchlasskurven für kaskadierte Netzknoten.',
      ]),
      price: [300 + 15 * channels, 700 + 45 * channels],
      values: {
        wellenlaenge:
          grid === '800ghz'
            ? spec({ min: 1290, max: 1312 })
            : random.chance(0.8)
              ? spec({ min: 1528, max: 1568 })
              : spec({ min: 1570, max: 1611 }),
        kanaele: spec({ typ: channels }),
        kanalraster: option(grid),
        einfuegedaempfung: spec({ typ: loss, max: round(loss + random.between(0.5, 1.4)) }),
        ...(random.chance(0.85)
          ? { kanaltrennung: spec({ min: isolation, typ: isolation + 4, condition: 'zum Nachbarkanal' }) }
          : {}),
        betriebstemperatur: temperature(random),
        bauform: option(random.pick(['chip', 'modul', 'modul', 'einschub'])),
      },
    }
  },
}
