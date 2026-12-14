import { EditorCoreTypes } from "./EditorCoreTypes";

export const DEFAULT_HOUSE_LAYERS: EditorCoreTypes.EditorLayerDef[] = [
	{ id: "structure", label: "Structure (Walls & Slabs)", color: "#f59e0b", visible: true, locked: false },
	{ id: "openings", label: "Windows & Rails", color: "#38bdf8", visible: true, locked: false },
	{ id: "furnishings", label: "Props & Furniture", color: "#c084fc", visible: true, locked: false },
	{ id: "colliders", label: "Physics Colliders", color: "#22c55e", visible: true, locked: false },
	{ id: "slots", label: "Fixture Slots & Rooms", color: "#fb7185", visible: true, locked: false },
];

export const DEFAULT_PART_LAYERS: EditorCoreTypes.EditorLayerDef[] = [
	{ id: "housing", label: "Housing & Base", color: "#f59e0b", visible: true, locked: false },
	{ id: "covers", label: "Removable Cover", color: "#38bdf8", visible: true, locked: false },
	{ id: "subparts", label: "Signals & Subparts", color: "#a3e635", visible: true, locked: false },
];

export const LAYER_COLOR_PALETTE = [
	"#f59e0b",
	"#38bdf8",
	"#22c55e",
	"#c084fc",
	"#fb7185",
	"#a3e635",
	"#fb923c",
	"#2dd4bf",
];

function sanitizeLayerId(raw: string): string {
	return raw
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, "_")
		.replace(/^_+|_+$/g, "");
}

export const EditorLayerUtils = {
	sanitizeLayerId,

	ensureHouseLayers(existing?: EditorCoreTypes.EditorLayerDef[]): EditorCoreTypes.EditorLayerDef[] {
		if (existing && existing.length > 0) {
			return existing.map((l) => ({ ...l }));
		}
		return DEFAULT_HOUSE_LAYERS.map((l) => ({ ...l }));
	},

	ensurePartLayers(existing?: EditorCoreTypes.EditorLayerDef[]): EditorCoreTypes.EditorLayerDef[] {
		if (existing && existing.length > 0) {
			return existing.map((l) => ({ ...l }));
		}
		return DEFAULT_PART_LAYERS.map((l) => ({ ...l }));
	},

	defaultHouseLayerForCategory(category: string): string {
		if (category === "walls" || category === "ceilingsAndFloors") return "structure";
		if (category === "windows" || category === "upperRailing") return "openings";
		if (category === "furnishings" || category === "props") return "furnishings";
		if (category === "colliders") return "colliders";
		return "slots";
	},

	defaultPartLayerForKind(kind: "element" | "subpart", role?: string): string {
		if (kind === "subpart") return "subparts";
		if (role === "cover" || role === "leftRocker" || role === "rightRocker") return "covers";
		return "housing";
	},

	resolveEffectiveLayerId(
		itemLayerId: string | undefined,
		fallbackLayerId: string,
		layers: EditorCoreTypes.EditorLayerDef[],
	): string {
		if (itemLayerId && layers.some((l) => l.id === itemLayerId)) {
			return itemLayerId;
		}
		if (layers.some((l) => l.id === fallbackLayerId)) {
			return fallbackLayerId;
		}
		return layers[0]?.id ?? fallbackLayerId;
	},

	isLayerVisible(layerId: string, layers: EditorCoreTypes.EditorLayerDef[]): boolean {
		const found = layers.find((l) => l.id === layerId);
		return found ? found.visible : true;
	},

	isItemSelectable(
		itemLayerId: string,
		layers: EditorCoreTypes.EditorLayerDef[],
		activeLayerId: string,
		limitToActiveLayer: boolean,
	): boolean {
		const found = layers.find((l) => l.id === itemLayerId);
		if (found) {
			if (!found.visible || found.locked) return false;
		}
		if (limitToActiveLayer && itemLayerId !== activeLayerId) {
			return false;
		}
		return true;
	},

	createLayer(
		layers: EditorCoreTypes.EditorLayerDef[],
		requestedId?: string,
		requestedLabel?: string,
	): { nextLayers: EditorCoreTypes.EditorLayerDef[]; created: EditorCoreTypes.EditorLayerDef } {
		const baseSlug = sanitizeLayerId(requestedId ?? "") || `layer_${layers.length + 1}`;
		let candidate = baseSlug;
		let suffix = 2;
		const used = new Set(layers.map((l) => l.id));
		while (used.has(candidate)) {
			candidate = `${baseSlug}_${suffix++}`;
		}
		const created: EditorCoreTypes.EditorLayerDef = {
			id: candidate,
			label: (requestedLabel ?? "").trim() || `Layer ${layers.length + 1}`,
			color: LAYER_COLOR_PALETTE[layers.length % LAYER_COLOR_PALETTE.length],
			visible: true,
			locked: false,
		};
		return {
			nextLayers: [...layers, created],
			created,
		};
	},

	updateLayer(
		layers: EditorCoreTypes.EditorLayerDef[],
		targetId: string,
		patch: Partial<Pick<EditorCoreTypes.EditorLayerDef, "id" | "label" | "color" | "visible" | "locked">>,
		migrateItemLayerId?: (oldId: string, newId: string) => void,
	): {
		nextLayers: EditorCoreTypes.EditorLayerDef[];
		resolvedId: string;
		error?: string;
	} {
		const idx = layers.findIndex((l) => l.id === targetId);
		if (idx === -1) {
			return { nextLayers: layers, resolvedId: targetId, error: "Layer not found." };
		}

		let nextId = targetId;
		if (patch.id !== undefined) {
			const cleaned = sanitizeLayerId(patch.id);
			if (!cleaned) {
				return { nextLayers: layers, resolvedId: targetId, error: "Layer ID cannot be empty." };
			}
			if (cleaned !== targetId && layers.some((l) => l.id === cleaned)) {
				return { nextLayers: layers, resolvedId: targetId, error: `Layer ID "${cleaned}" already exists.` };
			}
			nextId = cleaned;
		}

		const nextLayers = layers.map((l, i) =>
			i === idx
				? {
						...l,
						...patch,
						id: nextId,
					}
				: l,
		);

		if (nextId !== targetId && migrateItemLayerId) {
			migrateItemLayerId(targetId, nextId);
		}

		return { nextLayers, resolvedId: nextId };
	},

	deleteLayer(
		layers: EditorCoreTypes.EditorLayerDef[],
		deleteId: string,
		reassignItemLayerId?: (deletedId: string, fallbackId: string) => void,
	): {
		nextLayers: EditorCoreTypes.EditorLayerDef[];
		fallbackId: string;
		error?: string;
	} {
		if (layers.length <= 1) {
			return {
				nextLayers: layers,
				fallbackId: layers[0]?.id ?? "",
				error: "Cannot delete the last remaining layer.",
			};
		}
		const nextLayers = layers.filter((l) => l.id !== deleteId);
		const fallbackId = nextLayers[0].id;
		if (reassignItemLayerId) {
			reassignItemLayerId(deleteId, fallbackId);
		}
		return { nextLayers, fallbackId };
	},
};
