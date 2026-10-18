// "Blokajda"ya gecerken sebebini soran modal ve onu tetikleyen ortak kanca.
//
// Neden ortak: sebep yalnizca PANODA surukleme sirasinda soruluyordu. Gorevler
// tablosundaki durum menusunden "Blokajda" secmek sebepsiz bir blokaj
// uretiyordu -- pano kartinda bos bir ⛔ rozeti, raporda gerekcesiz bir satir.
// Ayni soru her yoldan sorulmali.

import { useState } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import { ekle } from '../durum.js';
import { bugun as bugunGunu } from '../tarih.js';
import { Modal } from './ogeler.js';

export function BlokajModali({ gorev, kapat, onayla, topluMu }) {
  const [sebep, sebepAyarla] = useState(gorev.blokaj?.sebep || '');
  const [riskeEkle, riskeEkleAyarla] = useState(false);

  return html`
    <${Modal} baslik=${gorev.baslik} kapat=${kapat}>
      <form
        class="form"
        onSubmit=${(e) => {
          e.preventDefault();
          onayla({ sebep: sebep.trim() }, riskeEkle);
        }}
      >
        <input
          class="girdi"
          autofocus
          placeholder="Neyi/kimi bekliyor? (örn. hukuk onayı)"
          value=${sebep}
          onInput=${(e) => sebepAyarla(e.target.value)}
        />
        ${topluMu
          ? html`<span class="soluk minik">${M.toplu.riskKapali}</span>`
          : gorev.projeId
            ? html`<label class="onay">
                <input
                  type="checkbox"
                  checked=${riskeEkle}
                  onChange=${(e) => riskeEkleAyarla(e.target.checked)}
                />
                Projenin blokaj listesine de ekle
              </label>`
            : html`<span class="soluk minik">
                Görev bir projeye bağlı değil, o yüzden proje blokaj listesine eklenemez.
              </span>`}
        <div class="modal__ayak">
          <span></span>
          <div class="arac-cubugu">
            <button type="button" class="dugme" onClick=${kapat}>${M.ortak.iptal}</button>
            <button type="submit" class="dugme dugme--ana">Blokaja al</button>
          </div>
        </div>
      </form>
    <//>
  `;
}

/** Blokaji projenin risk/blokaj listesine de yazar. */
export function blokajRiskiEkle(gorev, blokaj) {
  if (!gorev.projeId) return;
  return ekle('riskler', {
    projeId: gorev.projeId,
    gorevId: gorev.id,
    tip: 'blokaj',
    baslik: gorev.baslik,
    aciklama: blokaj?.sebep || '',
    siddet: gorev.oncelik === 'yuksek' ? 'yuksek' : 'orta',
    acilis: bugunGunu(),
  });
}

/**
 * Sebebi sorup sonra devam eden ortak akis.
 *
 * @returns {{sor: Function, topluSor: Function, modal: any}}
 *   `sor(gorev, devam)` modali acar; kullanici onaylayinca
 *   `devam(blokaj, riskeEkle)` cagrilir. `topluSor` ayni seyi coklu secim
 *   icin yapar: tek sebep hepsine uygulanir, risk kaydi olusturma kapalidir.
 */
export function useBlokajSorusu() {
  const [istek, istekAyarla] = useState(null);

  const modal = istek
    ? html`<${BlokajModali}
        gorev=${istek.gorev}
        topluMu=${istek.topluMu}
        kapat=${() => istekAyarla(null)}
        onayla=${(blokaj, riskeEkle) => {
          const bekleyen = istek;
          istekAyarla(null);
          bekleyen.devam(blokaj, riskeEkle);
        }}
      />`
    : null;

  return {
    modal,
    sor: (gorev, devam) => istekAyarla({ gorev: { ...gorev, baslik: `"${gorev.baslik}" neden blokajda?` }, devam }),
    topluSor: (gorev, devam) => istekAyarla({ gorev, devam, topluMu: true }),
  };
}
