// Arayuz tarafi tarih yardimcilari.
// src/tarih.mjs ile ayni kurallar: kullanici tarihleri yerel duvar saati
// olarak "YYYY-MM-DD" / "YYYY-MM-DDTHH:mm" saklanir, UTC'ye cevrilmez.

const bicimGun = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
const bicimGunYil = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
const bicimSaat = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });

function ikiHane(n) {
  return String(n).padStart(2, '0');
}

export function gunAnahtari(tarih = new Date()) {
  return `${tarih.getFullYear()}-${ikiHane(tarih.getMonth() + 1)}-${ikiHane(tarih.getDate())}`;
}

export function bugun() {
  return gunAnahtari();
}

/** Makine zaman damgasi (degisiklik kaydi vb. icin). */
export function simdiISO() {
  return new Date().toISOString();
}

export function gunKismi(deger) {
  return deger ? String(deger).slice(0, 10) : null;
}

export function saatKismi(deger) {
  return deger && String(deger).length > 10 ? String(deger).slice(11, 16) : '';
}

export function guneCevir(deger) {
  const gun = gunKismi(deger);
  if (!gun || !/^\d{4}-\d{2}-\d{2}$/.test(gun)) return null;
  const [y, a, g] = gun.split('-').map(Number);
  return new Date(y, a - 1, g);
}

export function gunFarki(a, b) {
  const ta = guneCevir(a);
  const tb = guneCevir(b);
  if (!ta || !tb) return null;
  return Math.round((tb - ta) / 86400000);
}

export function gunEkle(deger, n) {
  const t = guneCevir(deger);
  if (!t) return null;
  t.setDate(t.getDate() + n);
  return gunAnahtari(t);
}

/** Saat kismini koruyarak gunu degistirir. */
export function gunuDegistir(deger, yeniGun) {
  if (!yeniGun) return null;
  const saat = deger && String(deger).length > 10 ? String(deger).slice(10) : '';
  return yeniGun + saat;
}

/** Pazartesi=1 ... Pazar=7 (ISO). */
export function haftaGunu(deger) {
  const t = guneCevir(deger);
  if (!t) return null;
  const js = t.getDay(); // 0 = Pazar
  return js === 0 ? 7 : js;
}

/** Verilen gunun icinde bulundugu haftanin pazartesisi. */
export function haftaBasiGunu(deger) {
  const g = haftaGunu(deger);
  if (!g) return null;
  return gunEkle(deger, -(g - 1));
}

/** "15 Ağu" / "15 Ağu 2027" (farkli yilsa yil da yazilir) + varsa saat. */
export function bicimle(deger) {
  const t = guneCevir(deger);
  if (!t) return '';
  const ayniYil = t.getFullYear() === new Date().getFullYear();
  let metin = (ayniYil ? bicimGun : bicimGunYil).format(t);
  const saat = saatKismi(deger);
  if (saat) metin += ` ${saat}`;
  return metin;
}

/** Insan diliyle yakinlik: "Bugün", "Yarın", "3 gün gecikti"… */
export function yakinlik(deger) {
  const fark = gunFarki(bugun(), deger);
  if (fark === null) return '';
  if (fark === 0) return 'Bugün';
  if (fark === 1) return 'Yarın';
  if (fark === -1) return 'Dün';
  if (fark < 0) return `${-fark} gün gecikti`;
  if (fark <= 7) return `${fark} gün sonra`;
  return bicimle(deger);
}

/** Makine zaman damgasi (ISO/UTC) -> "9 Ağu 14:03" */
export function damgaBicimle(iso) {
  if (!iso) return '';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  return `${bicimGun.format(t)} ${bicimSaat.format(t)}`;
}

/** Gorev/milestone tarihine gore hangi kova: geciken | bugun | buHafta | ileri | tarihsiz */
export function kova(sonTarih) {
  if (!sonTarih) return 'tarihsiz';
  const fark = gunFarki(bugun(), sonTarih);
  if (fark === null) return 'tarihsiz';
  if (fark < 0) return 'geciken';
  if (fark === 0) return 'bugun';
  if (fark <= 7) return 'buHafta';
  return 'ileri';
}
