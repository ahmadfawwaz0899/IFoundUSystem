// IIUM Gombak places with coordinates, used by the location picker.
// Coordinates: © OpenStreetMap contributors (ODbL).
// `approx: true` = taken from the road or roundabout of that name, not the building. Check on a map.

export type PlaceGroup = 'Kulliyyah' | 'Facilities' | 'Food & shops' | 'Mahallah' | 'Sports & outdoors'

export interface CampusPlace {
  id: string
  name: string
  group: PlaceGroup
  lat: number
  lng: number
  /** Other words people may type when searching. */
  aliases?: string[]
  approx?: boolean
}

export const PLACE_GROUPS: PlaceGroup[] = [
  'Kulliyyah',
  'Facilities',
  'Food & shops',
  'Mahallah',
  'Sports & outdoors',
]

export const CAMPUS_PLACES: CampusPlace[] = [
  // Kulliyyah
  { id: 'kict', name: 'KICT', group: 'Kulliyyah', lat: 3.254, lng: 101.72958, aliases: ['ICT', 'Information and Communication Technology', 'computer science', 'IT'] },
  { id: 'koe', name: 'KOE (Engineering)', group: 'Kulliyyah', lat: 3.25334, lng: 101.73243, aliases: ['Kulliyyah of Engineering', 'E1', 'E2', 'E3', 'E4', 'E5'] },
  { id: 'kaed', name: 'KAED (Architecture)', group: 'Kulliyyah', lat: 3.25174, lng: 101.73101, aliases: ['Kulliyyah of Architecture and Environmental Design'] },
  { id: 'kenms', name: 'KENMS (Economics)', group: 'Kulliyyah', lat: 3.25022, lng: 101.73795, aliases: ['Kulliyyah of Economics and Management Sciences', 'Econs'] },
  { id: 'aikol', name: 'AIKOL (Laws)', group: 'Kulliyyah', lat: 3.25106, lng: 101.73778, aliases: ['Ahmad Ibrahim Kulliyyah of Laws', 'law'] },
  { id: 'koed', name: 'KOED (Education)', group: 'Kulliyyah', lat: 3.25297, lng: 101.73389, aliases: ['Kulliyyah of Education', 'KOEd'] },
  { id: 'irk', name: 'Islamic Revealed Knowledge Building', group: 'Kulliyyah', lat: 3.25042, lng: 101.73585, aliases: ['AHAS', 'KIRKHS', 'IRK', 'IRKHS'] },
  { id: 'hs', name: 'Human Sciences Building', group: 'Kulliyyah', lat: 3.25263, lng: 101.73473, aliases: ['AHAS', 'KIRKHS', 'HS'] },
  { id: 'celpad', name: 'CELPAD', group: 'Kulliyyah', lat: 3.25201, lng: 101.73512, aliases: ['Centre for Languages and Pre-University', 'language centre'] },

  // Facilities
  { id: 'library', name: 'Dar Al-Hikmah Library', group: 'Facilities', lat: 3.25129, lng: 101.73642, aliases: ['perpustakaan', 'DAH'] },
  { id: 'mosque', name: 'Sultan Haji Ahmad Shah Mosque', group: 'Facilities', lat: 3.25136, lng: 101.73494, aliases: ['masjid', 'SHAS', 'IIUM mosque', 'surau'] },
  { id: 'rectory', name: 'Muhammad Abdul-Rauf Building', group: 'Facilities', lat: 3.25086, lng: 101.73442, aliases: ['rectory', 'admin', 'administration', 'pentadbiran', 'MAR'] },
  { id: 'icc', name: 'IIUM Cultural Centre', group: 'Facilities', lat: 3.25151, lng: 101.73245, aliases: ['ICC', 'CAC', 'main hall', 'dewan'] },
  { id: 'itd', name: 'ITD (Information Technology Division)', group: 'Facilities', lat: 3.25169, lng: 101.73568 },
  { id: 'osem', name: 'OSeM (Security Office)', group: 'Facilities', lat: 3.24913, lng: 101.73336, aliases: ['security', 'guard', 'pejabat keselamatan', 'polis bantuan'] },
  { id: 'main-gate', name: 'Main Gate', group: 'Facilities', lat: 3.24855, lng: 101.73265, aliases: ['pintu utama', 'entrance', 'bus stop'] },
  { id: 'bus-utara', name: 'Bus Stop UIAM (Utara)', group: 'Facilities', lat: 3.2541, lng: 101.73428, aliases: ['hentian bas', 'north'] },
  { id: 'bus-timur', name: 'Bus Stop UIAM (Timur)', group: 'Facilities', lat: 3.24956, lng: 101.73883, aliases: ['hentian bas', 'east'] },

  // Food & shops
  { id: 'azman-hashim', name: 'Azman Hashim Complex', group: 'Food & shops', lat: 3.25182, lng: 101.73319, aliases: ['bank', 'Bank Islam', 'Bank Muamalat', 'AmBank', 'Richiamo', 'ATM'] },
  { id: 'student-mall', name: 'Student Mall', group: 'Food & shops', lat: 3.25212, lng: 101.7339 },
  { id: 'student-bazaar', name: 'Student Bazaar', group: 'Food & shops', lat: 3.25189, lng: 101.73457 },
  { id: 'kict-cafe', name: 'KICT Cafe', group: 'Food & shops', lat: 3.25384, lng: 101.72899, aliases: ['kafeteria', 'food court', 'cafeteria'] },
  { id: 'bookshop', name: 'IIUM Bookshop', group: 'Food & shops', lat: 3.25058, lng: 101.73609, aliases: ['kedai buku'] },
  { id: 'he-and-she', name: 'He and She Coffee', group: 'Food & shops', lat: 3.25022, lng: 101.73711, aliases: ['cafe', 'HnS'] },

  // Mahallah
  { id: 'm-ali', name: 'Mahallah Ali', group: 'Mahallah', lat: 3.24759, lng: 101.73783, aliases: ['Ali Ibn Abi Talib', 'hostel', 'asrama'] },
  { id: 'm-siddiq', name: 'Mahallah As-Siddiq', group: 'Mahallah', lat: 3.24754, lng: 101.73945, aliases: ['Siddiq', 'hostel', 'asrama'], approx: true },
  { id: 'm-faruq', name: 'Mahallah Al-Faruq', group: 'Mahallah', lat: 3.24849, lng: 101.73993, aliases: ['Farouq', 'hostel', 'asrama'] },
  { id: 'm-uthman', name: 'Mahallah Uthman', group: 'Mahallah', lat: 3.24897, lng: 101.74017, aliases: ['Uthman Ibn Affan', 'hostel', 'asrama'] },
  { id: 'm-bilal', name: 'Mahallah Bilal', group: 'Mahallah', lat: 3.24649, lng: 101.74033, aliases: ['Bilal Ibn Rabah', 'hostel', 'asrama'] },
  { id: 'm-zubair', name: 'Mahallah Zubair', group: 'Mahallah', lat: 3.24671, lng: 101.73615, aliases: ['hostel', 'asrama'], approx: true },
  { id: 'm-salahuddin', name: 'Mahallah Salahuddin', group: 'Mahallah', lat: 3.2573, lng: 101.73882, aliases: ['Salahuddin Al-Ayyubi', 'hostel', 'asrama'], approx: true },
  { id: 'm-aminah', name: 'Mahallah Aminah', group: 'Mahallah', lat: 3.25653, lng: 101.73203, aliases: ['Ameenah', 'hostel', 'asrama'] },
  { id: 'm-asiah', name: 'Mahallah Asiah', group: 'Mahallah', lat: 3.25841, lng: 101.73291, aliases: ['hostel', 'asrama'] },
  { id: 'm-ruqayyah', name: 'Mahallah Ruqayyah', group: 'Mahallah', lat: 3.2599, lng: 101.73305, aliases: ['hostel', 'asrama'] },
  { id: 'm-maryam', name: 'Mahallah Maryam', group: 'Mahallah', lat: 3.25852, lng: 101.73672, aliases: ['Mariam', 'hostel', 'asrama'], approx: true },
  { id: 'm-nusaibah', name: 'Mahallah Nusaibah', group: 'Mahallah', lat: 3.25275, lng: 101.73724, aliases: ['hostel', 'asrama'], approx: true },
  { id: 'm-sumayyah', name: 'Mahallah Sumayyah', group: 'Mahallah', lat: 3.25395, lng: 101.73883, aliases: ['hostel', 'asrama'], approx: true },

  // Sports & outdoors
  { id: 'male-sports', name: 'Male Sports Complex', group: 'Sports & outdoors', lat: 3.25075, lng: 101.74034, aliases: ['Sayyidina Hamzah', 'stadium', 'gym'] },
  { id: 'football-turf', name: 'IIUM Football Turf', group: 'Sports & outdoors', lat: 3.24962, lng: 101.74334, aliases: ['padang bola', 'field'] },
  { id: 'riverside', name: 'IIUM Riverside', group: 'Sports & outdoors', lat: 3.25167, lng: 101.73339, aliases: ['river', 'sungai'] },
  { id: 'lake-maryam', name: 'Lake Maryam', group: 'Sports & outdoors', lat: 3.25885, lng: 101.73802, aliases: ['tasik'] },
]

const SEPARATOR = ' - '

/** Text saved as `location_name`, e.g. "KICT - Level 2, near the lab". */
export function buildLocationName(place: CampusPlace, detail: string): string {
  const d = detail.trim()
  return (d ? `${place.name}${SEPARATOR}${d}` : place.name).slice(0, 200)
}

/** Split a saved `location_name` back into place and detail (for the Edit page). Null = "Other place". */
export function parseLocationName(value: string): { place: CampusPlace; detail: string } | null {
  for (const place of CAMPUS_PLACES) {
    if (value === place.name) return { place, detail: '' }
    if (value.startsWith(place.name + SEPARATOR)) {
      return { place, detail: value.slice(place.name.length + SEPARATOR.length) }
    }
  }
  return null
}
