/** Redraws a photo on a canvas. Only the pixels survive: no place, no time, no phone model. */
export async function cleanPhoto(file: Blob, most = 1600): Promise<Blob> {
  const img = await createImageBitmap(file).catch(() => { throw new Error("This picture could not be opened. Try a JPEG or PNG."); });
  const k = Math.min(1, most / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  [c.width, c.height] = [Math.round(img.width * k), Math.round(img.height * k)];
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("This picture could not be prepared."))), "image/jpeg", 0.82));
}
export async function send<T>(url: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { method: "POST", headers: body instanceof FormData || body instanceof Blob ? headers : { "Content-Type": "application/json", ...headers }, body: body instanceof FormData || body instanceof Blob ? body : JSON.stringify(body) });
  } catch {
    throw new Error("No connection. Nothing was sent. Try again when you are online.");
  }
  const data = (await r.json().catch(() => ({ error: "The server sent an answer that could not be read." }))) as T & { error?: string };
  if (!r.ok) throw new Error(data.error ?? "That did not work. Please try again.");
  return data;
}
export const says = (e: unknown) => (e instanceof Error ? e.message : "That did not work. Please try again.");
