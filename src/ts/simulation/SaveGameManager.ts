import { SaveGameManagerTypes } from "./SaveGameManagerTypes";

const STORAGE_PREFIX = "gm_house_save_v1:";

const SLOT_DEFS: Array<{ slotId: SaveGameManagerTypes.SaveSlotId; defaultName: string }> = [
	{ slotId: "autosave", defaultName: "Autosave" },
	{ slotId: "slot1", defaultName: "Slot 1" },
	{ slotId: "slot2", defaultName: "Slot 2" },
	{ slotId: "slot3", defaultName: "Slot 3" },
];

function getDefaultStorage(): SaveGameManagerTypes.StorageAdapter | null {
	try {
		if (typeof window !== "undefined" && window.localStorage) {
			return window.localStorage;
		}
	} catch {
		return null;
	}
	return null;
}

function validateSavePayload(raw: unknown): SaveGameManagerTypes.SaveGamePayload | null {
	if (!raw || typeof raw !== "object") {
		return null;
	}
	const obj = raw as Record<string, unknown>;
	if (
		obj.version !== 1 ||
		typeof obj.slotId !== "string" ||
		typeof obj.cash !== "number" ||
		!Array.isArray(obj.inventory) ||
		!Array.isArray(obj.fixtures) ||
		!Array.isArray(obj.cables) ||
		!obj.playerPose ||
		typeof obj.playerPose !== "object"
	) {
		return null;
	}
	return obj as unknown as SaveGameManagerTypes.SaveGamePayload;
}

export const SaveGameManager = {
	SLOT_DEFS,

	saveToSlot(
		slotId: SaveGameManagerTypes.SaveSlotId,
		data: Omit<SaveGameManagerTypes.SaveGamePayload, "version" | "slotId" | "savedAtIso">,
		storage: SaveGameManagerTypes.StorageAdapter | null = getDefaultStorage(),
	): SaveGameManagerTypes.SaveGamePayload | null {
		if (!storage) {
			return null;
		}
		const payload: SaveGameManagerTypes.SaveGamePayload = {
			...data,
			version: 1,
			slotId,
			savedAtIso: new Date().toISOString(),
		};
		try {
			storage.setItem(`${STORAGE_PREFIX}${slotId}`, JSON.stringify(payload));
			return payload;
		} catch {
			return null;
		}
	},

	loadFromSlot(
		slotId: SaveGameManagerTypes.SaveSlotId,
		storage: SaveGameManagerTypes.StorageAdapter | null = getDefaultStorage(),
	): SaveGameManagerTypes.SaveGamePayload | null {
		if (!storage) {
			return null;
		}
		try {
			const raw = storage.getItem(`${STORAGE_PREFIX}${slotId}`);
			if (!raw) {
				return null;
			}
			return validateSavePayload(JSON.parse(raw));
		} catch {
			return null;
		}
	},

	deleteSlot(
		slotId: SaveGameManagerTypes.SaveSlotId,
		storage: SaveGameManagerTypes.StorageAdapter | null = getDefaultStorage(),
	): void {
		if (!storage) {
			return;
		}
		try {
			storage.removeItem(`${STORAGE_PREFIX}${slotId}`);
		} catch {
			// ignore storage failure
		}
	},

	listSlots(
		storage: SaveGameManagerTypes.StorageAdapter | null = getDefaultStorage(),
	): SaveGameManagerTypes.SaveSlotSummary[] {
		return SLOT_DEFS.map((def) => ({
			slotId: def.slotId,
			defaultName: def.defaultName,
			save: SaveGameManager.loadFromSlot(def.slotId, storage),
		}));
	},
};

