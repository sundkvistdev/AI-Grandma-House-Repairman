import { KeybindManagerTypes } from "./KeybindManagerTypes";

const STORAGE_KEY = "grandma_repairman_keybinds_v1";

const DEFAULT_GROUPS: KeybindManagerTypes.KeybindGroupDef[] = [
	{
		id: "gameplay",
		label: "1P Electrical Gameplay",
		description: "Active while walking inside Grandma's house, wiring fixtures, and testing lights.",
		layerIds: ["sys_global", "cutscene_override", "game_tools", "game_move"],
	},
	{
		id: "house_editor",
		label: "House & NavMesh 3D Editor",
		description: "Active inside the House Geometry, Colliders & NavMesh 3D editor viewport.",
		layerIds: [
			"sys_global",
			"editor_transform_lock",
			"editor_fly_cam",
			"editor_actions",
			"editor_views",
		],
	},
	{
		id: "part_editor",
		label: "Part & Subpart Studio",
		description: "Active inside the modular 3D Part, Geometry & Subpart Signal studio.",
		layerIds: [
			"sys_global",
			"editor_transform_lock",
			"editor_fly_cam",
			"part_studio_actions",
			"editor_actions",
			"editor_views",
		],
	},
	{
		id: "mission_editor",
		label: "Mission Work-Order Editor",
		description: "Active inside the Mission Builder tab.",
		layerIds: ["sys_global", "mission_editor_actions"],
	},
	{
		id: "cad_wiring",
		label: "2D CAD Terminal Wiring",
		description: "Active inside the full-screen CAD core-to-terminal wiring schematic editor.",
		layerIds: ["sys_global", "cad_tools"],
	},
	{
		id: "modal_ui",
		label: "Modal & Dialog Navigation",
		description: "Active when Shop, Settings, Save/Load, Tagger, or Cheat Console dialogs are open.",
		layerIds: ["sys_global", "modal_nav"],
	},
];

