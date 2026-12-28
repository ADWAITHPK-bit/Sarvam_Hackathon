import en from './locales/en-IN.json';
import hi from './locales/hi-IN.json';
import bn from './locales/bn-IN.json';
import gu from './locales/gu-IN.json';
import kn from './locales/kn-IN.json';
import ml from './locales/ml-IN.json';
import mr from './locales/mr-IN.json';
import od from './locales/od-IN.json';
import pa from './locales/pa-IN.json';
import ta from './locales/ta-IN.json';
import te from './locales/te-IN.json';
const copies: Record<string, typeof en> = {'en-IN': en, 'hi-IN': hi, 'bn-IN': bn, 'gu-IN': gu, 'kn-IN': kn, 'ml-IN': ml, 'mr-IN': mr, 'od-IN': od, 'pa-IN': pa, 'ta-IN': ta, 'te-IN': te};
export function recipientCopy(code = 'hi-IN') { return copies[code] || hi; }
