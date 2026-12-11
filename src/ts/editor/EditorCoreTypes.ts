export namespace EditorCoreTypes {
	export type EditorCameraMode = "orbit_fixed" | "orbit_target" | "fly_wasd";

	export type EditorCameraViewPreset = "persp" | "top" | "front" | "side";

	export type EditorSelectionMode = "click" | "marquee";

	export type EditorAxisConstraint = "free" | "X" | "Y" | "Z";

	export type EditorGridPlane = "xz" | "xy" | "yz";

	export interface EditorLayerDef {
		id: string;
		label: string;
		color: string;
		visible: boolean;
		locked: boolean;
	}

	export interface EditorGridConfig {
		enabled: boolean;
		presetId: string;
		spacing: number;
		size: number;
		plane: EditorGridPlane;
		snapEnabled: boolean;
		rotationSnapDeg: number;
		scaleSnap: number;
		opacity: number;
	}

	export interface EditorGridPreset {
		id: string;
		label: string;
		spacing: number;
		size: number;
	}

	export interface EditorCameraState {
		mode: EditorCameraMode;
		fixedOrigin: [number, number, number];
		showOriginGizmo: boolean;
		flySpeed: number;
	}

	export interface EditorTransformReadout {
		pos: [number, number, number];
		rotDeg: [number, number, number];
		size: [number, number, number];
		activeAxis: string | null;
		dragging: boolean;
	}
}
