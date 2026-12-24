// Registers the Portuguese dictionary synchronously. For the server and the
// test setup only: importing this from client code ships it to every page.
import { LANGUAGE_PTPT, registerDictionary } from './index';
import ptPT from './pt-PT.json';

registerDictionary(LANGUAGE_PTPT, ptPT);
