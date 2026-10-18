import { useState, useMemo } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import { useDurum, aktifProjeler, koleksiyonEylem } from '../durum.js';
import { bugun as bugunGunu, gunFarki } from '../tarih.js';
import { OncelikNoktasi, TarihRozeti, CipGrubu } from '../bilesenler/ogeler.js';
import { BeklemeRozeti, IlerlemeRozeti } from '../bilesenler/gorevRozet.js';
import { GorevDuzenle } from '../bilesenler/gorevDuzenle.js';
import { useBlokajSorusu, blokajRiskiEkle } from '../bilesenler/blokajModali.js';

const KOLONLAR = ['backlog', 'yapilacak', 'devam', 'blokajda', 'bitti'];

// "Bitti" kolonu zamanla yuzlerce kart tasiyabiliyor; en yeniler yeter.
const BITTI_GOSTERILEN = 15;

// Suruklenen gorevin kimligi. State'te de tutuyoruz ama o yalnizca gorsel
// geri bildirim icin: state guncellemesi eszamansiz oldugundan "drop" aninda
// henuz yazilmamis olabilir. Surukleme verisinin kendisi bu degiskende ve
// dataTransfer'da, yani her iki durumda da dogru okunuyor.
let suruklenenId = null;

function KartIcerigi({ gorev }) {
  const d = useDurum();
  const proje = d.projeler.find((p) => p.id === gorev.projeId);
  const kisi = d.kisiler.find((k) => k.id === gorev.atananKisiId);
  const blokajGun = gorev.blokaj?.baslangic ? gunFarki(gorev.blokaj.baslangic, bugunGunu()) : null;

  return html`
    <div class="kart-basi">
      <span class="soluk minik">${gorev.kod}</span>
      <${OncelikNoktasi} deger=${gorev.oncelik} />
    </div>
    <div class="kart-baslik">${gorev.baslik}</div>
    ${gorev.blokaj?.sebep
      ? html`<div class="kart-blokaj">
          ⛔ ${gorev.blokaj.sebep}
          ${blokajGun > 0 ? html`<span class="soluk"> · ${M.gorev.gunduracik(blokajGun)}</span>` : null}
        </div>`
      : null}
    <div class="kart-ayak">
      ${proje
        ? html`<span class="proje-etiket"
            ><span class="nokta" style=${{ background: proje.renk }}></span>${proje.ad}</span
          >`
        : null}
      ${kisi ? html`<span class="rozet rozet--gri">${kisi.ad}</span>` : null}
      <${BeklemeRozeti} gorev=${gorev} />
      <${IlerlemeRozeti} gorev=${gorev} />
      <${TarihRozeti} deger=${gorev.sonTarih} bitti=${gorev.durum === 'bitti'} />
    </div>
  `;
}

/** "#/pano?proje=abc" adresinden proje filtresini okur (Projeler ekranindaki
 *  "Panoda ac" baglantisi buraya boyle geliyor). */
function hashtenProje() {
  const sorguParcasi = location.hash.split('?')[1];
  return sorguParcasi ? new URLSearchParams(sorguParcasi).get('proje') : null;
}

/**
 * Secilen filtreyi adrese yazar.
 *
 * Eskiden hash yalnizca ILK cizimde okunuyordu: cipi degistirmek adresi
 * guncellemiyor, ekrandan cikip donmek filtreyi kaybettiriyordu.
 */
function hashaProjeYaz(projeId) {
  const yeni = projeId ? `#/pano?proje=${encodeURIComponent(projeId)}` : '#/pano';
  if (location.hash !== yeni) history.replaceState(null, '', yeni);
}

