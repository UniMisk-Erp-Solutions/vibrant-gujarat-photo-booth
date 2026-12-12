import en from './en.js';
import gu from './gu.js';
import hi from './hi.js';

// Labels are written in their own script so visitors can recognise them.
export const LANGUAGES = [
  { code: 'en', label: 'English', messages: en },
  { code: 'gu', label: 'ગુજરાતી', messages: gu },
  { code: 'hi', label: 'हिन्दी', messages: hi },
];

export const DEFAULT_LANGUAGE = 'en';
