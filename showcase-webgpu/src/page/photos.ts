// The photos of ../showcase (Unsplash License, see its README for the list)
const images = '../../../showcase/public/images'
const files = import.meta.glob<string>(
  [
    '../../../showcase/public/images/*-800.jpg',
    '../../../showcase/public/images/{blacksand-mountains,seashore-gray}-1600.jpg',
    '!**/{pine-dark,concrete-shadows}-*.jpg',
  ],
  { eager: true, query: '?url', import: 'default' }
)
const url = (id: string, size: 800 | 1600) => files[`${images}/${id}-${size}.jpg`]

const info = {
  'arch-lines': ['White stepped facade with diagonal shadows', 'Amal K Raju'],
  'axel-towers': ['Axel Towers in Copenhagen seen from below', 'Joakim Nådell'],
  'oslo-white': ['White perforated wall and a floating bench in Oslo', 'Daniel Tafjord'],
  'concrete-geometric': ['Concrete passage opening to the light', 'Jonas Gerlach'],
  'concrete-diagonal': ['Concrete wall cut by a diagonal shadow', 'set.sj'],
  'blacksand-fog': ['Surf on a black beach in fog', 'Jonas Degener'],
  'blacksand-mountains': ['Black beach below the Vestrahorn mountains at sunset', 'Jonas Degener'],
  'seashore-gray': ['Black beach with white surf under a grey sky', 'Connor Dugan'],
  'island-fog': ['Small island with trees in fog', 'Marcel Strauß'],
  'mountain-fog': ['Blue mountain ridges in haze', 'Stephen Coetsee'],
  'water-mountains': ['Dark cliffs around still water', 'Tj Holowaychuk'],
  'pine-aerial': ['Pine forest with low clouds', 'Dan Otis'],
  'pine-hillside': ['Pine forest on a hillside in morning light', 'Jay Mantri'],
  'pine-mist': ['Green forest fading into mist', 'Alex Kulikov'],
  'vase-grey': ['Round vase on a grey table', 'Mavis Hopper'],
  'dining-chairs': ['Wooden chairs around a dining table', 'Salvador Godoy'],
} as const

export type PhotoId = keyof typeof info

export const photo = (id: PhotoId) => ({
  src: url(id, 800),
  large: url(id, 1600) || url(id, 800),
  alt: info[id][0] as string,
  credit: info[id][1] as string,
})

export const credits = [...new Set(Object.values(info).map(([, name]) => name))].sort()