export function Pano() {
  const d = useDurum();
  const [projeId, projeIdHamAyarla] = useState(hashtenProje);
  const [sadeceYuksek, sadeceYuksekAyarla] = useState(false);
  const [surukleId, surukleIdAyarla] = useState(null);
  const [hedef, hedefAyarla] = useState(null); // { durum, index }
  const [duzenlenen, duzenlenenAyarla] = useState(null);
  const blokajSorusu = useBlokajSorusu();

  const projeIdAyarla = (deger) => {
    projeIdHamAyarla(deger);
    hashaProjeYaz(deger);
  };

  const kolonlar = useMemo(() => {
    const gruplar = Object.fromEntries(KOLONLAR.map((k) => [k, []]));
    for (const g of d.gorevler) {
      if (g.arsiv) continue;
      if (projeId && g.projeId !== projeId) continue;
      if (sadeceYuksek && g.oncelik !== 'yuksek') continue;
      if (gruplar[g.durum]) gruplar[g.durum].push(g);
    }
    for (const liste of Object.values(gruplar)) {
      liste.sort((a, b) => a.sira - b.sira || a.olusturma.localeCompare(b.olusturma));
    }
    return gruplar;
  }, [d.gorevler, projeId, sadeceYuksek]);

  // gorev acikca gecirilir: blokaj modali onaylandiginda surukleme durumu
  // coktan temizlenmis oluyor.
  function siralamayiGonder(gorev, hedefDurum, index, blokaj = null, riskeEkle = false) {
    if (!gorev) return;

    const kalanlar = kolonlar[hedefDurum].filter((g) => g.id !== gorev.id);
    const yeniListe = [...kalanlar.slice(0, index), gorev, ...kalanlar.slice(index)];

    koleksiyonEylem('gorevler', 'siralama', {
      durum: hedefDurum,
      sirali: yeniListe.map((g) => g.id),
      tasinanId: gorev.id,
      blokaj,
    });

    if (riskeEkle) blokajRiskiEkle(gorev, blokaj);
  }

  function birak(olay, hedefDurum, index) {
    const id = olay.dataTransfer?.getData('text/plain') || suruklenenId;
    const gorev = d.gorevler.find((g) => g.id === id);
    suruklenenId = null;
    surukleIdAyarla(null);
    hedefAyarla(null);
    if (!gorev) return;

    // Ayni yerde birakildiysa sunucuya gitmeye gerek yok.
    const mevcutIndex = kolonlar[hedefDurum].findIndex((g) => g.id === gorev.id);
    if (gorev.durum === hedefDurum && (mevcutIndex === index || mevcutIndex === index - 1)) return;

    // Blokaja tasiniyorsa once sebebini soruyoruz.
    if (hedefDurum === 'blokajda' && gorev.durum !== 'blokajda') {
      blokajSorusu.sor(gorev, (blokaj, riskeEkle) =>
        siralamayiGonder(gorev, 'blokajda', index, blokaj, riskeEkle)
      );
      return;
    }
    siralamayiGonder(gorev, hedefDurum, index);
  }

  /**
   * Fare kartin ust yarisindaysa oncesine, alt yarisindaysa sonrasina.
   * Hem dragover'da cizgiyi gostermek hem drop'ta index'i hesaplamak icin
   * ayni fonksiyon kullaniliyor -- drop aninda state'e guvenmeye gerek kalmiyor.
   */
  function kartIndexi(olay, kartIndex) {
    const kutu = olay.currentTarget.getBoundingClientRect();
    return olay.clientY < kutu.top + kutu.height / 2 ? kartIndex : kartIndex + 1;
  }

  return html`
    <div class="sayfa-basi">
      <div class="sayfa-basi__sol">
        <h1>${M.menu.pano}</h1>
        <span class="soluk">Kartları sürükleyerek durumunu değiştir</span>
      </div>
      <div class="arac-cubugu">
        <button
          class=${'dugme' + (sadeceYuksek ? ' dugme--ana' : '')}
          onClick=${() => sadeceYuksekAyarla(!sadeceYuksek)}
        >
          ⚡ Yüksek öncelik
        </button>
        <a class="dugme" href="#/gorevler">Tablo görünümü</a>
        <button class="dugme dugme--ana" onClick=${() => duzenlenenAyarla({})}>
          + ${M.gorev.yeni}
        </button>
      </div>
    </div>

    <${CipGrubu}
      sinif="cip-grubu--pano"
      deger=${projeId}
      degisti=${projeIdAyarla}
      bosEtiket=${M.ortak.tumu}
      secenekler=${aktifProjeler().map((p) => ({ deger: p.id, ad: p.ad, renk: p.renk }))}
    />

    <div class="pano">
      ${KOLONLAR.map((kolonDurum) => {
        const tumu = kolonlar[kolonDurum];
        // Bitti kolonunda yalnizca en yeniler; gerisi arsivlenene kadar gizli.
        const gizlenen = kolonDurum === 'bitti' ? Math.max(0, tumu.length - BITTI_GOSTERILEN) : 0;
        const liste = gizlenen ? tumu.slice(gizlenen) : tumu;
        return html`
          <section
            class=${'pano__kolon' + (hedef?.durum === kolonDurum ? ' pano__kolon--hedef' : '')}
            key=${kolonDurum}
            onDragOver=${(e) => {
              e.preventDefault();
              hedefAyarla({ durum: kolonDurum, index: liste.length });
            }}
            onDrop=${(e) => {
              e.preventDefault();
              birak(e, kolonDurum, liste.length);
            }}
          >
            <div class="pano__kolonBasi">
              <span class=${kolonDurum === 'blokajda' && tumu.length ? 'baslik--uyari' : ''}>
                ${M.durum[kolonDurum]}
              </span>
              <span class="bolum__sayi">${tumu.length}</span>
            </div>

            <div class="pano__kartlar">
              ${gizlenen
                ? html`<div class="pano__gizlenen">
                    ${M.pano.gizlenenBitti(gizlenen)}
                    <a href="#/ayarlar">${M.pano.arsivle}</a>
                  </div>`
                : null}
              ${liste.map(
                (gorev, i) => html`
                  ${hedef?.durum === kolonDurum && hedef.index === i
                    ? html`<div class="pano__yer"></div>`
                    : null}
                  <article
                    key=${gorev.id}
                    class=${'pano__kart' + (surukleId === gorev.id ? ' pano__kart--suruklenen' : '')}
                    draggable
                    onDragStart=${(e) => {
                      suruklenenId = gorev.id;
                      e.dataTransfer.setData('text/plain', gorev.id);
                      e.dataTransfer.effectAllowed = 'move';
                      surukleIdAyarla(gorev.id);
                    }}
                    onDragEnd=${() => {
                      suruklenenId = null;
                      surukleIdAyarla(null);
                      hedefAyarla(null);
                    }}
                    onDragOver=${(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      hedefAyarla({ durum: kolonDurum, index: kartIndexi(e, i) });
                    }}
                    onDrop=${(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      birak(e, kolonDurum, kartIndexi(e, i));
                    }}
                    onClick=${() => duzenlenenAyarla(gorev)}
                  >
                    <${KartIcerigi} gorev=${gorev} />
                  </article>
                `
              )}
              ${hedef?.durum === kolonDurum && hedef.index >= liste.length
                ? html`<div class="pano__yer"></div>`
                : null}
              ${!liste.length && hedef?.durum !== kolonDurum
                ? html`<div class="pano__bos">Boş</div>`
                : null}
            </div>
          </section>
        `;
      })}
    </div>

    ${blokajSorusu.modal}

    ${duzenlenen
      ? html`<${GorevDuzenle}
          gorev=${duzenlenen.id ? duzenlenen : null}
          onDeger=${duzenlenen.id ? {} : { projeId }}
          kapat=${() => duzenlenenAyarla(null)}
        />`
      : null}
  `;
}
