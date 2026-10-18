// Acilista calisan bakim isleri.
//
// Aktivite gunlugunun budanmasi (aktivite.mjs) gibi, bunlar da veri
// yuklendikten hemen sonra bir kez calisiyor. Arka planda zamanlayici
// tutmuyoruz: uygulama kisisel ve gunlerce acik kalsa bile bir sonraki
// aciliste yakalaniyor.

import * as depo from './depo.mjs';

/**
 * Bitmis bir gorev bu kadar saat sonra kendiliginden arsivlenir.
 *
 * Neden arsiv, silme degil: rapor ekraninin "bu donem bitenler" bolumu bitmis
 * gorevlerden okuyor (rapor.mjs). Silinselerdi 7 gunden eski hicbir donemin
 * raporunda tamamlanan is gorunmezdi. Arsivleme "kalabaligi" ayni sekilde
 * kaldiriyor -- kayit Bugun, Pano, Gorevler ve proje sayaclarindan cikiyor --
 * ama gecmis duruyor ve geri alinabiliyor.
 */
export const BITMIS_ARSIV_SAATI = 168; // 7 gun

/**
 * Belirtilen sureden once tamamlanmis gorevleri arsivler.
 *
 * Tekrarli gorevler etkilenmiyor: onlar "bitti" durumuna hic gecmiyor,
 * bir sonraki tarihlerine oteleniyor.
 *
 * @returns {number} arsivlenen gorev sayisi
 */
export function bitmisleriArsivle(saat = BITMIS_ARSIV_SAATI) {
  const esik = Date.now() - saat * 3600_000;

  const plan = depo
    .listele('gorevler')
    .filter((gorev) => {
      if (gorev.durum !== 'bitti' || gorev.arsiv) return false;
      // `bitis` yoksa (disaridan aktarilmis ya da eski kayit) son tamamlanma,
      // o da yoksa son guncelleme damgasina duseriz.
      const damga = Date.parse(gorev.bitis || gorev.sonTamamlanma || gorev.guncelleme || '');
      return Number.isFinite(damga) && damga <= esik;
    })
    .map((gorev) => ({ id: gorev.id, degisiklikler: { arsiv: true } }));

  // Tek yazma; yuzlerce gorev birikmis olsa bile acilisi geciktirmez.
  if (plan.length) depo.topluGuncelle('gorevler', plan);
  return plan.length;
}
