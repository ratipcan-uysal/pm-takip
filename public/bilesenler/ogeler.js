// Ekranlarin paylastigi kucuk arayuz parcalari.

import { useEffect } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import { durum } from '../durum.js';
import { bicimle, yakinlik, kova } from '../tarih.js';

/**
 * Bir `href`e yazilmasi guvenli mi?
 *
 * `javascript:` bir adres, tiklandiginda sayfanin kendi origin'inde kod
 * calistirir. Sunucu artik bu adresleri reddediyor ama istemci tarafi ikinci
 * savunma: geri yuklenen bir yedek dosyasi ya da elle duzenlenmis veri
 * dogrulamayi hic gormeden ekrana gelebiliyor.
 *
 * Notlar ekraninda bu kontrol vardi, Gorevler ve Projeler'de yoktu; ayni
 * kontrolun uc kopyasi olmasin diye buraya alindi.
 *
 * @returns {string|null} guvenliyse adresin kendisi, degilse null
 */
export function guvenliUrl(url) {
  return /^https?:\/\//i.test(String(url || '')) ? url : null;
}

/**
 * Oncelik renkleri -- tek kaynak. Kirmizi / turuncu / yesil, uygulamanin her
 * yerinde ayni: tablodaki acilir menu, pano ve Bugun'deki nokta, filtre cipi.
 *
 * Renk tek basina bilgi tasimiyor: her yuzeyde etiket metni de duruyor
 * ("Yuksek"/"Orta"/"Dusuk") ya da `title` ile veriliyor. Renk yalnizca goz
 * gezdirme hizini artiriyor -- renk korlugunde de ekran calismaya devam eder.
 *
 * `--yesil` bu uygulamada "yolunda" anlamina da geliyor; dusuk oncelikte de
 * yaptigi cagrisim ayni yonde (acele yok), o yuzden ayri bir ton acilmadi.
 */
export const ONCELIK_RENK = {
  yuksek: 'var(--kirmizi)',
  orta: 'var(--sari)',
  dusuk: 'var(--yesil)',
};

/** CSS tarafinin karsiligi. `.oncelik--*` siniflari `--oncelik-renk` tanimlar. */
export function oncelikSinifi(deger) {
  return ONCELIK_RENK[deger] ? 'oncelik--' + deger : '';
}

/** Metinli oncelik rozeti -- listede goz gezdirirken nokta tek basina okunmuyor. */
export function OncelikRozeti({ deger, sadeceYuksek }) {
  if (!deger) return null;
  // Kalabaligi artirmamak icin bazi yerlerde sadece "Yuksek" gosteriyoruz;
  // orta zaten varsayilan, dusuk de dikkat cekmemeli.
  if (sadeceYuksek && deger !== 'yuksek') return null;

  const sinif =
    deger === 'yuksek' ? 'rozet--kirmizi' : deger === 'orta' ? 'rozet--sari' : 'rozet--yesil';
  return html`<span class=${'rozet ' + sinif}>${M.oncelik[deger] || deger}</span>`;
}

export function OncelikNoktasi({ deger }) {
  return html`<span
    class="nokta"
    style=${{ background: ONCELIK_RENK[deger] || 'var(--soluk)' }}
    title=${M.oncelik[deger] || deger}
  ></span>`;
}

/** Son tarihi kovasina gore renklendirerek gosterir. */
export function TarihRozeti({ deger, bitti }) {
  if (!deger) return null;
  const k = kova(deger);
  const sinif =
    bitti ? 'rozet--gri'
    : k === 'geciken' ? 'rozet--kirmizi'
    : k === 'bugun' ? 'rozet--sari'
    : 'rozet--gri';
  return html`<span class=${'rozet ' + sinif} title=${bicimle(deger)}>${yakinlik(deger)}</span>`;
}

export function BosDurum({ mesaj }) {
  return html`<div class="bos-durum">${mesaj || M.ortak.bosListe}</div>`;
}

/**
 * Kalici bilgi seridi. Uyari balonlarindan (uyar()) farki: kendiliginden
 * kaybolmaz. Kullanicinin gormesi sart olan, eylem gerektiren mesajlar icin
 * -- kaydedilmemis taslak, veri klasoru tasindi, ikinci sekme acildi gibi.
 *
 * @param {{tip?: 'bilgi'|'uyari', children: any, eylemler?: any}} props
 */
