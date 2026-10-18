// Ekranlar arasi paylasilan kucuk Preact kancalari.

import { useState, useRef, useEffect } from 'preact/hooks';

/**
 * Degeri N ms sessizlikten sonra yayinlar.
 *
 * Arama kutusuna her tus vurusunda 500 satir suzulup yeniden siraniyordu --
 * olculen 40 ms, yani hizli yazarken saniyenin bestebiri bosa gidiyor. Girdi
 * anlik kalsin, suzme beklesin.
 */
export function useGecikmeli(deger, ms = 200) {
  const [gecikmeli, ayarla] = useState(deger);
  useEffect(() => {
    const zaman = setTimeout(() => ayarla(deger), ms);
    return () => clearTimeout(zaman);
  }, [deger, ms]);
  return gecikmeli;
}

/**
 * Sunucudan gelen bir degeri, uzerinde yazi yazilabilen yerel bir girdiyle
 * eslestirir.
 *
 * Neden gerekli: `useState(prop)` prop'u YALNIZCA ilk cizimde okur. Uygulama
 * her pencere odaginda veriyi tazeliyor (durum.js:otomatikTazele). Alani
 * duzenle -> baska pencereye gec -> geri don -> odagi kaydir dizisinde yerel
 * state hala eski degeri tutuyor ve onBlur onu YENI degerin ustune yaziyordu.
 *
 * Iki katmanli koruma:
 *  1) Prop degisince yereli tazele -- ama kullanici o anda alanda yaziyorsa
 *     (odak icerideyse) dokunma, yoksa yazdigi metin altindan kayar.
 *  2) `degisti()` ile cagirana "gercekten degisti mi" sorusunu ucuza cevapla;
 *     boylece dokunulmamis bir alan hicbir zaman yazma tetiklemez.
 */
export function useEslesenGirdi(prop) {
  const baslangic = prop ?? '';
  const [deger, ayarla] = useState(baslangic);
  const odakli = useRef(false);

  useEffect(() => {
    if (!odakli.current) ayarla(prop ?? '');
  }, [prop]);

  return {
    deger,
    ayarla,
    degisti: () => deger !== (prop ?? ''),
    odakOlaylari: {
      onFocus: () => {
        odakli.current = true;
      },
      onBlur: () => {
        odakli.current = false;
      },
    },
  };
}
