// Tarih yardimcilari.
//
// Onemli karar: kullanicinin girdigi tarihler (sonTarih, hedefTarih, milestone
// tarihi) yerel duvar saati olarak "YYYY-MM-DD" veya "YYYY-MM-DDTHH:mm"
// bicimde saklanir -- UTC'ye cevrilmez. Boylece saat dilimi kaymasi yuzunden
// "yarin" olan bir gorev "bugun" gorunmez. Makine zaman damgalari
// (olusturma, guncelleme, aktivite ts) ise tam ISO/UTC'dir.

export function simdiISO() {
  return new Date().toISOString();
}

function ikiHane(n) {
  return String(n).padStart(2, '0');
}

/** Date -> "YYYY-MM-DD" (yerel saate gore) */
export function gunAnahtari(tarih = new Date()) {
  return `${tarih.getFullYear()}-${ikiHane(tarih.getMonth() + 1)}-${ikiHane(tarih.getDate())}`;
}

/** "YYYY-MM-DD" veya "YYYY-MM-DDTHH:mm" -> sadece gun kismi */
export function gunKismi(deger) {
  if (!deger) return null;
  return String(deger).slice(0, 10);
}

/** "YYYY-MM-DD..." -> yerel Date (gun basi). Gecersizse null. */
export function guneCevir(deger) {
  const gun = gunKismi(deger);
  if (!gun || !/^\d{4}-\d{2}-\d{2}$/.test(gun)) return null;
  const [y, a, g] = gun.split('-').map(Number);
  return new Date(y, a - 1, g);
}

/** Iki gun anahtari arasindaki tam gun farki (b - a). */
export function gunFarki(a, b) {
  const ta = guneCevir(a);
  const tb = guneCevir(b);
  if (!ta || !tb) return null;
  return Math.round((tb - ta) / 86400000);
}

/** Gun anahtarina n gun ekler, gun anahtari dondurur. */
export function gunEkle(deger, n) {
  const t = guneCevir(deger);
  if (!t) return null;
  t.setDate(t.getDate() + n);
  return gunAnahtari(t);
}

/** Ay ekler; ayin son gunune tasarken tasma olmasin diye kirpar. */
export function ayEkle(deger, n) {
  const t = guneCevir(deger);
  if (!t) return null;
  const hedefGun = t.getDate();
  t.setDate(1);
  t.setMonth(t.getMonth() + n);
  const ayinSonGunu = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(hedefGun, ayinSonGunu));
  return gunAnahtari(t);
}

/** Saat kismini korur: "2026-08-15T14:30" + yeni gun -> "2026-08-20T14:30" */
export function gunuDegistir(deger, yeniGun) {
  if (!deger || !yeniGun) return yeniGun;
  const saat = String(deger).length > 10 ? String(deger).slice(10) : '';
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
export function haftaBasi(deger) {
  const g = haftaGunu(deger);
  if (!g) return null;
  return gunEkle(deger, -(g - 1));
}
