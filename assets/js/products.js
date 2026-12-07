import { db,result } from "./database.js";

export function openProductEditor(product, afterSave) {
  const dialog = document.querySelector("#productEditor");
  const form = dialog.querySelector("form");
  const fields = form.elements;
  const preview = dialog.querySelector("img");
  const status = dialog.querySelector("[role=status]");
  const opener = document.activeElement;
  let objectUrl, uploadedPath;
  form.reset();
  dialog.querySelector("h2").textContent = product.name;
  fields.precio.value = product.price ?? "";
  fields.descripcion.value = product.description || "";
  fields.disponible.checked = product.available;
  preview.src = product.image;
  status.textContent = "";
  fields.foto.onchange = () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    uploadedPath = null;
    const file = fields.foto.files[0];
    if (file && (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 5242880)) {
      fields.foto.value = "";
      status.textContent = "Elige una foto JPG, PNG o WebP de hasta 5 MB.";
    } else status.textContent = "";
    objectUrl = fields.foto.files[0] ? URL.createObjectURL(file) : null;
    preview.src = objectUrl || product.image;
  };
  dialog.onclose = () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (uploadedPath) { void db.storage.from("carta").remove([uploadedPath]).catch(() => {}); uploadedPath = null; }
    const target = opener?.isConnected ? opener : document.querySelector(`[data-edit-product="${CSS.escape(String(product.id))}"]`);
    target?.focus();
  };
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  form.onsubmit = async event => {
    event.preventDefault();
    if (fields.contenido.disabled) return;
    const rawPrice = fields.precio.value.trim();
    const parsedPrice = rawPrice === "" ? null : fields.precio.valueAsNumber;
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      status.textContent = "Ingresa un precio mayor a 0 o déjalo vacío para 'Por confirmar'.";
      return;
    }
    const changes = {precio: parsedPrice, descripcion:fields.descripcion.value.trim(), disponible:fields.disponible.checked};
    const file = fields.foto.files[0];
    fields.contenido.disabled = true;
    dialog.oncancel = event => event.preventDefault();
    status.textContent = "Guardando…";
    try {
      if (file && !uploadedPath) {
        const ext = {"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type];
        const path = "productos/"+product.id+"/"+crypto.randomUUID()+"."+ext;
        await result(db.storage.from("carta").upload(path,file,{contentType:file.type,upsert:false}));
        uploadedPath = path;
      }
      if (uploadedPath) changes.imagen = uploadedPath;
      const saved = await result(db.from("productos").update(changes).eq("id",product.id)
        .eq("version",product.version).select("*").maybeSingle());
      if (!saved) throw new Error("El producto cambió durante la edición. Actualiza el panel y vuelve a abrirlo.");
      const previousPath = uploadedPath && product.imagePath?.startsWith("productos/") && product.imagePath !== uploadedPath
        ? product.imagePath
        : null;
      uploadedPath = null;
      if (previousPath) {
        void db.storage.from("carta").remove([previousPath]).catch(() => {});
      }
      dialog.close();
      afterSave(saved);
    } catch(error) { status.textContent = error.message; }
    finally { fields.contenido.disabled = false; dialog.oncancel = null; }
  };
  dialog.showModal();
}
