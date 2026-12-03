// Scan de codes-barres avec la caméra.
//  - Android / Chrome / Edge : détecteur natif du navigateur (BarcodeDetector), rapide et sans dépendance.
//  - iPhone / Safari / Firefox : bibliothèque libre html5-qrcode, chargée à la demande
//    (copie locale dans /vendor si présente, sinon depuis le CDN gratuit unpkg).
//  - Toujours possible : saisie manuelle du code.

import { openSheet, vibrate } from './utils.js';

const EAN_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
let libPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('chargement impossible')); };
    document.head.appendChild(s);
  });
}

function loadLib() {
  if (window.Html5Qrcode) return Promise.resolve();
  if (!libPromise) {
    libPromise = loadScript('./vendor/html5-qrcode.min.js')
      .catch(() => loadScript('https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'))
      .catch(e => { libPromise = null; throw e; });
  }
  return libPromise;
}

/** Ouvre le scanner ; renvoie le code lu (texte) ou null si annulé */
export function scanBarcode() {
  return new Promise(resolve => {
    let done = false, stream = null, timer = null, h5 = null;

    const cleanup = () => {
      clearTimeout(timer);
      if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
      if (h5) { const x = h5; h5 = null; x.stop().then(() => x.clear()).catch(() => { }); }
    };
    const finish = code => {
      if (done) return;
      done = true;
      cleanup();
      sheet.close();
      resolve(String(code).trim());
    };

    const sheet = openSheet({
      title: 'Scanner un produit',
      body: `
        <div class="scan-box">
          <video playsinline muted></video>
          <div id="scan-h5"></div>
          <div class="scan-frame"><span></span></div>
        </div>
        <p class="scan-msg muted center">Visez le code-barres du produit</p>
        <form class="inline-form scan-manual">
          <input name="code" inputmode="numeric" autocomplete="off" placeholder="…ou saisissez le code (ex. 3017620422003)">
          <button class="btn primary" type="submit">OK</button>
        </form>`,
      onMount: ({ el }) => {
        el.querySelector('form').onsubmit = e => {
          e.preventDefault();
          const v = e.target.code.value.replace(/\D/g, '');
          if (v.length >= 6) finish(v);
        };
        start(el);
      },
      onClose: () => { if (!done) { done = true; cleanup(); resolve(null); } }
    });

    async function start(el) {
      const msg = el.querySelector('.scan-msg');
      const video = el.querySelector('video');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        msg.textContent = 'Caméra non disponible ici (l\'appli doit être ouverte en https). Saisissez le code.';
        return;
      }
      // 1) Détecteur natif
      if ('BarcodeDetector' in window) {
        try {
          const supported = await window.BarcodeDetector.getSupportedFormats();
          const formats = supported.filter(f => EAN_FORMATS.includes(f));
          if (formats.length) {
            const detector = new window.BarcodeDetector({ formats });
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
            if (done) { cleanup(); return; }
            video.srcObject = stream;
            await video.play();
            const loop = async () => {
              if (done) return;
              try {
                const codes = await detector.detect(video);
                if (codes.length) { vibrate(60); finish(codes[0].rawValue); return; }
              } catch { /* image pas prête */ }
              timer = setTimeout(loop, 150);
            };
            loop();
            return;
          }
        } catch (e) {
          if (e && e.name === 'NotAllowedError') {
            msg.textContent = 'Accès à la caméra refusé. Autorisez-le dans les réglages du navigateur, ou saisissez le code.';
            return;
          }
          cleanup();
        }
      }
      // 2) Bibliothèque html5-qrcode
      try {
        msg.textContent = 'Démarrage de la caméra…';
        await loadLib();
        if (done) return;
        video.hidden = true;
        const F = window.Html5QrcodeSupportedFormats;
        h5 = new window.Html5Qrcode('scan-h5', { formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E], verbose: false });
        await h5.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 260, height: 140 } },
          text => { vibrate(60); finish(text); }, () => { });
        if (done) cleanup();
        else msg.textContent = 'Visez le code-barres du produit';
      } catch (e) {
        msg.textContent = 'Le scanner n\'a pas pu démarrer. Saisissez le code à la main.';
        console.warn('Scanner', e);
      }
    }
  });
}
