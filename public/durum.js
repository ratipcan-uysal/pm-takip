// Istemci tarafi veri deposu + API istemcisi.
//
// Tek bir global nesne ve abonelik listesi tutuyoruz; ekranlar useDurum() ile
// bu nesneye baglaniyor. Veri kucuk oldugu icin sunucu yaniti geldiginde ilgili
// kaydi yerinde guncelleyip tek seferde yeniden ciziyoruz.

import { useState, useEffect } from 'preact/hooks';

export const KOLEKSIYONLAR = ['kisiler', 'projeler', 'milestonelar', 'riskler', 'notlar', 'gorevler'];

export const durum = {
  yuklendi: false,
  hata: null,
  meta: null,
  kisiler: [],
  projeler: [],
  milestonelar: [],
  riskler: [],
  notlar: [],
  gorevler: [],
  uyarilar: [],
  cokSekme: false, // uygulama birden fazla sekmede acik mi
};

const dinleyiciler = new Set();

export function bildir() {
  for (const f of dinleyiciler) f();
}

export function useDurum() {
  const [, ayarla] = useState(0);
  useEffect(() => {
    const f = () => ayarla((n) => n + 1);
    dinleyiciler.add(f);
    return () => dinleyiciler.delete(f);
  }, []);
  return durum;
}

let uyariNo = 0;

export function uyar(mesaj, tip = 'hata') {
  const id = ++uyariNo;
  durum.uyarilar = [...durum.uyarilar, { id, mesaj, tip }];
  bildir();
  setTimeout(() => {
    durum.uyarilar = durum.uyarilar.filter((u) => u.id !== id);
    bildir();
  }, tip === 'hata' ? 6000 : 2500);
}

async function istek(yol, secenekler = {}) {
  const yanit = await fetch(yol, {
    headers: { 'Content-Type': 'application/json' },
    ...secenekler,
    body: secenekler.govde === undefined ? undefined : JSON.stringify(secenekler.govde),
  });
  const metin = await yanit.text();
  const govde = metin ? JSON.parse(metin) : null;
  if (!yanit.ok) throw new Error(govde?.hata || `Sunucu hatasi (${yanit.status})`);
  return govde;
}

export async function tumunuYukle() {
  try {
    const [meta, ...listeler] = await Promise.all([
      istek('/api/durum'),
      ...KOLEKSIYONLAR.map((kol) => istek(`/api/${kol}`)),
    ]);
    durum.meta = meta;
    KOLEKSIYONLAR.forEach((kol, i) => {
      durum[kol] = listeler[i];
    });
    durum.hata = null;
  } catch (hata) {
    durum.hata = hata.message;
  } finally {
    durum.yuklendi = true;
    bildir();
  }
}

export async function ekle(kol, nesne) {
  try {
    const kayit = await istek(`/api/${kol}`, { method: 'POST', govde: nesne });
    durum[kol] = [...durum[kol], kayit];
    bildir();
    return kayit;
  } catch (hata) {
    uyar(hata.message);
    return null;
  }
}

export async function guncelle(kol, id, degisiklikler) {
  const oncekiListe = durum[kol];
  // Iyimser guncelleme: yazi yazarken veya kart surukletirken arayuz beklemesin.
  durum[kol] = durum[kol].map((k) => (k.id === id ? { ...k, ...degisiklikler } : k));
  bildir();
  try {
    const kayit = await istek(`/api/${kol}/${id}`, { method: 'PATCH', govde: degisiklikler });
    durum[kol] = durum[kol].map((k) => (k.id === id ? kayit : k));
    bildir();
    return kayit;
  } catch (hata) {
    durum[kol] = oncekiListe; // sunucu reddettiyse geri al
    uyar(hata.message);
    bildir();
    return null;
  }
}

export async function sil(kol, id) {
  try {
    await istek(`/api/${kol}/${id}`, { method: 'DELETE' });
    durum[kol] = durum[kol].filter((k) => k.id !== id);
    bildir();
    return true;
  } catch (hata) {
    uyar(hata.message);
    return false;
  }
}

/**
 * Koleksiyon seviyesinde eylem: POST /api/<kol>/<ad>
 * Sunucu koleksiyonun tamamini dondururse yerel listeyi tumden degistiririz.
 */
