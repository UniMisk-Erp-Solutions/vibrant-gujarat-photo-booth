import rann from '../assets/images/rann-of-kutch.webp';
import lion from '../assets/images/gir-lion.webp';
import temple from '../assets/images/modhera-sun-temple.webp';
import indianLeopard from '../assets/images/indian-leopard.webp';
import wildAss from '../assets/images/wild-ass.webp';
import blackbuck from '../assets/images/blackbuck.webp';
import flamingo from '../assets/images/flamingo.webp';
import crocodile from '../assets/images/crocodile.webp';
import desertFox from '../assets/images/desert-fox.webp';
import bustard from '../assets/images/bustard.webp';
import chinkara from '../assets/images/chinkara.webp';
import slothBear from '../assets/images/sloth-bear.webp';
import indianWolf from '../assets/images/indian-wolf.webp';
import stripedHyena from '../assets/images/striped-hyena.webp';
import nilgai from '../assets/images/nilgai.webp';
import fourHornedAntelope from '../assets/images/four-horned-antelope.webp';
import pangolin from '../assets/images/pangolin.webp';
import jungleCat from '../assets/images/jungle-cat.webp';
import goldenJackal from '../assets/images/golden-jackal.webp';
import skimmer from '../assets/images/indian-skimmer.webp';
import dalmatianPelican from '../assets/images/dalmatian-pelican.webp';
import sarusCrane from '../assets/images/sarus-crane.webp';

// Small copies of the photographs for the gallery cards (scripts/makeThumbs.mjs)
const thumbs = import.meta.glob('../assets/images/thumbs/*.webp', { eager: true, query: '?url', import: 'default' });
const thumbOf = (file) => thumbs[`../assets/images/thumbs/${file}.webp`];

// Licensed photographs and their on-screen credits.
// Full source links: src/assets/images/CREDITS.md
export const PHOTOS = {
  rann: { image: rann, thumb: thumbOf('rann-of-kutch'), author: 'Mekshaa', license: 'CC BY-SA 4.0' },
  lion: { image: lion, thumb: thumbOf('gir-lion'), author: 'Rohit Sharma', license: 'CC BY-SA 4.0' },
  temple: { image: temple, thumb: thumbOf('modhera-sun-temple'), author: 'Bernard Gagnon', license: 'CC BY-SA 3.0' },
  indianLeopard: { image: indianLeopard, thumb: thumbOf('indian-leopard'), author: 'Tisha Mukherjee', license: 'CC BY-SA 4.0' },
  wildAss: { image: wildAss, thumb: thumbOf('wild-ass'), author: 'Rohitcadz', license: 'CC BY-SA 4.0' },
  blackbuck: { image: blackbuck, thumb: thumbOf('blackbuck'), author: 'Tisha Mukherjee', license: 'CC BY-SA 4.0' },
  flamingo: { image: flamingo, thumb: thumbOf('flamingo'), author: 'Rangilo Gujarati', license: 'CC BY-SA 3.0' },
  crocodile: { image: crocodile, thumb: thumbOf('crocodile'), author: 'Bernard Gagnon', license: 'CC BY-SA 3.0' },
  desertFox: { image: desertFox, thumb: thumbOf('desert-fox'), author: 'Saswat Mishra', license: 'CC BY-SA 4.0' },
  bustard: { image: bustard, thumb: thumbOf('bustard'), author: 'SVKMBFLY, MPF', license: 'CC BY-SA 4.0' },
  chinkara: { image: chinkara, thumb: thumbOf('chinkara'), author: 'Tisha Mukherjee', license: 'CC BY-SA 4.0' },
  slothBear: { image: slothBear, thumb: thumbOf('sloth-bear'), author: 'Rohit Varma', license: 'CC BY-SA 3.0' },
  indianWolf: { image: indianWolf, thumb: thumbOf('indian-wolf'), author: 'Tisha Mukherjee', license: 'CC BY-SA 4.0' },
  stripedHyena: { image: stripedHyena, thumb: thumbOf('striped-hyena'), author: 'Obada992', license: 'CC BY-SA 4.0' },
  nilgai: { image: nilgai, thumb: thumbOf('nilgai'), author: 'Charles J. Sharp', license: 'CC BY-SA 4.0' },
  fourHornedAntelope: { image: fourHornedAntelope, thumb: thumbOf('four-horned-antelope'), author: 'Dr. Raju Kasambe', license: 'CC BY-SA 4.0' },
  pangolin: { image: pangolin, thumb: thumbOf('pangolin'), author: 'A. J. T. Johnsingh, WWF-India and NCF', license: 'CC BY-SA 4.0' },
  jungleCat: { image: jungleCat, thumb: thumbOf('jungle-cat'), author: 'Dr. Raju Kasambe', license: 'CC BY-SA 4.0' },
  goldenJackal: { image: goldenJackal, thumb: thumbOf('golden-jackal'), author: 'Shino jacob koottanad', license: 'CC BY-SA 4.0' },
  skimmer: { image: skimmer, thumb: thumbOf('indian-skimmer'), author: 'Davidvraju', license: 'CC BY-SA 4.0' },
  dalmatianPelican: { image: dalmatianPelican, thumb: thumbOf('dalmatian-pelican'), author: 'Charles J. Sharp', license: 'CC BY-SA 4.0' },
  sarusCrane: { image: sarusCrane, thumb: thumbOf('sarus-crane'), author: 'Gannu03', license: 'CC BY-SA 4.0' },
};