const DEFAULT_LAYERS: KeybindManagerTypes.KeybindLayerDef[] = [
	{
		id: "sys_global",
		label: "System & Global Overlay",
		description: "Highest-priority global shortcuts (Dev Studio, QuickSave/Load, Mute, Console).",
		priority: 100,
		defaultEnabled: true,
		toggleable: false,
		groupIds: ["gameplay", "house_editor", "part_editor", "mission_editor", "cad_wiring", "modal_ui"],
		bindings: [
			{ id: "sys_dev_editor", action: "toggle_dev_editor", label: "Toggle Developer Editor", code: "F10" },
			{ id: "sys_quick_save", action: "quick_save", label: "Quick Save (Slot 1)", code: "F5" },
			{ id: "sys_quick_load", action: "quick_load", label: "Quick Load (Slot 1)", code: "F9" },
			{ id: "sys_mute", action: "toggle_mute", label: "Toggle Audio Mute", code: "KeyM" },
			{ id: "sys_cheat", action: "toggle_cheat_console", label: "Toggle Cheat Console", code: "Backquote" },
			{ id: "sys_settings", action: "toggle_settings", label: "Open Settings", code: "KeyO" },
			{ id: "sys_pause", action: "toggle_pause", label: "Pause / Resume", code: "KeyP" },
		],
	},
	{
		id: "editor_transform_lock",
		label: "Editor Gizmo Axis Lock",
		description: "High-priority axis locks (X/Y/Z/Free) and transform cancel while dragging or locking gizmos.",
		priority: 80,
		defaultEnabled: true,
		toggleable: true,
		groupIds: ["house_editor", "part_editor"],
		bindings: [
			{ id: "ed_axis_x", action: "axis_lock_x", label: "Lock / Toggle X Axis", code: "KeyX" },
			{ id: "ed_axis_y", action: "axis_lock_y", label: "Lock / Toggle Y Axis", code: "KeyY" },
			{ id: "ed_axis_z", action: "axis_lock_z", label: "Lock / Toggle Z Axis", code: "KeyZ" },
			{ id: "ed_cancel_xform", action: "cancel_transform", label: "Free Axis / Cancel Gizmo", code: "Escape" },
		],
	},
	{
		id: "cutscene_override",
		label: "3 AM Cutscene Controls",
		description: "Overrides gameplay tools while Grandma walks through the house.",
		priority: 70,
		defaultEnabled: false,
		toggleable: true,
		groupIds: ["gameplay"],
		bindings: [
			{ id: "cut_skip", action: "skip_cutscene", label: "Skip Cutscene", code: "Space" },
		],
	},
	{
		id: "editor_fly_cam",
		label: "Editor WASD Fly Camera",
		description: "Enabled during WASD Fly navigation (precedes W/A/S/D/Q/E tool keys cleanly).",
		priority: 60,
		defaultEnabled: false,
		toggleable: true,
		groupIds: ["house_editor", "part_editor"],
		bindings: [
			{ id: "fly_fwd", action: "fly_forward", label: "Fly Forward", code: "KeyW" },
			{ id: "fly_back", action: "fly_back", label: "Fly Backward", code: "KeyS" },
			{ id: "fly_left", action: "fly_left", label: "Fly Strafe Left", code: "KeyA" },
			{ id: "fly_right", action: "fly_right", label: "Fly Strafe Right", code: "KeyD" },
			{ id: "fly_up", action: "fly_up", label: "Fly Up", code: "KeyE" },
			{ id: "fly_down", action: "fly_down", label: "Fly Down", code: "KeyQ" },
		],
	},
	{
		id: "part_studio_actions",
		label: "Part Studio Preview",
		description: "Toggle live power & cover inspection in the Part Asset Editor.",
		priority: 52,
		defaultEnabled: true,
		toggleable: true,
		groupIds: ["part_editor"],
		bindings: [
			{ id: "part_pwr", action: "part_toggle_power", label: "Toggle Test Switch / Signal", code: "Space" },
			{ id: "part_cov", action: "part_toggle_cover", label: "Toggle Cover Removed", code: "KeyC" },
		],
	},
	{
		id: "cad_tools",
		label: "CAD Schematic Tools",
		description: "Select CAD Wire/Probe tools, zoom schematic, or cancel wire links.",
		priority: 50,
		defaultEnabled: true,
		toggleable: true,
		groupIds: ["cad_wiring"],
		bindings: [
			{ id: "cad_wire", action: "cad_tool_wire", label: "CAD Wire Tool", code: "Digit1" },
			{ id: "cad_probe", action: "cad_tool_probe", label: "CAD Voltage Probe", code: "Digit2" },
			{ id: "cad_zin", action: "cad_zoom_in", label: "CAD Zoom In", code: "Equal" },
			{ id: "cad_zout", action: "cad_zoom_out", label: "CAD Zoom Out", code: "Minus" },
			{ id: "cad_cancel", action: "cad_cancel_or_close", label: "Cancel Link / Close CAD", code: "Escape" },
		],
	},
	{
		id: "editor_actions",
		label: "Editor Transform & Selection",
		description: "Gizmo modes, marquee box selection, duplicate, snap, layer lock & focus.",
		priority: 40,
		defaultEnabled: true,
		toggleable: true,
		groupIds: ["house_editor", "part_editor"],
		bindings: [
			{ id: "ed_move", action: "mode_translate", label: "Gizmo: Translate", code: "KeyG" },
			{ id: "ed_rot", action: "mode_rotate", label: "Gizmo: Rotate", code: "KeyR" },
			{ id: "ed_scale", action: "mode_scale", label: "Gizmo: Scale / Resize", code: "KeyS" },
			{ id: "ed_marquee", action: "toggle_marquee", label: "Toggle Box Marquee Select", code: "KeyB" },
			{ id: "ed_focus", action: "focus_selection", label: "Focus Camera on Selection", code: "KeyF" },
			{ id: "ed_snap", action: "toggle_snap", label: "Toggle Grid Snap", code: "KeyN" },
			{ id: "ed_grid", action: "toggle_grid", label: "Toggle Viewport Grid", code: "Backslash" },
			{ id: "ed_limit_layer", action: "toggle_limit_layer", label: "Limit Selection to Active Layer", code: "KeyL" },
			{ id: "ed_dup", action: "duplicate_selected", label: "Duplicate Selected", code: "KeyD", shift: true },
			{ id: "ed_sel_all", action: "select_all", label: "Select All (Filtered)", code: "KeyA", ctrl: true },
			{ id: "ed_del", action: "delete_selected", label: "Delete Selected", code: "Delete" },
			{ id: "ed_save", action: "editor_save", label: "Save Asset / House", code: "KeyS", ctrl: true },
		],
	},
	{
		id: "game_tools",
		label: "Electrician Tools & Equipment",
		description: "Tool belt slots 1-6, inventory cycling, headlamp, day/night, shop & tasks.",
		priority: 30,
		defaultEnabled: true,
		toggleable: true,
		groupIds: ["gameplay"],
		bindings: [
			{ id: "tool_1", action: "tool_hand", label: "Equip Hand", code: "Digit1" },
			{ id: "tool_2", action: "tool_screwdriver", label: "Equip Screwdriver", code: "Digit2" },
			{ id: "tool_3", action: "tool_hammer", label: "Equip Hammer", code: "Digit3" },
			{ id: "tool_4", action: "tool_wire", label: "Equip Wire Spool", code: "Digit4" },
			{ id: "tool_5", action: "tool_multimeter", label: "Equip Multimeter", code: "Digit5" },
			{ id: "tool_6", action: "tool_tagger", label: "Equip Cable Tagger", code: "Digit6" },
			{ id: "inv_prev", action: "inv_prev", label: "Previous Inventory Item", code: "KeyQ" },
			{ id: "inv_next", action: "inv_next", label: "Next Inventory Item", code: "KeyE" },
			{ id: "headlamp", action: "toggle_headlamp", label: "Toggle Headlamp", code: "KeyF" },
			{ id: "time_tod", action: "toggle_day_night", label: "Toggle Day / 3 AM Night", code: "KeyT" },
			{ id: "shop", action: "open_shop", label: "Toggle Hardware Shop", code: "KeyB" },
			{ id: "tasks", action: "toggle_tasks", label: "Toggle Work-Order Log", code: "Tab" },
		],
	},
	{
		id: "editor_views",
		label: "Editor Camera View Snaps",
		description: "Quick camera orientation presets (Perspective, Top, Front, Side).",
		priority: 25,
		defaultEnabled: true,
		toggleable: true,
		groupIds: ["house_editor", "part_editor"],
		bindings: [
			{ id: "view_persp", action: "cam_persp", label: "Perspective View", code: "Digit1" },
			{ id: "view_top", action: "cam_top", label: "Top Ortho-Angle View", code: "Digit2" },
			{ id: "view_front", action: "cam_front", label: "Front View", code: "Digit3" },
			{ id: "view_side", action: "cam_side", label: "Side View", code: "Digit4" },
		],
	},
	{
		id: "mission_editor_actions",
		label: "Mission Editor Shortcuts",
		description: "Quick save and playtest shortcuts inside Mission Editor.",
		priority: 35,
		defaultEnabled: true,
		toggleable: true,
		groupIds: ["mission_editor"],
		bindings: [
			{ id: "ms_save", action: "mission_save", label: "Save Mission", code: "KeyS", ctrl: true },
		],
	},
	{
		id: "game_move",
		label: "1P Locomotion",
		description: "First-person walking, sprinting, and pointer unlock.",
		priority: 20,
		defaultEnabled: true,
		toggleable: true,
		groupIds: ["gameplay"],
		bindings: [
			{ id: "mv_fwd", action: "move_forward", label: "Move Forward", code: "KeyW" },
			{ id: "mv_back", action: "move_back", label: "Move Backward", code: "KeyS" },
			{ id: "mv_left", action: "move_left", label: "Strafe Left", code: "KeyA" },
			{ id: "mv_right", action: "move_right", label: "Strafe Right", code: "KeyD" },
			{ id: "mv_sprint", action: "sprint", label: "Sprint", code: "ShiftLeft" },
			{ id: "mv_alt", action: "alt_cursor_unlock", label: "Hold to Unlock Cursor", code: "AltLeft" },
		],
	},
	{
		id: "modal_nav",
		label: "Dialog Escape",
		description: "Close active modal window.",
		priority: 45,
		defaultEnabled: true,
		toggleable: false,
		groupIds: ["modal_ui"],
		bindings: [
			{ id: "mod_close", action: "modal_close", label: "Close Active Dialog", code: "Escape" },
		],
	},
];

