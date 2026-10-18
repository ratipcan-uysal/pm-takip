// htm'i preact'in h fonksiyonuna baglar. Boylece JSX yazabiliyoruz ama
// derleme adimi gerekmiyor -- sablonlar tarayicida etiketli sablon dizesi
// olarak calisiyor.

import { h } from 'preact';
import htm from 'htm';

export const html = htm.bind(h);
export { h };
