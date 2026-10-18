// markdown.js'teki saf ciziciyi saran Preact bileseni.
//
// Ayri dosya: markdown.js hicbir sey import etmiyor ki node --test ile
// dogrudan sinanabilsin (aksiyon.js ile ayni gerekce).

import { html } from '../html.js';
import { markdownaHtml } from '../markdown.js';

export function Markdown({ metin, sinif }) {
  // dangerouslySetInnerHTML guvenli: markdownaHtml girdiyi once kaciriyor,
  // uretilen etiketler yalnizca ciziciden geliyor.
  return html`<div
    class=${'md' + (sinif ? ' ' + sinif : '')}
    dangerouslySetInnerHTML=${{ __html: markdownaHtml(metin) }}
  ></div>`;
}