function cloneGroups(): KeybindManagerTypes.KeybindGroupDef[] {
	return structuredClone(DEFAULT_GROUPS);
}

function cloneLayers(): KeybindManagerTypes.KeybindLayerDef[] {
	return structuredClone(DEFAULT_LAYERS);
}

function loadPersisted(): KeybindManagerTypes.PersistedKeybindState {
	if (typeof window === "undefined") {
		return { overrides: {}, layerEnabled: {} };
	}
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return { overrides: {}, layerEnabled: {} };
		const parsed = JSON.parse(raw) as Partial<KeybindManagerTypes.PersistedKeybindState>;
		return {
			overrides: parsed.overrides ?? {},
			layerEnabled: parsed.layerEnabled ?? {},
		};
	} catch {
		return { overrides: {}, layerEnabled: {} };
	}
}

function isEditableElement(target: EventTarget | null): boolean {
	if (!target || typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) {
		return false;
	}
	const tag = target.tagName;
	if (tag === "TEXTAREA" || tag === "SELECT") return true;
	if (tag === "INPUT") {
		const inputType = (target as HTMLInputElement).type;
		return (
			inputType !== "checkbox" &&
			inputType !== "radio" &&
			inputType !== "button" &&
			inputType !== "submit" &&
			inputType !== "range" &&
			inputType !== "color"
		);
	}
	return target.isContentEditable;
}

