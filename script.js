// Exemplos fixos para a demonstração. Nenhum dado vem da foto ou de um serviço externo.
const demoResults = {
  disease: {
    title: "Tomateiro",
    species: "Solanum lycopersicum",
    sections: [
      ["Pinta-preta", "Doença mais provável no cenário simulado.", "diagnosis"],
      ["Primeiros cuidados", [
        "Retire folhas muito afetadas com uma ferramenta limpa e limpe a ferramenta após o uso.",
        "Regue junto ao solo, evite molhar as folhas e melhore a circulação de ar entre as plantas."
      ], "action"],
      ["Sinais observados", "Manchas marrons com anéis concêntricos e amarelecimento, principalmente nas folhas mais velhas."],
      ["Controle biológico", "Considere, com orientação técnica, um produto biológico registrado para a cultura e a doença, seguindo o rótulo."],
      ["Apoio à nutrição", "Se houver necessidade nutricional, um biofertilizante adequado pode complementar a adubação. Ele não trata a doença."]
    ]
  },
  healthy: {
    title: "Tomateiro",
    species: "Solanum lycopersicum",
    sections: [
      ["Condições favoráveis à requeima", "Na simulação, chuva, umidade e temperaturas amenas favorecem a requeima.", "alert"],
      ["Como se prevenir", [
        "Regue junto ao solo.",
        "Mantenha espaço entre as plantas.",
        "Examine as folhas após períodos de chuva."
      ], "action"],
      ["O que observar", [
        { disease: "Requeima", sign: "Manchas escuras com aspecto encharcado." },
        { disease: "Pinta-preta", sign: "Manchas secas em anéis nas folhas mais velhas, sobretudo após calor e folhas molhadas." }
      ]]
    ]
  },
  unclear: {
    title: "Foto inconclusiva",
    sections: [
      ["Dica para a próxima foto", "Use boa luz, aproxime a câmera da parte afetada e toque na tela para focar.", "action"]
    ],
    retry: true
  }
};

const demoLocations = new Map([
  ["campo largo", "Campo Largo, Paraná, Brasil"],
  ["campinas", "Campinas, São Paulo, Brasil"]
]);

const byId = id => document.getElementById(id);
const form = byId("plant-form");
const city = byId("city");
const gallery = byId("gallery");
const camera = byId("camera");
const choosePhoto = byId("choose-photo");
const removePhoto = byId("remove-photo");
const preview = byId("preview");
const analysisKey = "save-plants.analysis";

function readAnalysis() {
  try {
    const analysis = JSON.parse(sessionStorage.getItem(analysisKey));
    if (typeof analysis?.photoId === "string" && typeof analysis.city === "string" && analysis.city.trim() && Object.hasOwn(demoResults, analysis.scenario)) return analysis;
  } catch {
    // An expired or unavailable session is equivalent to an empty analysis.
  }
  return null;
}

