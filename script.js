/* Movimiento de la propuesta. Si GSAP no carga o la persona pide menos movimiento,
   la página conserva su estado final (definido en styles.css). */
(function () {
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  /* Secuencias de cuadros (assets/seq-*): el scroll elige el cuadro.
     Mientras no terminan de cargar (o si fallan) se ve la foto fija. */
  function secuencia(canvas, movil) {
    var d = canvas.dataset, n = +(movil ? d.nm : d.n), k = +(movil ? d.sm : d.sd);
    var dir = (document.documentElement.dataset.raiz || '') + 'assets/seq-' + d.seq + '/' + (movil ? 'm/' : ''), conBase = 'base' in d, recorte = d.seq === '450';
    var rec = d.rect.split(',').map(function (v) { return v * k; });
    if (!d.w) { d.w = canvas.width; d.h = canvas.height; }
    var cuadros = [], base, listo = false, actual = -1, cx = canvas.getContext('2d');
    canvas.width = Math.round(d.w * k); canvas.height = Math.round(d.h * k);
    var api = { p: 0 };
    api.pintar = function () {
      if (!listo) return;
      var i = Math.round(api.p * (n - 1)), m = -1;
      // Si ese cuadro aún no carga (o falló), usa el más cercano que sí esté.
      for (var q = 0; q < n && m < 0; q++) m = cuadros[i - q] ? i - q : cuadros[i + q] ? i + q : -1;
      if (m < 0 || m === actual) return;
      i = actual = m;
      cx.clearRect(0, 0, canvas.width, canvas.height);
      if (base) {
        cx.drawImage(base, 0, 0, canvas.width, canvas.height);
        if (recorte) cx.clearRect(rec[0], rec[1], rec[2], rec[3]);
      }
      cx.drawImage(cuadros[i], rec[0], rec[1], rec[2], rec[3]);
    };
    function cargar(src) {
      return new Promise(function (ok, mal) {
        var im = new Image(), otra = true;
        im.onload = function () { ok(im); };
        im.onerror = function (e) { // un segundo intento
          if (!otra) return mal(e);
          otra = false; setTimeout(function () { im.src = dir + src + '?v=9b'; }, 1500);
        };
        im.src = dir + src + '?v=9';
      });
    }
    var vivo = true;
    var io = new IntersectionObserver(function (e) {
      if (!e.some(function (x) { return x.isIntersecting; })) return;
      io.disconnect();
      var mostrar = function () {
        if (!vivo || (conBase && !base)) return;
        if (!listo) { if (!cuadros.some(Boolean)) return; listo = true; }
        api.pintar();
        canvas.parentNode.classList.add('con-seq');
      };
      if (conBase) cargar('base.webp').then(function (im) { base = im; mostrar(); }).catch(function () {});
      for (var i = 0; i < n; i++) (function (j) {
        cargar((j < 10 ? '0' : '') + j + '.webp').then(function (im) { cuadros[j] = im; mostrar(); }).catch(function () {});
      })(i);
    }, { rootMargin: '200% 0px' });
    io.observe(canvas);
    api.fin = function () { vivo = false; io.disconnect(); canvas.parentNode.classList.remove('con-seq'); };
    return api;
  }

  var mm = gsap.matchMedia();

  mm.add({
    escritorio: '(min-width: 1025px) and (prefers-reduced-motion: no-preference)',
    movil: '(max-width: 1024px) and (prefers-reduced-motion: no-preference)',
    quieto: '(prefers-reduced-motion: reduce)'
  }, function (ctx) {
    var movil = ctx.conditions.movil;
    var DESDE = movil ? 0.85 : 0.7;   // escala inicial
    var HASTA = movil ? 1.05 : 1.2;   // escala final (igual que --max en el CSS)
    var limpiar = [];
    var PASO = { start: 'center 92%', end: 'center 28%' }; // tramo de scroll de cada secuencia en móvil
    var RETRASO = movil ? 0.05 : 0.2; // 0.2 = la imagen avanza al 80% del scroll

    /* Con "reducir movimiento": sin zoom, parallax ni sección fija. Solo avanzan los cuadros
       con el propio scroll de la persona. */
    if (ctx.conditions.quieto) {
      gsap.utils.toArray('.plx .seq').forEach(function (canvas) {
        var plx = canvas.closest('.plx'), seq = secuencia(canvas, window.innerWidth <= 1024);
        limpiar.push(seq.fin);
        gsap.to(seq, { p: 1, ease: 'none', onUpdate: seq.pintar,
          scrollTrigger: { trigger: plx, start: PASO.start, end: PASO.end, scrub: true } });
      });
      return function () { limpiar.forEach(function (f) { f(); }); };
    }

    gsap.utils.toArray('.plx').forEach(function (plx) {
      var zoom = plx.querySelector('.zoom');
      var lam = plx.closest('.lam');
      var portada = lam.classList.contains('s1');
      var canvas = plx.querySelector('.seq');
      var PIN = canvas && !movil ? +(canvas.dataset.pin || 0) : 0; // px de scroll con la sección fija
      var fija = PIN > 0;

      /* Parallax. Vale 0 con la sección centrada: en ese punto coincide con la lámina. */
      // En móvil se mide sobre la propia imagen, para que no alcance los textos vecinos.
      var eje = movil ? plx : lam;
      var rango = function () { return (window.innerHeight + eje.offsetHeight) * RETRASO / 2; };
      /* Espacio libre arriba y abajo de la imagen dentro de su lámina: el parallax nunca la
         saca de la sección (así no la corta el borde de la lámina siguiente). */
      var hueco = function () {
        var el = plx.querySelector('.fit>img:not(.fija),.fit>.seq') || plx, top = 0, n = el;
        while (n && n !== lam) { top += n.offsetTop; n = n.offsetParent; }
        return { arriba: Math.max(0, top), abajo: Math.max(0, lam.offsetHeight - top - el.offsetHeight) };
      };
      // v de -1 a 1 → desplazamiento limitado por el hueco de cada lado.
      var desplazar = function (v) {
        var r = rango(), h = hueco();
        gsap.set(plx, { y: v < 0 ? v * Math.min(r, h.arriba) : v * Math.min(r, h.abajo) });
      };
      if (portada) {
        ScrollTrigger.create({
          trigger: lam, start: 'top top', end: 'bottom top', invalidateOnRefresh: true,
          onUpdate: function (st) {
            gsap.set(plx, { y: Math.min(lam.offsetHeight * RETRASO * st.progress, movil ? 1e9 : hueco().abajo) });
          }
        });
      } else if (fija) {
        // Se arma más abajo, junto con la sección fija.
      } else {
        if (movil) {
          gsap.fromTo(plx, { y: function () { return -rango(); } }, {
            y: function () { return rango(); }, ease: 'none',
            scrollTrigger: {
              trigger: lam, scrub: true, invalidateOnRefresh: true,
              start: function () { return 'top+=' + plx.offsetTop + ' bottom'; },
              end: function () { return '+=' + (window.innerHeight + eje.offsetHeight); }
            }
          });
        } else {
          var paso = function (st) { desplazar(st.progress * 2 - 1); };
          ScrollTrigger.create({
            trigger: lam, start: 'top bottom', invalidateOnRefresh: true,
            end: function () { return '+=' + (window.innerHeight + lam.offsetHeight); },
            onUpdate: paso, onRefresh: paso
          });
        }
      }

      /* Escala y opacidad a lo largo de 600 px, reversible. */
      if (portada) {
        // Ya está a la vista al cargar: entra sola y el scroll continúa de 1 a la escala final.
        gsap.from(plx.querySelector('.fit'), {
          scale: movil ? DESDE / HASTA : DESDE, opacity: 0, duration: 1.4, ease: 'power2.out',
          transformOrigin: movil ? '50% 50%' : '21.2% 50%'
        });
        gsap.fromTo(zoom, { scale: 1 }, {
          scale: HASTA, ease: 'power2.out',
          scrollTrigger: { trigger: lam, start: 'top top', end: '+=600', scrub: true }
        });
      } else {
        gsap.fromTo(zoom, { scale: DESDE, opacity: 0 }, {
          scale: HASTA, opacity: 1, ease: 'power2.out',
          scrollTrigger: {
            // En móvil la imagen puede ir a media sección: cuenta desde su propio renglón.
            trigger: lam, scrub: true, invalidateOnRefresh: true,
            start: function () { return 'top+=' + (movil ? Math.max(0, plx.offsetTop) : 0) + ' bottom'; },
            end: '+=600'
          }
        });
      }

      /* El scroll mueve la secuencia; las cotas, si hay, aparecen al final. */
      if (canvas) {
        var seq = secuencia(canvas, movil);
        limpiar.push(seq.fin);
        var tl = gsap.timeline({
          scrollTrigger: movil
            ? { trigger: plx, start: PASO.start, end: PASO.end, scrub: 0.4 }
            : !fija ? { trigger: lam, start: 'top 80%', end: 'bottom 10%', scrub: 0.4 }
            : { trigger: lam, start: 'center center', end: '+=' + PIN, pin: true, anticipatePin: 1, scrub: 0.4 }
        });
        tl.to(seq, { p: 1, duration: 0.74, ease: 'none', onUpdate: seq.pintar }, 0.04)
          .to({}, { duration: 0.1 }, 0.9);
        var cot = plx.querySelector('.cotas');
        if (cot) tl.fromTo(cot, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: 'none' }, 0.78);
        if (fija) {
          // Parallax que se detiene centrado mientras la sección está fija y sigue al soltarla.
          var mitad = function () { return (window.innerHeight + lam.offsetHeight) / 2; };
          var mover = function (st) {
            var d = st.scroll() - st.start, m = mitad();
            if (d > m) d = Math.max(m, d - PIN);
            desplazar(gsap.utils.clamp(-1, 1, (d - m) / m));
          };
          ScrollTrigger.create({
            trigger: lam, start: 'top bottom', end: function () { return '+=' + (2 * mitad() + PIN); },
            invalidateOnRefresh: true, onUpdate: mover, onRefresh: mover
          });
        }
      }
    });

    /* Textos y tablas: aparición discreta. Los logotipos no se animan. */
    gsap.utils.toArray('.rv').forEach(function (el) {
      gsap.from(el, {
        opacity: 0, y: 16, duration: 0.8, ease: 'power1.out',
        scrollTrigger: { trigger: el, start: 'top 92%', toggleActions: 'play none none none', pinnedContainer: movil ? null : (el.closest('.lam').querySelector('[data-pin]') ? el.closest('.lam') : null) }
      });
    });
    return function () { limpiar.forEach(function (f) { f(); }); };
  });

  /* Recalcular posiciones cuando terminan de cargar imágenes y fuentes. */
  var t;
  function refrescar() { clearTimeout(t); t = setTimeout(function () { ScrollTrigger.refresh(); }, 150); }
  document.querySelectorAll('img').forEach(function (img) {
    if (!img.complete) img.addEventListener('load', refrescar, { once: true });
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refrescar);
  window.addEventListener('load', refrescar);
})();
