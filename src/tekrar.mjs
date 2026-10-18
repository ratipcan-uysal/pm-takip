// Tekrarlayan gorevlerde bir sonraki son tarihi hesaplar. Saf fonksiyon:
// disari bagimliligi yok, testten dogrudan cagrilir.
//
// Kural: yeni tarih her zaman bugunden SONRAdir. Boylece 3 hafta once
// kacirilmis haftalik bir gorev tamamlandiginda hala "geciken" olarak
// gorunmez -- bir sonraki gercek tekrarina atlar.

import { gunKismi, gunEkle, ayEkle, gunuDegistir, haftaGunu } from './tarih.mjs';

const AZAMI_ADIM = 800; // sonsuz donguye karsi emniyet

/**
 * @param {{tip:string, haftaGunleri?:number[]}} tekrar
 * @param {string|null} sonTarih  "YYYY-MM-DD" veya "YYYY-MM-DDTHH:mm"
 * @param {string} bugun         "YYYY-MM-DD"
 * @returns {string|null} yeni sonTarih (saat kismi korunur) veya tekrar yoksa null
 */
export function sonrakiTarih(tekrar, sonTarih, bugun) {
  const tip = tekrar?.tip || 'yok';
  if (tip === 'yok') return null;

  // Taban: gorevin kendi tarihi. Tarihsiz tekrarli gorevde bugunden basla.
  const taban = gunKismi(sonTarih) || bugun;

  if (tip === 'gunluk') {
    let gun = gunEkle(taban, 1);
    let adim = 0;
    while (gun <= bugun && adim++ < AZAMI_ADIM) gun = gunEkle(gun, 1);
    return gunuDegistir(sonTarih, gun);
  }

  if (tip === 'aylik') {
    let gun = ayEkle(taban, 1);
    let adim = 0;
    while (gun <= bugun && adim++ < AZAMI_ADIM) gun = ayEkle(gun, 1);
    return gunuDegistir(sonTarih, gun);
  }

  if (tip === 'haftalik') {
    const gunler = (tekrar.haftaGunleri || []).filter((g) => g >= 1 && g <= 7);

    // Belirli gun secilmemisse basitce 7 gun sonrasi.
    if (!gunler.length) {
      let gun = gunEkle(taban, 7);
      let adim = 0;
      while (gun <= bugun && adim++ < AZAMI_ADIM) gun = gunEkle(gun, 7);
      return gunuDegistir(sonTarih, gun);
    }

    // Secili gunler varsa: bugunden sonraki ilk eslesen gune atla.
    const baslangic = taban > bugun ? taban : bugun;
    let gun = gunEkle(baslangic, 1);
    for (let adim = 0; adim < AZAMI_ADIM; adim++) {
      if (gunler.includes(haftaGunu(gun))) return gunuDegistir(sonTarih, gun);
      gun = gunEkle(gun, 1);
    }
  }

  return null;
}

/** Gorev tekrarli mi? */
export function tekrarliMi(gorev) {
  return !!gorev?.tekrar && gorev.tekrar.tip && gorev.tekrar.tip !== 'yok';
}
