import { parseText } from "./text";

export type FileGroup = { name: string; count: number };

const DATABASE = "type-type";
const STORE = "files";
const MAX_FILE_BYTES = 500_000;
const IGNORED_PATH = /(^|\/)(\.[^/]*|node_modules)(\/|$)|\.(lock|map)$|-lock\.|\.min\./;
const BINARY = /[\0\uFFFD]/;

let database: Promise<IDBDatabase> | undefined;

export async function importFiles(files: File[]): Promise<number> {
  const accepted: { path: string; text: string }[] = [];
  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    if (file.size > MAX_FILE_BYTES || IGNORED_PATH.test(path)) continue;
    const text = await file.text();
    if (BINARY.test(text) || parseText(text).length === 0) continue;
    accepted.push({ path, text });
  }
  const store = await openStore("readwrite");
  for (const file of accepted) store.put(file);
  await completed(store.transaction);
  return accepted.length;
}

export async function listPaths(): Promise<string[]> {
  const store = await openStore("readonly");
  return (await settled(store.getAllKeys())) as string[];
}

export async function readFile(path: string): Promise<string> {
  const store = await openStore("readonly");
  return (await settled(store.get(path))).text;
}

export async function listGroups(): Promise<FileGroup[]> {
  const counts = new Map<string, number>();
  for (const path of await listPaths()) {
    const name = path.split("/")[0];
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count }));
}

export async function removeGroup(name: string): Promise<void> {
  const store = await openStore("readwrite");
  store.delete(name);
  store.delete(IDBKeyRange.bound(`${name}/`, `${name}/\uffff`));
  await completed(store.transaction);
}

async function openStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  database ??= new Promise((resolve) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "path" });
    request.onsuccess = () => resolve(request.result);
  });
  return (await database).transaction(STORE, mode).objectStore(STORE);
}

function completed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}

function settled<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve) => {
    request.onsuccess = () => resolve(request.result);
  });
}
