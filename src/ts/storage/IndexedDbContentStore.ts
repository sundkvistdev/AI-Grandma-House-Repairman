import { DeveloperContentStoreTypes } from "../simulation/DeveloperContentStoreTypes";
import { IndexedDbContentStoreTypes } from "./IndexedDbContentStoreTypes";

const DB_NAME = "ghr_studio_db_v1";
const DB_VERSION = 1;
const STORE_NAME = "bundles";
const PRIMARY_RECORD_KEY = "active_custom_bundle";

let statusState: IndexedDbContentStoreTypes.IndexedDbStatus = {
	supported: typeof indexedDB !== "undefined",
	hydrated: false,
	lastSavedAt: null,
	storageBytesApprox: 0,
};

const listeners = new Set<() => void>();

function notifyListeners(): void {
	for (const fn of listeners) {
		fn();
	}
}

function openDatabase(): Promise<IDBDatabase | null> {
	if (typeof indexedDB === "undefined") {
		statusState = { ...statusState, supported: false, hydrated: true };
		return Promise.resolve(null);
	}
	return new Promise((resolve) => {
		try {
			const req = indexedDB.open(DB_NAME, DB_VERSION);
			req.onupgradeneeded = () => {
				const db = req.result;
				if (!db.objectStoreNames.contains(STORE_NAME)) {
					db.createObjectStore(STORE_NAME);
				}
			};
			req.onsuccess = () => resolve(req.result);
			req.onerror = () => {
				statusState = {
					...statusState,
					errorMessage: req.error?.message ?? "IndexedDB open failed",
				};
				resolve(null);
			};
		} catch (err) {
			statusState = {
				...statusState,
				supported: false,
				errorMessage: err instanceof Error ? err.message : "IndexedDB unavailable",
			};
			resolve(null);
		}
	});
}

export const IndexedDbContentStore = {
	subscribe(listener: () => void): () => void {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},

	getStatus(): IndexedDbContentStoreTypes.IndexedDbStatus {
		return { ...statusState };
	},

	async readBundle(): Promise<DeveloperContentStoreTypes.StoredCustomBundle | null> {
		const db = await openDatabase();
		if (!db) {
			statusState = { ...statusState, hydrated: true };
			notifyListeners();
			return null;
		}
		return new Promise((resolve) => {
			try {
				const tx = db.transaction(STORE_NAME, "readonly");
				const store = tx.objectStore(STORE_NAME);
				const req = store.get(PRIMARY_RECORD_KEY);
				req.onsuccess = () => {
					const val = req.result as DeveloperContentStoreTypes.StoredCustomBundle | undefined;
					if (val && typeof val === "object") {
						const approx = JSON.stringify(val).length;
						statusState = {
							...statusState,
							supported: true,
							hydrated: true,
							storageBytesApprox: approx,
						};
						notifyListeners();
						resolve(val);
					} else {
						statusState = { ...statusState, supported: true, hydrated: true };
						notifyListeners();
						resolve(null);
					}
				};
				req.onerror = () => {
					statusState = {
						...statusState,
						hydrated: true,
						errorMessage: req.error?.message ?? "IndexedDB read error",
					};
					notifyListeners();
					resolve(null);
				};
			} catch (err) {
				statusState = {
					...statusState,
					hydrated: true,
					errorMessage: err instanceof Error ? err.message : "IndexedDB read exception",
				};
				notifyListeners();
				resolve(null);
			}
		});
	},

	async writeBundle(bundle: DeveloperContentStoreTypes.StoredCustomBundle): Promise<boolean> {
		const approx = JSON.stringify(bundle).length;
		const db = await openDatabase();
		if (!db) {
			statusState = { ...statusState, storageBytesApprox: approx };
			notifyListeners();
			return false;
		}
		return new Promise((resolve) => {
			try {
				const tx = db.transaction(STORE_NAME, "readwrite");
				const store = tx.objectStore(STORE_NAME);
				const req = store.put(structuredClone(bundle), PRIMARY_RECORD_KEY);
				req.onsuccess = () => {
					statusState = {
						supported: true,
						hydrated: true,
						lastSavedAt: Date.now(),
						storageBytesApprox: approx,
						errorMessage: undefined,
					};
					notifyListeners();
					resolve(true);
				};
				req.onerror = () => {
					statusState = {
						...statusState,
						errorMessage: req.error?.message ?? "IndexedDB write error",
					};
					notifyListeners();
					resolve(false);
				};
			} catch (err) {
				statusState = {
					...statusState,
					errorMessage: err instanceof Error ? err.message : "IndexedDB write exception",
				};
				notifyListeners();
				resolve(false);
			}
		});
	},

	async clearBundle(): Promise<boolean> {
		const db = await openDatabase();
		if (!db) return false;
		return new Promise((resolve) => {
			try {
				const tx = db.transaction(STORE_NAME, "readwrite");
				const store = tx.objectStore(STORE_NAME);
				const req = store.delete(PRIMARY_RECORD_KEY);
				req.onsuccess = () => {
					statusState = {
						...statusState,
						lastSavedAt: Date.now(),
						storageBytesApprox: 0,
					};
					notifyListeners();
					resolve(true);
				};
				req.onerror = () => resolve(false);
			} catch {
				resolve(false);
			}
		});
	},
};
