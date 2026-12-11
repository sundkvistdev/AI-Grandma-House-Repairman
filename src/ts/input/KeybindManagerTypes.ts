export namespace KeybindManagerTypes {
	export type KeybindGroupId =
		| "gameplay"
		| "house_editor"
		| "part_editor"
		| "mission_editor"
		| "cad_wiring"
		| "modal_ui";

	export interface KeybindModifiers {
		shift?: boolean;
		ctrl?: boolean;
		alt?: boolean;
	}

	export interface KeybindEntry {
		id: string;
		action: string;
		label: string;
		description?: string;
		code: string;
		shift?: boolean;
		ctrl?: boolean;
		alt?: boolean;
	}

	export interface KeybindLayerDef {
		id: string;
		label: string;
		description: string;
		priority: number;
		defaultEnabled: boolean;
		toggleable: boolean;
		groupIds: KeybindGroupId[];
		bindings: KeybindEntry[];
	}

	export interface KeybindGroupDef {
		id: KeybindGroupId;
		label: string;
		description: string;
		layerIds: string[];
	}

	export interface KeybindMatchResult {
		group: KeybindGroupDef;
		layer: KeybindLayerDef;
		binding: KeybindEntry;
	}

	export interface PersistedKeybindState {
		overrides: Record<
			string,
			{
				code: string;
				shift?: boolean;
				ctrl?: boolean;
				alt?: boolean;
			}
		>;
		layerEnabled: Record<string, boolean>;
	}
}
