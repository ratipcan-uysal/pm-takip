// Bekleme ("birinden cevap bekliyorum") ve kontrol listesi icin ortak hesap ve
// rozetler. Bugun, Gorevler ve Pano ekranlarinin ucu de bunlari kullaniyor --
// esik ve bicimlendirme her ekranda ayri yazilsaydi biri guncellenip digeri
// unutulurdu (bu dosyada `durumYanEtkileri` ile bir kez yasandi).

import { html } from '../html.js';
import { M } from '../metinler.js';
import { bugun as bugunGunu, gunFarki } from '../tarih.js';

/**
 * Gorev su an birini bekliyor mu?
 *
 * Bitmis gorev bilerek haric: is kapandiysa artik kimseyi kovalamiyorsundur,
 * ama kaydi silmiyoruz -- gorev yeniden acilirsa bekleme oldugu yerden devam
 * etsin. Yani "bekleme kaydi var" ile "su an bekleniyor" ayri sorular.
 */
export function beklemeAktif(gorev) {
  return !!gorev?.bekleme && gorev.durum !== 'bitti';
}

/** Kac gundur bekleniyor? Damga yoksa 0. */
export function beklemeGunu(gorev) {
  const bas = gorev?.bekleme?.baslangic;
  if (!bas) return 0;
  return gunFarki(bas.slice(0, 10), bugunGunu()) ?? 0;
}

/**
 * Hatirlatma gunu geldi (ya da gecti) mi?
 *
 * "Gecti"yi de dahil ediyoruz: hafta sonu uygulamayi acmadiysan pazartesi
 * hatirlatmanin kaybolmus olmasi ozelligin tek isini yapmamasi demek olurdu.
 */
export function hatirlatmaGeldiMi(gorev) {
  if (!beklemeAktif(gorev)) return false;
  const gun = gorev.bekleme.hatirlat;
  return !!gun && gun.slice(0, 10) <= bugunGunu();
}

/** @returns {{biten:number, toplam:number}} */
export function altGorevIlerleme(gorev) {
  const liste = gorev?.altGorevler || [];
  return { biten: liste.filter((m) => m.bitti).length, toplam: liste.length };
}

/** Beklemenin uzerinden gecen sure metni. */
export function beklemeMetni(gorev) {
  const gun = beklemeGunu(gorev);
  const kim = gorev.bekleme?.kim?.trim();
  return gun > 0 ? `${M.bekleme.rozet(kim)} · ${M.bekleme.gundur(gun)}` : M.bekleme.rozet(kim);
}

/**
 * Satir altindaki bekleme rozeti. Hatirlatma gunu geldiyse sari, aksi halde
 * gri: bekliyor olmak tek basina bir sorun degil, VAKTI GELMIS bekleyis sorun.
 * Her bekleyisi sari yapsaydik renk hicbir sey ayirt etmezdi.
 */
export function BeklemeRozeti({ gorev, tikla }) {
  if (!beklemeAktif(gorev)) return null;
  const b = gorev.bekleme;
  const vakti = hatirlatmaGeldiMi(gorev);
  const sinif = 'rozet ' + (vakti ? 'rozet--sari' : 'rozet--gri');
  const ipucu = M.bekleme.ipucu(b.kim?.trim(), b.konu?.trim(), beklemeGunu(gorev));

  if (!tikla) return html`<span class=${sinif} title=${ipucu}>${beklemeMetni(gorev)}</span>`;
  return html`<button type="button" class=${sinif + ' rozet--dugme'} title=${ipucu} onClick=${tikla}>
    ${beklemeMetni(gorev)}
  </button>`;
}

/**
 * Kontrol listesi ilerlemesi. Metnin yaninda ince bir dolgu cubugu var:
 * "3/8" sayisi kesin bilgi verir ama goz gezdirirken okunmaz, cubuk okunur.
 */
export function IlerlemeRozeti({ gorev, tikla, acik }) {
  const { biten, toplam } = altGorevIlerleme(gorev);
  if (!toplam) return null;

  const tamam = biten === toplam;
  const icerik = html`
    <span class="ilerleme__cubuk">
      <span class="ilerleme__dolgu" style=${{ width: `${Math.round((biten / toplam) * 100)}%` }}></span>
    </span>
    ${M.altGorev.ilerleme(biten, toplam)}
  `;
  const sinif =
    'rozet ilerleme' + (tamam ? ' rozet--yesil' : ' rozet--gri') + (acik ? ' rozet--mor' : '');
  const ipucu = M.altGorev.ipucu(biten, toplam);

  if (!tikla) return html`<span class=${sinif} title=${ipucu}>${icerik}</span>`;
  return html`<button type="button" class=${sinif + ' rozet--dugme'} title=${ipucu} onClick=${tikla}>
    ${icerik}
  </button>`;
}