class KeybindRegistryImpl {
	private activeGroupId: KeybindManagerTypes.KeybindGroupId = "gameplay";
	private persisted: KeybindManagerTypes.PersistedKeybindState = loadPersisted();
	private runtimeLayerOverrides = new Map<string, boolean>();
	private listeners = new Set<() => void>();

	private savePersisted(): void {
		if (typeof window === "undefined") return;
		try {
			window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.persisted));
		} catch {
			// Ignore storage quota errors
		}
	}

	private notify(): void {
		for (const fn of this.listeners) {
			fn();
		}
	}

	public subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	public getGroups(): KeybindManagerTypes.KeybindGroupDef[] {
		return cloneGroups();
	}

	public getGroup(id: KeybindManagerTypes.KeybindGroupId): KeybindManagerTypes.KeybindGroupDef {
		return (
			cloneGroups().find((g) => g.id === id) ??
			cloneGroups()[0]
		);
	}

	public getActiveGroupId(): KeybindManagerTypes.KeybindGroupId {
		return this.activeGroupId;
	}

	public getActiveGroup(): KeybindManagerTypes.KeybindGroupDef {
		return this.getGroup(this.activeGroupId);
	}

	/** Only ONE keybind group can be active at any instant. */
	public setActiveGroup(groupId: KeybindManagerTypes.KeybindGroupId): void {
		if (this.activeGroupId === groupId) return;
		this.activeGroupId = groupId;
		this.notify();
	}

	public isLayerEnabled(layerId: string): boolean {
		if (this.runtimeLayerOverrides.has(layerId)) {
			return Boolean(this.runtimeLayerOverrides.get(layerId));
		}
		if (layerId in this.persisted.layerEnabled) {
			return Boolean(this.persisted.layerEnabled[layerId]);
		}
		const def = DEFAULT_LAYERS.find((l) => l.id === layerId);
		return def ? def.defaultEnabled : false;
	}

	/** Set transient runtime layer enabled state (not persisted, e.g., fly mode or cutscene). */
	public setRuntimeLayerEnabled(layerId: string, enabled: boolean): void {
		if (this.runtimeLayerOverrides.get(layerId) === enabled) return;
		this.runtimeLayerOverrides.set(layerId, enabled);
		this.notify();
	}

	public clearRuntimeLayerOverride(layerId: string): void {
		if (!this.runtimeLayerOverrides.has(layerId)) return;
		this.runtimeLayerOverrides.delete(layerId);
		this.notify();
	}

	/** Persist user's layer toggle choice in settings. */
	public setLayerEnabled(layerId: string, enabled: boolean): void {
		const def = DEFAULT_LAYERS.find((l) => l.id === layerId);
		if (def && !def.toggleable && !enabled) return;
		this.runtimeLayerOverrides.delete(layerId);
		this.persisted.layerEnabled[layerId] = enabled;
		this.savePersisted();
		this.notify();
	}

	public getLayers(): KeybindManagerTypes.KeybindLayerDef[] {
		const cloned = cloneLayers();
		for (const layer of cloned) {
			for (const b of layer.bindings) {
				const ov = this.persisted.overrides[b.id];
				if (ov) {
					b.code = ov.code;
					b.shift = Boolean(ov.shift);
					b.ctrl = Boolean(ov.ctrl);
					b.alt = Boolean(ov.alt);
				}
			}
		}
		return cloned;
	}

	/**
	 * Many layers can be active simultaneously within the single active group.
	 * Layers are returned sorted descending by priority (highest-priority precedes first).
	 */
	public getActiveLayersSorted(
		groupId: KeybindManagerTypes.KeybindGroupId = this.activeGroupId,
	): KeybindManagerTypes.KeybindLayerDef[] {
		const group = this.getGroup(groupId);
		const all = this.getLayers();
		return all
			.filter(
				(layer) =>
					(group.layerIds.includes(layer.id) || layer.groupIds.includes(groupId)) &&
					this.isLayerEnabled(layer.id),
			)
			.sort((a, b) => b.priority - a.priority);
	}

	/**
	 * Evaluate a KeyboardEvent across active layers of the active group, highest priority first.
	 * Any match in a higher-priority active layer wins over lower-priority layers.
	 */
	public resolveEvent(
		e: KeyboardEvent,
		options?: {
			groupId?: KeybindManagerTypes.KeybindGroupId;
			allowInEditable?: boolean;
		},
	): KeybindManagerTypes.KeybindMatchResult | null {
		const groupId = options?.groupId ?? this.activeGroupId;
		const group = this.getGroup(groupId);
		const activeLayers = this.getActiveLayersSorted(groupId);
		const inEditable = !options?.allowInEditable && isEditableElement(e.target);

		const isFunctionOrEsc =
			e.code === "Escape" || /^F([1-9]|1[0-2])$/.test(e.code);
		const hasModifier = e.ctrlKey || e.metaKey || e.altKey;

		if (inEditable && !isFunctionOrEsc && !hasModifier) {
			return null;
		}

		for (const layer of activeLayers) {
			for (const binding of layer.bindings) {
				if (binding.code !== e.code) continue;
				const reqShift = Boolean(binding.shift);
				const reqCtrl = Boolean(binding.ctrl);
				const reqAlt = Boolean(binding.alt);
				const evCtrl = e.ctrlKey || e.metaKey;
				if (
					reqShift === e.shiftKey &&
					reqCtrl === evCtrl &&
					reqAlt === e.altKey
				) {
					return { group, layer, binding };
				}
			}
		}
		return null;
	}

	/**
	 * Returns true if the given continuous action's bound key in its highest-priority active layer
	 * is currently pressed, AND no even-higher-priority active layer claims that exact keycode for another action.
	 */
	public isActionHeld(
		action: string,
		keysPressed: Set<string>,
		groupId: KeybindManagerTypes.KeybindGroupId = this.activeGroupId,
	): boolean {
		const layers = this.getActiveLayersSorted(groupId);
		for (let i = 0; i < layers.length; i++) {
			const layer = layers[i];
			const match = layer.bindings.find((b) => b.action === action);
			if (!match) continue;
			if (!keysPressed.has(match.code)) return false;

			// Ensure no strictly higher-priority active layer hijacks the same key without modifiers
			let overriddenByHigher = false;
			for (let j = 0; j < i; j++) {
				const higher = layers[j];
				const conflict = higher.bindings.find(
					(b) =>
						b.code === match.code &&
						!b.shift &&
						!b.ctrl &&
						!b.alt &&
						b.action !== action,
				);
				if (conflict) {
					overriddenByHigher = true;
					break;
				}
			}
			return !overriddenByHigher;
		}
		return false;
	}

	public getPrimaryBindingForAction(
		action: string,
		groupId: KeybindManagerTypes.KeybindGroupId = this.activeGroupId,
	): KeybindManagerTypes.KeybindEntry | null {
		const layers = this.getActiveLayersSorted(groupId);
		for (const l of layers) {
			const found = l.bindings.find((b) => b.action === action);
			if (found) return found;
		}
		for (const l of this.getLayers()) {
			const found = l.bindings.find((b) => b.action === action);
			if (found) return found;
		}
		return null;
	}

	public rebindAction(
		bindingId: string,
		code: string,
		mods: KeybindManagerTypes.KeybindModifiers = {},
	): void {
		this.persisted.overrides[bindingId] = {
			code,
			shift: Boolean(mods.shift),
			ctrl: Boolean(mods.ctrl),
			alt: Boolean(mods.alt),
		};
		this.savePersisted();
		this.notify();
	}

	public resetBinding(bindingId: string): void {
		delete this.persisted.overrides[bindingId];
		this.savePersisted();
		this.notify();
	}

	public resetAllDefaults(): void {
		this.persisted = { overrides: {}, layerEnabled: {} };
		this.runtimeLayerOverrides.clear();
		this.savePersisted();
		this.notify();
	}

	public formatBinding(entry: Pick<KeybindManagerTypes.KeybindEntry, "code" | "shift" | "ctrl" | "alt">): string {
		const parts: string[] = [];
		if (entry.ctrl) parts.push("Ctrl");
		if (entry.alt) parts.push("Alt");
		if (entry.shift) parts.push("Shift");
		let keyLabel = entry.code;
		if (keyLabel.startsWith("Key")) keyLabel = keyLabel.slice(3);
		else if (keyLabel.startsWith("Digit")) keyLabel = keyLabel.slice(5);
		else if (keyLabel === "Backquote") keyLabel = "`";
		else if (keyLabel === "Backslash") keyLabel = "\\";
		else if (keyLabel === "ShiftLeft") keyLabel = "LShift";
		else if (keyLabel === "AltLeft") keyLabel = "LAlt";
		else if (keyLabel === "Equal") keyLabel = "+";
		else if (keyLabel === "Minus") keyLabel = "-";
		parts.push(keyLabel);
		return parts.join("+");
	}
}

export const KeybindManager = new KeybindRegistryImpl();
