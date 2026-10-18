// Secim varken alttan cikan toplu eylem cubugu.
//
// Neden gerekli: 5 gorevin onceligini degistirmek 10 etkilesim ve 5 ayri
// dosya yazmasi demekti; ustelik siralama o alandaysa her degisiklikten sonra
// satir imlecin altindan kayiyor ve bir sonraki hedefi yeniden bulmak
// gerekiyordu. Tek istek, tek yazma, tek secim.

import { useState } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import { koleksiyonEylem, uyar } from '../durum.js';
import { Secim } from './ogeler.js';

const DURUMLAR = ['backlog', 'yapilacak', 'devam', 'blokajda', 'bitti'];
const ONCELIKLER = ['yuksek', 'orta', 'dusuk'];

export function TopluCubuk({ idler, kisiler, projeSecenekleri, temizle, blokajSor }) {
  const [calisiyor, calisiyorAyarla] = useState(false);
  // Toplu "bitti"de atlanan tekrarli gorevler; kullanici isterse otelenir.
  const [atlanan, atlananAyarla] = useState([]);

  if (!idler.length) return null;

  async function uygula(degisiklikler, ek = {}) {
    calisiyorAyarla(true);
    atlananAyarla([]);
    try {
      const sonuc = await koleksiyonEylem('gorevler', 'toplu-guncelle', {
        idler,
        degisiklikler,
        ...ek,
      });
      if (!sonuc) return;
      if (sonuc.atlanan?.length) atlananAyarla(sonuc.atlanan);
      uyar(M.toplu.uygulandi(sonuc.guncellenen), 'bilgi');
    } finally {
      calisiyorAyarla(false);
    }
  }

  /** Durum degisimi: "Blokajda" ise sebebi bir kez soruyoruz, hepsine uygulaniyor. */
  function durumUygula(yeniDurum) {
    if (!yeniDurum) return;
    if (yeniDurum === 'blokajda') {
      // riskeEkle toplu modda kapali: kayit basina bir risk uretiyor, 200
      // gorev 200 neredeyse ayni risk kaydi demek olurdu.
      blokajSor({ baslik: M.toplu.blokajBasligi(idler.length) }, (blokaj) =>
        uygula({ durum: yeniDurum }, { blokaj })
      );
      return;
    }
    uygula({ durum: yeniDurum });
  }

  return html`
    <div class="toplu-cubuk">
      <span class="toplu-cubuk__sayi">${M.toplu.secili(idler.length)}</span>

      <${Secim}
        deger=${null}
        degisti=${durumUygula}
        devreDisi=${calisiyor}
        bosEtiket=${M.gorev.durumAlan}
        secenekler=${DURUMLAR.map((s) => ({ deger: s, ad: M.durum[s] }))}
      />
      <${Secim}
        deger=${null}
        degisti=${(v) => v && uygula({ oncelik: v })}
        devreDisi=${calisiyor}
        bosEtiket=${M.gorev.oncelikAlan}
        secenekler=${ONCELIKLER.map((o) => ({ deger: o, ad: M.oncelik[o] }))}
      />
      ${kisiler.length
        ? html`<${Secim}
            deger=${null}
            degisti=${(v) => uygula({ atananKisiId: v })}
            devreDisi=${calisiyor}
            bosEtiket=${M.gorev.atanan}
            secenekler=${[
              { deger: '', ad: M.gorev.atanmamis },
              ...kisiler.map((k) => ({ deger: k.id, ad: k.ad })),
            ]}
          />`
        : null}
      ${projeSecenekleri.length
        ? html`<${Secim}
            deger=${null}
            degisti=${(v) => uygula({ projeId: v })}
            devreDisi=${calisiyor}
            bosEtiket=${M.gorev.proje}
            secenekler=${[{ deger: '', ad: M.gorev.projesiz }, ...projeSecenekleri]}
          />`
        : null}

      <button class="dugme dugme--kucuk" disabled=${calisiyor} onClick=${() => uygula({ arsiv: true })}>
        ${M.gorev.arsivle}
      </button>

      <div class="toplu-cubuk__sag">
        ${atlanan.length
          ? html`
              <span class="rozet rozet--sari">${M.toplu.atlandi(atlanan.length)}</span>
              <button
                class="dugme dugme--kucuk"
                disabled=${calisiyor}
                onClick=${() => uygula({ durum: 'bitti' }, { tekrarliDavranis: 'otele' })}
              >
                ${M.toplu.oteleyerekTamamla}
              </button>
            `
          : null}
        <button class="dugme dugme--sade dugme--kucuk" onClick=${temizle}>
          ${M.toplu.secimiBirak}
        </button>
      </div>
    </div>
  `;
}