export async function koleksiyonEylem(kol, ad, govde = {}) {
  try {
    const sonuc = await istek(`/api/${kol}/${ad}`, { method: 'POST', govde });
    // Sunucu koleksiyonu ya dogrudan dizi olarak ya da {sayac, <kol>: [...]}
    // seklinde donebiliyor; ikisinde de yerel listeyi tazeliyoruz.
    const liste = Array.isArray(sonuc) ? sonuc : Array.isArray(sonuc?.[kol]) ? sonuc[kol] : null;
    if (liste) {
      durum[kol] = liste;
      bildir();
    }
    return sonuc;
  } catch (hata) {
    uyar(hata.message);
    await tumunuYukle(); // iyimser degisikligi geri almak yerine gercegi cek
    return null;
  }
}

/**
 * Uygulama gunlerce acik kalabilir. Iki sorunu birden cozuyoruz:
 *  1) Gece yarisi gecince "Bugun" kovalari eski gune gore hesaplanmis kalir.
 *  2) Veri disaridan degistiyse (baska sekme, yedekten geri yukleme) ekran eskir.
 * Sekmeye her donusta tazeliyor, acikken de gun degisimini kolluyoruz.
 */
/**
 * Ayni uygulamayi ikinci bir sekmede acmak, ozellikle not editorunde
 * (icerik butun olarak gonderiliyor) birinin digerinin yazdigini ezmesine
 * yol acabilir. Sunucu tarafindaki kilit farkli SURECLERI engelliyor; bu da
 * ayni surecteki ikinci SEKMEYI yakaliyor.
 *
 * Onlemek yerine uyariyoruz: kullanicinin iki sekmeyi bilerek acmis olma
 * ihtimali var, sekmeyi zorla kapatmak dogru olmaz.
 */
export function sekmeleriIzle() {
  if (typeof BroadcastChannel === 'undefined') return;

  const kanal = new BroadcastChannel('pm-takip-sekmeler');
  const benimKimligim = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  kanal.onmessage = (olay) => {
    const { tip, kimlik } = olay.data || {};
    if (kimlik === benimKimligim) return;

    if (tip === 'merhaba') {
      // Yeni bir sekme acildi: hem o hem biz bilelim.
      kanal.postMessage({ tip: 'buradayim', kimlik: benimKimligim });
      durum.cokSekme = true;
      bildir();
    } else if (tip === 'buradayim') {
      durum.cokSekme = true;
      bildir();
    }
  };

  kanal.postMessage({ tip: 'merhaba', kimlik: benimKimligim });
  addEventListener('pagehide', () => kanal.close());
}

export function otomatikTazele() {
  let sonGun = new Date().toDateString();

  const kontrol = () => {
    const gun = new Date().toDateString();
    if (gun !== sonGun) {
      sonGun = gun;
      bildir(); // gun degisti: kovalar yeniden hesaplansin
    }
  };

  addEventListener('focus', tumunuYukle);
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tumunuYukle();
  });
  setInterval(kontrol, 60_000);
}

/** Koleksiyona ozel eylem: POST /api/<kol>/<id>/<eylem> */
export async function eylem(kol, id, ad, govde = {}) {
  try {
    const sonuc = await istek(`/api/${kol}/${id}/${ad}`, { method: 'POST', govde });
    if (sonuc && sonuc.id) {
      durum[kol] = durum[kol].map((k) => (k.id === id ? sonuc : k));
      bildir();
    }
    return sonuc;
  } catch (hata) {
    uyar(hata.message);
    return null;
  }
}

// --- Sik kullanilan turetmeler ---------------------------------------------

export function kisiAdi(kisiId) {
  return durum.kisiler.find((k) => k.id === kisiId)?.ad || null;
}

/**
 * Bir gorev gunluk listelerde gorunmeli mi?
 *
 * Arsivleme "listelerden cikarir" diye anlatiliyor ama Bugun ekrani, milestone
 * listesi ve proje sayaclari `arsiv` alanina hic bakmiyordu; arsivlenmis bir
 * PROJENIN gorevleri de her yerde gorunmeye devam ediyordu. Tek yerden
 * karar veriyoruz ki dort ekran ayni seyi anlasin.
 */
export function gorevGorunur(gorev, projeler = durum.projeler) {
  if (gorev.arsiv) return false;
  return !arsivliProjeMi(gorev.projeId, projeler);
}

export function arsivliProjeMi(projeId, projeler = durum.projeler) {
  if (!projeId) return false;
  return !!projeler.find((p) => p.id === projeId)?.arsiv;
}

export function aktifProjeler() {
  return durum.projeler.filter((p) => !p.arsiv).sort((a, b) => a.sira - b.sira || a.ad.localeCompare(b.ad, 'tr'));
}
