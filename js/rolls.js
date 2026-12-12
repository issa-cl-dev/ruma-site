/* Фотографии меню: карточки роллов и общее окно блюда с одним или двумя кадрами.
   Подключается после cart.js. Любой элемент с data-rolls="featured" (подборка на главной)
   или data-rolls="all" (вкладка общего меню) заполняется карточками из MENU.rolls. */
window.RumaRolls = (function () {
  "use strict";

  var GROUP = "rolls";
  var esc = RumaUI.esc;

  function money(price) {
    return String(price).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " ₽";
  }

  function photo(group, item, detail) {
    return "img/" + group + "/" + item.photo + (detail ? "-detail" : "") + ".webp";
  }

  function photoCount(item) {
    return item.photoCount === 1 ? 1 : 2;
  }

  /* ---------- карточка ---------- */
  function card(ci, ii, item) {
    var attrs = 'data-group="' + GROUP + '" data-ci="' + ci + '" data-ii="' + ii + '"';
    var src = photo(GROUP, item);
    return '<article class="roll-card">' +
      '<button class="roll-card__open" type="button" ' + attrs + ' aria-haspopup="dialog" ' +
        'aria-label="' + esc(item.name) + ' — фото и состав">' +
        '<span class="roll-card__media">' +
          '<img class="roll-card__img" src="' + src.replace(".webp", "-640.webp") + '" srcset="' + src.replace(".webp", "-320.webp") + ' 320w, ' + src.replace(".webp", "-640.webp") + ' 640w" sizes="(max-width: 760px) 50vw, 320px" alt="' + esc(item.name) + '" width="1200" height="1200" loading="lazy" decoding="async">' +
          (photoCount(item) > 1 ? '<img class="roll-card__img roll-card__img--alt" data-src="' + photo(GROUP, item, true) + '" alt="" aria-hidden="true" width="1200" height="1200" loading="lazy" decoding="async">' : "") +
        "</span>" +
        '<span class="roll-card__body">' +
          '<span class="roll-card__name">' + esc(item.name) + "</span>" +
          '<span class="roll-card__desc">' + esc(item.desc) + "</span>" +
        "</span>" +
      "</button>" +
      '<div class="roll-card__foot card-actions">' +
        '<span class="roll-card__price">' + esc(RumaUI.priceLabel(item)) + "</span>" +
        '<button class="item__add roll-card__add" type="button" ' + attrs +
          ' aria-label="Добавить в заказ: ' + esc(item.name) + '"></button>' +
      "</div>" +
    "</article>";
  }

  function mount(el) {
    var featuredOnly = el.dataset.rolls === "featured";
    var rows = [];
    MENU[GROUP].forEach(function (cat, ci) {
      cat.items.forEach(function (item, ii) {
        if (!featuredOnly || item.featured) rows.push({ ci: ci, ii: ii, item: item });
      });
    });
    if (featuredOnly) {
      rows.sort(function (a, b) { return (a.item.featured || 999) - (b.item.featured || 999); });
    }
    el.innerHTML = rows.map(function (r) { return card(r.ci, r.ii, r.item); }).join("");
  }

  /* ---------- общее окно фотографий ---------- */
  var dlg = document.createElement("div");
  dlg.className = "overlay";
  dlg.id = "roll-dialog";
  dlg.hidden = true;
  dlg.innerHTML =
    '<div class="overlay__backdrop" data-close></div>' +
    '<div class="dialog dialog--cart dialog--roll" role="dialog" aria-modal="true" aria-labelledby="roll-title" tabindex="-1">' +
      '<span class="dialog__handle" aria-hidden="true"></span>' +
      '<header class="sheet__head">' +
        '<h3 class="dialog__title" id="roll-title"></h3>' +
        '<p class="sheet__meta" id="roll-price"></p>' +
        '<button class="dialog__close" type="button" data-close aria-label="Закрыть">✕</button>' +
      "</header>" +
      '<div class="sheet__body">' +
        '<div class="gallery" id="roll-gallery" role="region" aria-roledescription="карусель" aria-label="Фотографии блюда" tabindex="0"></div>' +
        '<div class="gallery__dots" id="roll-dots" aria-label="Выбор фотографии"></div>' +
        '<h4 class="roll-comp__label">Состав</h4>' +
        '<p class="roll-comp" id="roll-comp"></p>' +
      "</div>" +
      '<footer class="sheet__foot">' +
        '<button class="order-submit" id="roll-add" type="button"></button>' +
      "</footer>" +
    "</div>";
  document.body.appendChild(dlg);
  RumaCart.registerOverlay(dlg);

  var gallery = document.getElementById("roll-gallery");
  var dots = document.getElementById("roll-dots");
  var current = null;

  function galleryIndex() {
    if (!current || !gallery.clientWidth) return 0;
    return Math.max(0, Math.min(current.count - 1, Math.round(gallery.scrollLeft / gallery.clientWidth)));
  }

  function syncDots() {
    var active = galleryIndex();
    dots.querySelectorAll("button").forEach(function (button, i) {
      button.classList.toggle("is-on", i === active);
      if (i === active) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
  }

  function show(i) {
    if (!current || current.count < 2) return;
    var next = Math.max(0, Math.min(current.count - 1, i));
    gallery.scrollTo({
      left: gallery.clientWidth * next,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  gallery.addEventListener("scroll", syncDots, { passive: true });
  gallery.addEventListener("keydown", function (e) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    show(galleryIndex() + (e.key === "ArrowRight" ? 1 : -1));
  });
  dots.addEventListener("click", function (e) {
    var button = e.target.closest("button[data-index]");
    if (button) show(parseInt(button.dataset.index, 10));
  });

  function open(group, ci, ii) {
    var cat = MENU[group] && MENU[group][ci];
    var item = cat && cat.items[ii];
    if (!item || !item.photo) return;
    var variants = RumaUI.getVariants(item) || [];
    var variant = variants[0];
    current = { group: group, ci: ci, ii: ii, item: item, variants: variants, variant: variant, count: photoCount(item) };

    document.getElementById("roll-title").textContent = item.name;
    document.getElementById("roll-price").textContent = (item.note ? item.note + " · " : "") +
      (variants.length > 1 ? RumaUI.priceLabel(item) : variant ? money(variant.price) : item.price + " ₽");
    var comp = document.getElementById("roll-comp");
    var compLabel = dlg.querySelector(".roll-comp__label");
    comp.hidden = !item.desc;
    compLabel.hidden = !item.desc;
    comp.textContent = item.desc || "";

    var images = [];
    for (var i = 0; i < current.count; i++) {
      images.push('<img src="' + photo(group, item, i === 1) + '" alt="' + esc(item.name) +
        (i === 1 ? " — второй ракурс" : "") + '" width="1200" height="1200" decoding="async" draggable="false">');
    }
    gallery.innerHTML = images.join("");
    gallery.setAttribute("aria-label", "Фотографии: " + item.name);
    gallery.scrollLeft = 0;
    dots.innerHTML = current.count > 1 ? images.map(function (_, i) {
      return '<button type="button" data-index="' + i + '" aria-label="Фотография ' + (i + 1) + " из " + current.count + '"></button>';
    }).join("") : "";
    dots.hidden = current.count < 2;
    syncDots();

    document.getElementById("roll-add").textContent = variants.length > 1
      ? "Выбрать объём"
      : variant ? "Добавить в заказ · " + money(variant.price) : "Добавить в заказ";
    document.getElementById("roll-add").disabled = !variant;
    RumaCart.openOverlay(dlg);
  }

  document.getElementById("roll-add").addEventListener("click", function () {
    if (!current || !current.variant) return;
    if (current.variants.length > 1) {
      var selected = current;
      RumaCart.closeAll();
      var add = document.querySelector('.item__add[data-group="' + selected.group + '"][data-ci="' + selected.ci + '"][data-ii="' + selected.ii + '"]');
      if (add) add.click();
      return;
    }
    RumaCart.add(current.item, current.variant.label, current.variant.price).then(RumaCart.closeAll);
  });

  document.addEventListener("pointerover", function (e) {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    var card = e.target.closest(".roll-card");
    var image = card && card.querySelector("img[data-src]");
    if (image) { image.src = image.dataset.src; image.removeAttribute("data-src"); }
  });

  document.addEventListener("click", function (e) {
    var btn = e.target.closest(".roll-card__open, .item__open");
    if (btn) open(btn.dataset.group, parseInt(btn.dataset.ci, 10), parseInt(btn.dataset.ii, 10));
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var btn = e.target.closest(".item__open");
    if (!btn) return;
    e.preventDefault();
    open(btn.dataset.group, parseInt(btn.dataset.ci, 10), parseInt(btn.dataset.ii, 10));
  });

  document.querySelectorAll("[data-rolls]").forEach(mount);
  RumaCart.refresh();

  return { mount: mount };
})();