async function usePhotoStore(mode, operation) {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open("save-plants", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("photos");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Banco de fotos ocupado."));
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction("photos", mode);
      const request = operation(transaction.objectStore("photos"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

function discardPhoto(photoId) {
  if (photoId) return usePhotoStore("readwrite", store => store.delete(photoId)).catch(() => {});
}
let photoFile;
let photoUrl = "";
let photoSelection = 0;
let pendingPhoto = false;

function showError(id, message, field) {
  const error = byId(id);
  error.textContent = message;
  error.hidden = !message;
  if (field) {
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }
}

function photoError(message) {
  showError("photo-error", message);
  byId("upload").classList.toggle("invalid", Boolean(message));
}

function updatePhoto(url, file) {
  photoFile = file;
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = url;
  if (url) preview.src = url;
  else preview.removeAttribute("src");
  preview.hidden = !url;
  byId("empty-photo").hidden = Boolean(url);
  removePhoto.hidden = !url;
  byId("choose-photo-label").textContent = url ? "Trocar foto" : "Enviar foto";
  byId("photo-status").textContent = url ? "Prévia da foto disponível." : "Foto removida.";
  photoError("");
}

async function selectPhoto(event) {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;

  const selection = ++photoSelection;
  pendingPhoto = true;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    if (selection === photoSelection) updatePhoto(url, file);
    else URL.revokeObjectURL(url);
  } catch {
    URL.revokeObjectURL(url);
    if (selection === photoSelection) {
      photoError("Não foi possível abrir a imagem. Tente usar uma foto JPG, PNG ou WebP.");
    }
  } finally {
    if (selection === photoSelection) pendingPhoto = false;
  }
}

function validate() {
  const photoMessage = pendingPhoto ? "Aguarde a prévia da foto." : photoFile ? "" : "Adicione uma foto da planta.";
  const cityMessage = city.value.trim() ? "" : "Informe a cidade.";
  photoError(photoMessage);
  showError("city-error", cityMessage, city);
  const firstInvalidField = (photoMessage && choosePhoto) || (cityMessage && city);
  if (firstInvalidField) firstInvalidField.focus();
  return !firstInvalidField;
}

function renderSection([title, content, priority]) {
  const section = document.createElement("section");
  if (priority) section.classList.add("result-" + priority);
  const heading = document.createElement("h3");
  const isFinding = priority === "alert" || priority === "diagnosis";
  heading.textContent = isFinding ? title : title + ":";
  if (priority === "diagnosis") {
    const badge = document.createElement("span");
    badge.className = "diagnosis-badge";
    badge.textContent = "Possível doença";
    section.append(badge);
  }
  section.append(heading);
  if (Array.isArray(content)) {
    const list = document.createElement("ul");
    for (const item of content) {
      const li = document.createElement("li");
      if (typeof item === "string") {
        li.textContent = item;
      } else {
        const label = document.createElement("strong");
        label.textContent = item.disease;
        li.append(label, " — " + item.sign);
      }
      list.append(li);
    }
    section.append(list);
  } else {
    const paragraph = document.createElement("p");
    paragraph.textContent = content;
    section.append(paragraph);
  }
  return section;
}

async function initializeForm() {
  const params = new URLSearchParams(location.search);
  const previous = readAnalysis();
  if (params.has("nova")) {
    if (previous) sessionStorage.removeItem(analysisKey);
    discardPhoto(previous?.photoId);
    form.reset();
    history.replaceState(null, "", location.pathname);
  } else if (params.has("editar") && previous) {
    city.value = previous.city;
    form.elements.namedItem("scenario").value = previous.scenario;
    pendingPhoto = true;
    const selection = photoSelection;
    try {
      const savedPhoto = await usePhotoStore("readonly", store => store.get(previous.photoId));
      if (savedPhoto && selection === photoSelection) updatePhoto(URL.createObjectURL(savedPhoto), savedPhoto);
    } catch {
      if (selection === photoSelection) photoError("Não foi possível recuperar a foto. Envie outra imagem.");
    } finally {
      if (selection === photoSelection) pendingPhoto = false;
    }
    if (params.has("foto")) byId("take-photo").focus();
  }
}

async function submitAnalysis(event) {
  event.preventDefault();
  const submit = form.querySelector('[type="submit"]');
  if (submit.disabled || !validate()) return;
  const previous = readAnalysis();
  const analysis = {
    photoId: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
    city: city.value.trim(),
    scenario: form.elements.namedItem("scenario").value
  };
  const selectedPhoto = photoFile;
  submit.disabled = true;
  showError("submit-error", "");
  try {
    await usePhotoStore("readwrite", store => store.put(selectedPhoto, analysis.photoId));
    sessionStorage.setItem(analysisKey, JSON.stringify(analysis));
    discardPhoto(previous?.photoId);
    location.assign("./resultado.html");
  } catch {
    discardPhoto(analysis.photoId);
    showError("submit-error", "Não foi possível guardar a foto nesta aba. Tente novamente.");
    submit.disabled = false;
  }
}

async function initializeResult() {
  const analysis = readAnalysis();
  let savedPhoto;
  if (analysis) {
    try {
      savedPhoto = await usePhotoStore("readonly", store => store.get(analysis.photoId));
    } catch {
      // The empty state also covers a photo that the browser could not restore.
    }
  }
  byId("result-loading").hidden = true;
  if (!savedPhoto) {
    byId("result-empty").hidden = false;
    return;
  }

  const example = demoResults[analysis.scenario];
  byId("result-title").textContent = example.title;
  byId("plant-label").hidden = !example.species;
  const species = byId("result-species");
  species.firstElementChild.textContent = example.species ?? "";
  species.hidden = !example.species;
  const cityKey = analysis.city.toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");
  byId("result-location").textContent = demoLocations.get(cityKey) ?? analysis.city;
  byId("result-content").replaceChildren(...example.sections.map(renderSection));
  byId("retry-photo").hidden = !example.retry;

  const url = URL.createObjectURL(savedPhoto);
  byId("result-photo").src = url;
  byId("full-photo").src = url;
  const dialog = byId("photo-dialog");
  byId("open-photo").addEventListener("click", () => dialog.showModal());
  window.addEventListener("pagehide", event => {
    if (!event.persisted) URL.revokeObjectURL(url);
  });
  byId("result").hidden = false;
}

if (form) {
  choosePhoto.addEventListener("click", () => gallery.click());
  byId("take-photo").addEventListener("click", () => camera.click());
  gallery.addEventListener("change", selectPhoto);
  camera.addEventListener("change", selectPhoto);
  removePhoto.addEventListener("click", () => {
    photoSelection += 1;
    pendingPhoto = false;
    updatePhoto("");
    choosePhoto.focus();
  });
  city.addEventListener("input", () => {
    if (city.value.trim()) showError("city-error", "", city);
  });
  form.addEventListener("submit", submitAnalysis);
  initializeForm();
  window.addEventListener("pageshow", event => {
    if (event.persisted) form.querySelector('[type="submit"]').disabled = false;
  });
} else {
  history.scrollRestoration = "manual";
  window.scrollTo(0, 0);
  initializeResult();
  window.addEventListener("pageshow", event => {
    if (event.persisted) location.reload();
  });
}