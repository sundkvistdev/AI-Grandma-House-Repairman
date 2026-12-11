import * as THREE from "three";
import { EditorCoreTypes } from "./EditorCoreTypes";

export const HOUSE_GRID_PRESETS: EditorCoreTypes.EditorGridPreset[] = [
	{ id: "off", label: "Grid Off", spacing: 0.25, size: 32 },
	{ id: "fine_10cm", label: "Fine 0.10m (10cm)", spacing: 0.1, size: 24 },
	{ id: "quarter_25cm", label: "Detail 0.25m (25cm)", spacing: 0.25, size: 32 },
	{ id: "half_50cm", label: "Module 0.50m (50cm)", spacing: 0.5, size: 36 },
	{ id: "meter_1m", label: "Coarse 1.00m (1m)", spacing: 1.0, size: 40 },
];

export const PART_GRID_PRESETS: EditorCoreTypes.EditorGridPreset[] = [
	{ id: "off", label: "Grid Off", spacing: 0.01, size: 1.6 },
	{ id: "micro_5mm", label: "Micro 5mm (0.005m)", spacing: 0.005, size: 1.2 },
	{ id: "fine_1cm", label: "Fine 1cm (0.01m)", spacing: 0.01, size: 1.6 },
	{ id: "detail_25mm", label: "Detail 2.5cm (0.025m)", spacing: 0.025, size: 2.0 },
	{ id: "coarse_10cm", label: "Coarse 10cm (0.10m)", spacing: 0.1, size: 2.4 },
];

export const EditorGridHelper = {
	createDefaultHouseGridConfig(): EditorCoreTypes.EditorGridConfig {
		return {
			enabled: true,
			presetId: "quarter_25cm",
			spacing: 0.25,
			size: 32,
			plane: "xz",
			snapEnabled: false,
			rotationSnapDeg: 15,
			scaleSnap: 0.1,
			opacity: 0.55,
		};
	},

	createDefaultPartGridConfig(): EditorCoreTypes.EditorGridConfig {
		return {
			enabled: true,
			presetId: "fine_1cm",
			spacing: 0.01,
			size: 1.6,
			plane: "xy",
			snapEnabled: false,
			rotationSnapDeg: 15,
			scaleSnap: 0.01,
			opacity: 0.55,
		};
	},

	buildGridObject(config: EditorCoreTypes.EditorGridConfig, yOffset = -0.055): THREE.Group {
		const group = new THREE.Group();
		if (!config.enabled || config.spacing <= 0) {
			group.visible = false;
			return group;
		}

		const safeSpacing = Math.max(0.005, config.spacing);
		const divisions = Math.min(200, Math.max(4, Math.round(config.size / safeSpacing)));
		const actualSize = divisions * safeSpacing;

		const grid = new THREE.GridHelper(actualSize, divisions, 0x38bdf8, 0x243040);
		const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
		for (const m of mats) {
			m.transparent = true;
			m.opacity = config.opacity;
		}

		if (config.plane === "xy") {
			grid.rotation.x = Math.PI / 2;
		} else if (config.plane === "yz") {
			grid.rotation.z = Math.PI / 2;
		} else {
			grid.position.y = yOffset;
		}
		group.add(grid);

		// Subtle major axis lines (X red, Z blue, Y green)
		const half = actualSize * 0.5;
		const axisMatX = new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.55 });
		const axisMatY = new THREE.LineBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.55 });
		const axisMatZ = new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.55 });

		if (config.plane === "xz") {
			const gX = new THREE.BufferGeometry().setFromPoints([
				new THREE.Vector3(-half, yOffset + 0.002, 0),
				new THREE.Vector3(half, yOffset + 0.002, 0),
			]);
			const gZ = new THREE.BufferGeometry().setFromPoints([
				new THREE.Vector3(0, yOffset + 0.002, -half),
				new THREE.Vector3(0, yOffset + 0.002, half),
			]);
			group.add(new THREE.Line(gX, axisMatX), new THREE.Line(gZ, axisMatZ));
		} else if (config.plane === "xy") {
			const gX = new THREE.BufferGeometry().setFromPoints([
				new THREE.Vector3(-half, 0, 0.002),
				new THREE.Vector3(half, 0, 0.002),
			]);
			const gY = new THREE.BufferGeometry().setFromPoints([
				new THREE.Vector3(0, -half, 0.002),
				new THREE.Vector3(0, half, 0.002),
			]);
			group.add(new THREE.Line(gX, axisMatX), new THREE.Line(gY, axisMatY));
		} else {
			const gY = new THREE.BufferGeometry().setFromPoints([
				new THREE.Vector3(0.002, -half, 0),
				new THREE.Vector3(0.002, half, 0),
			]);
			const gZ = new THREE.BufferGeometry().setFromPoints([
				new THREE.Vector3(0.002, 0, -half),
				new THREE.Vector3(0.002, 0, half),
			]);
			group.add(new THREE.Line(gY, axisMatY), new THREE.Line(gZ, axisMatZ));
		}

		return group;
	},

	createPivotGizmo(scale = 0.35): THREE.Group {
		const root = new THREE.Group();
		const ringGeo = new THREE.RingGeometry(scale * 0.55, scale * 0.68, 28);
		const ringMat = new THREE.MeshBasicMaterial({
			color: 0xf59e0b,
			side: THREE.DoubleSide,
			transparent: true,
			opacity: 0.85,
			depthTest: false,
		});
		const ringXZ = new THREE.Mesh(ringGeo, ringMat);
		ringXZ.rotation.x = -Math.PI / 2;
		ringXZ.renderOrder = 900;
		root.add(ringXZ);

		const ringXY = new THREE.Mesh(ringGeo, ringMat);
		ringXY.renderOrder = 900;
		root.add(ringXY);

		const arm = scale;
		const makeAxis = (to: THREE.Vector3, color: number) => {
			const g = new THREE.BufferGeometry().setFromPoints([to.clone().negate(), to]);
			const line = new THREE.Line(
				g,
				new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false }),
			);
			line.renderOrder = 901;
			return line;
		};
		root.add(
			makeAxis(new THREE.Vector3(arm, 0, 0), 0xf87171),
			makeAxis(new THREE.Vector3(0, arm, 0), 0x4ade80),
			makeAxis(new THREE.Vector3(0, 0, arm), 0x60a5fa),
		);
		return root;
	},

	projectToScreenRect(
		worldPos: THREE.Vector3,
		camera: THREE.Camera,
		width: number,
		height: number,
	): { x: number; y: number; visible: boolean } {
		const ndc = worldPos.clone().project(camera);
		return {
			x: (ndc.x * 0.5 + 0.5) * width,
			y: (-ndc.y * 0.5 + 0.5) * height,
			visible: ndc.z >= -1 && ndc.z <= 1,
		};
	},
};
