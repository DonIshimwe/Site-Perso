"use strict";
/* ===== Animation d'apparition au scroll ===== */
const obs = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add("visible"); obs.unobserve(e.target); }
}), { threshold: .1 });
document.querySelectorAll(".reveal").forEach(el => obs.observe(el));

/* ===== VélôToulouse – Data Toulouse (Opendatasoft v2.1) ===== */
const BASE = "https://data.toulouse-metropole.fr/api/explore/v2.1/catalog/datasets/";
const DS_STATIONS = "velotoulouse-localisation-et-caracteristique-des-stations";
const DS_DISPO = "velotoulouse-disponibilite-temps-reel";
const MOT_CLE = "mirail";           // stations proches de l'université (MI)
const REFRESH_S = 60;

const zone = document.getElementById("velo-zone");
const etat = document.getElementById("velo-etat");
const btn = document.getElementById("btn-refresh");
let stationsMI = null, compte = REFRESH_S, minuteur = null;

// Les noms de champs sont regroupés ici : à ajuster après lecture de la réponse dans DevTools > Réseau.
const idDe = r => String(r.station_id ?? r.stationcode ?? r.number ?? r.id ?? "");
const nomDe = r => r.name ?? r.nom ?? r.station_name ?? r.address ?? "Station " + idDe(r);
const contient = r => JSON.stringify(r).toLowerCase().includes(MOT_CLE);

async function toutRecuperer(ds, maxPages = 10) {
  let res = [];
  for (let p = 0; p < maxPages; p++) {
    const r = await fetch(`${BASE}${ds}/records?limit=100&offset=${p * 100}`);
    if (!r.ok) throw new Error(`HTTP ${r.status} sur ${ds}`);
    const j = await r.json();
    res = res.concat(j.results);
    if (res.length >= j.total_count || j.results.length < 100) break;
  }
  return res;
}

function carte(nom, d) {
  const col = document.createElement("div"); col.className = "col-12 col-md-6 col-lg-4";
  const c = document.createElement("div"); c.className = "bloc h-100 reveal visible";
  const h = document.createElement("h3"); h.className = "h5"; h.textContent = nom;
  const v = +d.num_bikes_available || 0, p = +d.num_docks_available || 0;
  const g = document.createElement("div"); g.className = "row text-center my-3";
  [["Vélos", v], ["Places libres", p], ["Électriques", d.electrical_bikes ?? "–"], ["Mécaniques", d.mechanical_bikes ?? "–"]]
    .forEach(([lib, val]) => {
      const k = document.createElement("div"); k.className = "col-6 mb-2";
      const n = document.createElement("div"); n.className = "chiffre"; n.dataset.cible = val; n.textContent = "0";
      const l = document.createElement("small"); l.textContent = lib;
      k.append(n, l); g.append(k);
    });
  const j = document.createElement("div"); j.className = "jauge";
  const i = document.createElement("div"); j.append(i);
  const taux = v + p ? Math.round(100 * v / (v + p)) : 0;
  requestAnimationFrame(() => i.style.width = taux + "%");
  const m = document.createElement("small");
  const t = d.last_reported ? new Date(d.last_reported * 1000) : null;
  m.textContent = `Remplissage ${taux} %` + (t && !isNaN(t) ? ` · relevé à ${t.toLocaleTimeString("fr-FR")}` : "");
  c.append(h, g, j, m); col.append(c); return col;
}

function compteur(el) {                      // animation de comptage 0 → valeur
  const cible = Number(el.dataset.cible);
  if (isNaN(cible)) { el.textContent = el.dataset.cible; return; }
  const t0 = performance.now();
  (function pas(t) {
    const k = Math.min((t - t0) / 800, 1);
    el.textContent = Math.round(cible * k);
    if (k < 1) requestAnimationFrame(pas);
  })(t0);
}

async function chargerVelo() {
  btn.classList.add("charge"); btn.disabled = true;
  etat.className = "text-muted"; etat.textContent = "Chargement des données…";
  try {
    if (!stationsMI) {                       // 1) stations dont le nom contient « mirail »
      stationsMI = (await toutRecuperer(DS_STATIONS)).filter(contient);
    }
    const ids = new Set(stationsMI.map(idDe));
    const noms = new Map(stationsMI.map(s => [idDe(s), nomDe(s)]));
    const dispo = (await toutRecuperer(DS_DISPO)).filter(d => ids.has(idDe(d)) || contient(d));
    zone.replaceChildren();                  // 2) mise à jour du DOM
    if (!dispo.length) throw new Error("Aucune station « " + MOT_CLE + " » trouvée dans la réponse.");
    dispo.forEach(d => zone.append(carte(noms.get(idDe(d)) ?? nomDe(d), d)));
    zone.querySelectorAll(".chiffre").forEach(compteur);
    etat.textContent = "Mis à jour à " + new Date().toLocaleTimeString("fr-FR");
  } catch (e) {
    console.error(e);
    etat.className = "alert alert-danger";
    etat.textContent = "Impossible de charger les données : " + e.message;
  } finally {
    btn.classList.remove("charge"); btn.disabled = false; compte = REFRESH_S;
  }
}

if (zone) {
  btn.addEventListener("click", chargerVelo);
  chargerVelo();
  minuteur = setInterval(() => {             // rafraîchissement automatique
    document.getElementById("compte").textContent = --compte;
    if (compte <= 0) chargerVelo();
  }, 1000);
}

/* ===== Météo Toulouse – Open-Meteo (2e API, sans clé) ===== */
const meteo = document.getElementById("meteo");
if (meteo) {
  fetch("https://api.open-meteo.com/v1/forecast?latitude=43.6&longitude=1.44&current=temperature_2m,wind_speed_10m,precipitation")
    .then(r => r.json())
    .then(j => {
      const c = j.current;
      meteo.textContent = `Toulouse maintenant : ${c.temperature_2m} °C, vent ${c.wind_speed_10m} km/h, pluie ${c.precipitation} mm`;
    })
    .catch(() => meteo.textContent = "Météo indisponible.");
}
