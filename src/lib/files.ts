import type { Picked } from "@/engine/files";

const read = async (file: File, path: string): Promise<Picked> => ({ path, bytes: new Uint8Array(await file.arrayBuffer()) });
export const readFiles = (files: Iterable<File>) =>
  Promise.all([...files].map(file => read(file, file.webkitRelativePath || file.name)));

async function walk(entry: FileSystemEntry, prefix: string, out: { file: File; path: string }[]): Promise<void> {
  if (out.length > 3000) throw new Error("文件夹里的文件太多，请选只含一段动画的文件夹。");
  const path = prefix + entry.name;
  if (entry.isFile) {
    out.push({ file: await new Promise((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject)), path });
    return;
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const batch = () => new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
  // Folders come in batches; an empty one means the end.
  for (let rows = await batch(); rows.length; rows = await batch()) for (const child of rows) await walk(child, path + "/", out);
}

/** Entries exist only while the drop event is handled, so this must be called straight from the handler. */
export async function readDrop(data: DataTransfer): Promise<Picked[]> {
  const entries = [...data.items].map(item => item.webkitGetAsEntry?.()).filter(entry => !!entry), plain = [...data.files];
  if (!entries.some(entry => entry.isDirectory)) return readFiles(plain);
  const out: { file: File; path: string }[] = [];
  for (const entry of entries) await walk(entry, "", out);
  return Promise.all(out.map(({ file, path }) => read(file, path)));
}

export function download(bytes: Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type })), link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
