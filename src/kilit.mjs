// Tek kopya kilidi.
//
// Neden gerekli: depo tum veriyi bellege alip her yazmada dosyanin tamamini
// basiyor. Ayni veri klasorunu iki surec acarsa, ikincisinde yapilan tek bir
// duzenleme birincinin o oturumda yaptigi HER SEYI siler. Uygulama port
// mesgulse otomatik olarak bir sonraki porta gectigi icin bu, "Baslat'a iki kez
// cift tiklamak" kadar kolay tetikleniyordu.

import fs from 'node:fs';
import path from 'node:path';

export const KILIT_DOSYASI = 'kilit.json';

// Calisan kopya kilidin zaman damgasini bu sikligla tazeler.
const KALP_ATISI_SN = 60;
// Damgasi bu kadar bayatlamis bir kilit, pid canli gorunse bile olu sayilir:
// yeniden baslatmadan sonra ayni pid baska bir surece verilmis olabilir.
const BAYATLIK_DK = 5;

export function kilitYolu(veriKlasoru) {
  return path.join(veriKlasoru, KILIT_DOSYASI);
}

/**
 * Verilen pid'e sahip surec hala yasiyor mu?
 * signal 0 sureci etkilemez, yalnizca varligini sinar.
 */
export function surecYasiyorMu(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (hata) {
    // EPERM: surec var ama baska kullaniciya ait -> yasiyor say.
    // ESRCH: boyle bir surec yok -> olmus.
    return hata.code === 'EPERM';
  }
}

export function kilidiOku(veriKlasoru) {
  try {
    const kayit = JSON.parse(fs.readFileSync(kilitYolu(veriKlasoru), 'utf8'));
    return typeof kayit === 'object' && kayit ? kayit : null;
  } catch {
    return null;
  }
}

function bayatMi(kayit) {
  const ts = Date.parse(kayit?.ts || '');
  // Damgasiz kilit (elle yazilmis, eski surum): bayatlik hakkinda bir sey
  // soyleyemeyiz. "Bayat" demek calisan bir kopyanin kilidini devralmak
  // demek olurdu -- supheliyken yasiyor saymak dogru yon.
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts > BAYATLIK_DK * 60_000;
}

/** Kilit dosyasini atomik degistirir (yarim okunmus JSON kimseyi yaniltmasin). */
function kilidiYaz(veriKlasoru, kayit) {
  const yol = kilitYolu(veriKlasoru);
  const gecici = `${yol}.${process.pid}.tmp`;
  fs.writeFileSync(gecici, JSON.stringify(kayit, null, 2));
  fs.renameSync(gecici, yol);
}

/**
 * Kilidi almaya calisir.
 *
 * @returns {{alindi:true, devralindi:boolean} | {alindi:false, sahip:object}}
 *   alindi=false ise `sahip` calisan kopyanin bilgisi (pid, port).
 */
export function kilitAl(veriKlasoru, port = null) {
  fs.mkdirSync(veriKlasoru, { recursive: true });
  const benim = { pid: process.pid, port, ts: new Date().toISOString() };

  // Once atomik olustur. 'wx' dosya varsa EEXIST atar; oku-sonra-yaz'daki
  // "ikisi de kilit yok gordu" yarisini kapatan sey bu.
  try {
    fs.writeFileSync(kilitYolu(veriKlasoru), JSON.stringify(benim, null, 2), { flag: 'wx' });
    return { alindi: true, devralindi: false };
  } catch (hata) {
    if (hata.code !== 'EEXIST') throw hata;
  }

  const mevcut = kilidiOku(veriKlasoru);
  // Okunabilir + sureci canli + damgasi taze ise gercekten calisan bir kopya var.
  if (mevcut && surecYasiyorMu(mevcut.pid) && !bayatMi(mevcut)) {
    return { alindi: false, sahip: mevcut };
  }

  // Kilit olu (cokmus kopya) ya da bayat (geri donusturulmus pid) -> devral.
  kilidiYaz(veriKlasoru, benim);

  // Devralmayi ayni anda iki kopya deneyebilir; son yazan kazanir. Geri okuyup
  // gercekten biz mi yazdik diye bakiyoruz, yoksa ikisi de "aldim" sanirdi.
  const sonrasi = kilidiOku(veriKlasoru);
  if (sonrasi?.pid !== process.pid) {
    return { alindi: false, sahip: sonrasi || mevcut || {} };
  }
  return { alindi: true, devralindi: !!mevcut };
}

/** Port ancak dinlemeye baslayinca belli oluyor; kilidi o zaman tamamliyoruz. */
export function kilidePortYaz(veriKlasoru, port) {
  const mevcut = kilidiOku(veriKlasoru);
  if (!mevcut || mevcut.pid !== process.pid) return;
  kilidiYaz(veriKlasoru, { ...mevcut, port, ts: new Date().toISOString() });
}

/**
 * Kilidin zaman damgasini duzenli tazeler.
 *
 * Bayatlik kontrolunun ise yaramasi buna bagli: damga hic guncellenmezse
 * gunlerdir acik duran mesru bir kopya da "bayat" gorunurdu.
 */
export function kalpAtisiBaslat(veriKlasoru) {
  const zamanlayici = setInterval(() => {
    try {
      const mevcut = kilidiOku(veriKlasoru);
      if (mevcut?.pid === process.pid) {
        kilidiYaz(veriKlasoru, { ...mevcut, ts: new Date().toISOString() });
      }
    } catch {
      // Kalp atisi kacsa da uygulama calismaya devam etmeli.
    }
  }, KALP_ATISI_SN * 1000);
  // Surecin kapanmasini engellemesin.
  zamanlayici.unref?.();
  return zamanlayici;
}

/**
 * Kilidi kosulsuz bizim adimiza yazar.
 *
 * Veri tasimasi hedef klasoru komple degistiriyor (rmSync + rename), yani
 * tasimadan once alinmis kilit dosyasi bu sirada yok oluyor. Tasima bitince
 * kilidi geri koymak icin.
 */
export function kilidiTazele(veriKlasoru, port = null) {
  fs.mkdirSync(veriKlasoru, { recursive: true });
  kilidiYaz(veriKlasoru, { pid: process.pid, port, ts: new Date().toISOString() });
}

/** Yalnizca kilit bize aitse siler -- baskasinin kilidini kaldirmayalim. */
export function kilidiBirak(veriKlasoru) {
  try {
    const mevcut = kilidiOku(veriKlasoru);
    if (mevcut && mevcut.pid === process.pid) fs.unlinkSync(kilitYolu(veriKlasoru));
  } catch {
    /* silinemezse sorun degil: bir sonraki acilista olu kilit olarak devralinir */
  }
}