export function Serit({ tip = 'bilgi', children, eylemler }) {
  return html`
    <div class=${'serit serit--' + tip}>
      <div class="serit__metin">${children}</div>
      ${eylemler ? html`<div class="serit__eylemler">${eylemler}</div>` : null}
    </div>
  `;
}

/**
 * @param {{baslik:string, children:any, kapat:Function, genis?:boolean,
 *          kirliMi?:() => boolean}} props
 *   `kirliMi`: kaydedilmemis degisiklik var mi? Doluysa Escape ve disari tik
 *   once onay sorar.
 */
export function Modal({ baslik, children, kapat, genis, kirliMi }) {
  // Kaza sonucu kapanmaya karsi tek savunma. Gorev modali aciklamanin (20.000
  // karakter), kontrol listesinin ve bekleme kaydinin TEK duzenleme yeri ve
  // formu tamamen yerel; Escape'e yanlislikla basmak 15 dakikalik girisi
  // tamamen siliyordu. Notlar editorunde bunun karsiligi taslak sistemi var,
  // modalde hicbir sey yoktu.
  const kapatmayiDene = () => {
    if (kirliMi?.() && !confirm(M.ortak.kaydedilmemisUyari)) return;
    kapat();
  };

  useEffect(() => {
    const f = (e) => {
      if (e.key !== 'Escape') return;
      // Acik bir <select> ya da tarih seciciyi Escape ile kapatmak modalin
      // tamamini kapatiyordu. Tarayici olayi zaten islediyse dokunmuyoruz.
      if (e.defaultPrevented) return;
      kapatmayiDene();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });

  return html`
    <div class="ortu" onClick=${(e) => e.target === e.currentTarget && kapatmayiDene()}>
      <div
        class=${'modal' + (genis ? ' modal--genis' : '')}
        role="dialog"
        aria-modal="true"
        aria-label=${baslik}
      >
        <div class="modal__basi">
          <h2>${baslik}</h2>
          <button class="dugme dugme--sade" onClick=${kapatmayiDene} title=${M.ortak.kapat}>
            ✕
          </button>
        </div>
        <div class="modal__govde">${children}</div>
      </div>
    </div>
  `;
}

/** Etiketli alan sarmalayicisi. */
export function Alan({ etiket, children, genis }) {
  return html`
    <label class=${'etiketli' + (genis ? ' etiketli--genis' : '')}>
      <span>${etiket}</span>
      ${children}
    </label>
  `;
}

/**
 * Acilir menu yerine tek tikla secilen cip grubu.
 *
 * Native <select> menusu macOS'ta tetikleyicinin uzerine tasarak aciliyor ve
 * konumu CSS ile duzeltilemiyor. Az sayida secenek varsa cip hem bu sorunu
 * ortadan kaldiriyor hem de secenekleri tek bakista gosteriyor.
 *
 * @param {{deger:any, degisti:Function, secenekler:{deger:any,ad:string,renk?:string}[],
 *          bosEtiket?:string}} props
 */
export function CipGrubu({ deger, degisti, secenekler, bosEtiket, sinif }) {
  const cip = (secenek, aktif) => html`
    <button
      key=${secenek.deger ?? '_tumu'}
      type="button"
      class=${'cip' + (aktif ? ' cip--aktif' : '')}
      onClick=${() => degisti(aktif && secenek.deger !== null ? null : secenek.deger)}
      title=${secenek.ad}
    >
      ${secenek.renk
        ? html`<span class="nokta" style=${{ background: secenek.renk }}></span>`
        : null}
      ${secenek.ad}
      ${secenek.sayi !== undefined ? html`<span class="cip__sayi">${secenek.sayi}</span>` : null}
    </button>
  `;

  return html`
    <div class=${'cip-grubu' + (sinif ? ' ' + sinif : '')}>
      ${bosEtiket ? cip({ deger: null, ad: bosEtiket }, deger === null || deger === undefined) : null}
      ${secenekler.map((s) => cip(s, deger === s.deger))}
    </div>
  `;
}

export function Secim({ deger, degisti, secenekler, bosEtiket, devreDisi, baslik, sinif }) {
  return html`
    <select
      class=${'secim' + (sinif ? ' ' + sinif : '')}
      value=${deger ?? ''}
      disabled=${!!devreDisi}
      title=${baslik}
      onChange=${(e) => degisti(e.target.value || null)}
    >
      ${bosEtiket ? html`<option value="">${bosEtiket}</option>` : null}
      ${secenekler.map((s) => html`<option key=${s.deger} value=${s.deger}>${s.ad}</option>`)}
    </select>
  `;
}
