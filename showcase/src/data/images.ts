// Every photo in the showcase, from Unsplash (Unsplash License). Two sizes each: the DOM <img> picks one with
// srcset, and useImageAsTexture() uploads whichever the browser chose (img.currentSrc).
// To swap the art, replace the files in public/images and keep the ids.

export type ImageId =
  | 'arch-lines'
  | 'axel-towers'
  | 'oslo-white'
  | 'concrete-geometric'
  | 'concrete-shadows'
  | 'concrete-diagonal'
  | 'blacksand-fog'
  | 'blacksand-mountains'
  | 'seashore-gray'
  | 'island-fog'
  | 'mountain-fog'
  | 'water-mountains'
  | 'pine-aerial'
  | 'pine-dark'
  | 'pine-hillside'
  | 'pine-mist'
  | 'vase-grey'
  | 'dining-chairs'

export type ImageInfo = {
  id: ImageId
  width: number // of the large file
  height: number
  alt: string
  credit: string
}

const base = import.meta.env.BASE_URL + 'images/'

const list: ImageInfo[] = [
  {
    id: 'arch-lines',
    width: 1067,
    height: 1600,
    alt: 'White stepped facade with diagonal shadows',
    credit: 'Amal K Raju',
  },
  {
    id: 'axel-towers',
    width: 1280,
    height: 1600,
    alt: 'Axel Towers in Copenhagen seen from below',
    credit: 'Joakim Nådell',
  },
  {
    id: 'oslo-white',
    width: 1600,
    height: 1067,
    alt: 'White perforated wall and a floating bench in Oslo',
    credit: 'Daniel Tafjord',
  },
  {
    id: 'concrete-geometric',
    width: 1067,
    height: 1600,
    alt: 'Dark concrete ceiling opening to the light',
    credit: 'Jonas Gerlach',
  },
  {
    id: 'concrete-shadows',
    width: 1199,
    height: 1600,
    alt: 'Concrete structure in hard light and shadow',
    credit: 'KC Shum',
  },
  {
    id: 'concrete-diagonal',
    width: 1600,
    height: 1067,
    alt: 'Sunlight cutting a diagonal across a concrete wall',
    credit: 'set.sj',
  },
  {
    id: 'blacksand-fog',
    width: 1067,
    height: 1600,
    alt: 'Aerial view of surf on a black sand beach',
    credit: 'Jonas Degener',
  },
  {
    id: 'blacksand-mountains',
    width: 1600,
    height: 1152,
    alt: 'Black sand spit below a mountain at dawn',
    credit: 'Jonas Degener',
  },
  {
    id: 'seashore-gray',
    width: 1600,
    height: 1085,
    alt: 'Grey surf on a dark shoreline under cliffs',
    credit: 'Connor Dugan',
  },
  { id: 'island-fog', width: 1600, height: 1067, alt: 'Small island with trees in thick fog', credit: 'Marcel Strauß' },
  {
    id: 'mountain-fog',
    width: 1600,
    height: 1000,
    alt: 'Layers of blue mountain ridges in haze',
    credit: 'Stephen Coetsee',
  },
  {
    id: 'water-mountains',
    width: 1600,
    height: 1066,
    alt: 'Dark fjord between forested mountains',
    credit: 'Tj Holowaychuk',
  },
  { id: 'pine-aerial', width: 1600, height: 1066, alt: 'Pine forest canopy with low cloud', credit: 'Dan Otis' },
  {
    id: 'pine-dark',
    width: 1600,
    height: 1066,
    alt: 'Tall pine trunks in a dark foggy forest',
    credit: 'Viktorija Demjanenko',
  },
  { id: 'pine-hillside', width: 1600, height: 1067, alt: 'Fog rolling over a pine hillside', credit: 'Jay Mantri' },
  { id: 'pine-mist', width: 1600, height: 1066, alt: 'Pale mist over a forest edge', credit: 'Alex Kulikov' },
  {
    id: 'vase-grey',
    width: 1200,
    height: 1600,
    alt: 'Small grey ceramic vase with a soft shadow',
    credit: 'Mavis Hopper',
  },
  {
    id: 'dining-chairs',
    width: 1067,
    height: 1600,
    alt: 'Upholstered chairs at a wooden table by a window',
    credit: 'Salvador Godoy',
  },
]

export const images = Object.fromEntries(list.map((img) => [img.id, img])) as Record<ImageId, ImageInfo>
export const imageList = list

export const large = (id: ImageId) => `${base}${id}-1600.jpg`
export const small = (id: ImageId) => `${base}${id}-800.jpg`
export const srcSet = (id: ImageId) => `${small(id)} 800w, ${large(id)} 1600w`
export const aspect = (id: ImageId) => images[id].width / images[id].height
