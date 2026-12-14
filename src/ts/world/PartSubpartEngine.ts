import * as THREE from "three";
import { PartCatalogLoaderTypes } from "../simulation/PartCatalogLoaderTypes";
import { PartSubpartUtils } from "../simulation/PartSubpartUtils";
import { RotationDegreesUtils } from "../simulation/RotationDegreesUtils";
import { HouseMaterialPalette } from "./HouseMaterials";
import { PartSubpartEngineTypes } from "./PartSubpartEngineTypes";

let cachedFlareTexture: THREE.CanvasTexture | null = null;

function getSharedFlareTexture(): THREE.CanvasTexture {
	if (cachedFlareTexture) return cachedFlareTexture;
	const canvas = document.createElement("canvas");
	canvas.width = 128;
	canvas.height = 128;
	const ctx = canvas.getContext("2d")!;

	// Soft atmospheric halo
	const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
	grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
	grad.addColorStop(0.18, "rgba(255, 240, 210, 0.72)");
	grad.addColorStop(0.45, "rgba(255, 210, 150, 0.22)");
	grad.addColorStop(1.0, "rgba(255, 190, 120, 0.0)");
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, 128, 128);

	// Subtle horizontal & diagonal star streaks
	ctx.strokeStyle = "rgba(255, 250, 235, 0.45)";
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(10, 64);
	ctx.lineTo(118, 64);
	ctx.moveTo(64, 22);
	ctx.lineTo(64, 106);
	ctx.stroke();

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	cachedFlareTexture = tex;
	return tex;
}

function resolveColorMaterial(
	matKeyOrColor: string | undefined,
	palette: HouseMaterialPalette,
	roughness = 0.45,
	metalness = 0.08,
): THREE.Material {
	if (!matKeyOrColor) {
		return palette.plasticCheap;
	}
	if (matKeyOrColor.startsWith("#")) {
		return new THREE.MeshStandardMaterial({
			color: matKeyOrColor,
			roughness,
			metalness,
		});
	}
	const rec = palette as unknown as Record<string, THREE.Material | undefined>;
	return rec[matKeyOrColor] ?? palette.plasticCheap;
}

export const PartSubpartEngine = {
	getSharedFlareTexture,

	buildSubpartTree(
		subparts: PartCatalogLoaderTypes.PartSubpartNode[] | undefined,
		rootGroup: THREE.Group,
		coverGroup: THREE.Group,
		palette: HouseMaterialPalette,
		allowLights: boolean,
		collectMeshes: THREE.Mesh[],
	): PartSubpartEngineTypes.SubpartRuntimeHandle[] {
		const handles: PartSubpartEngineTypes.SubpartRuntimeHandle[] = [];
		if (!subparts || subparts.length === 0) {
			return handles;
		}

		const buildNode = (
			node: PartCatalogLoaderTypes.PartSubpartNode,
			parent: THREE.Object3D,
			pathIndices: number[],
		) => {
			const subPath = pathIndices.join(".");
			const nodeGroup = new THREE.Group();
			nodeGroup.userData.partSubPath = subPath;
			if (pathIndices.length === 1) {
				nodeGroup.userData.partSubIndex = pathIndices[0];
			}
			if (node.id) {
				nodeGroup.userData.routineTargetId = node.id;
			}
			if (node.pos) {
				nodeGroup.position.set(node.pos[0], node.pos[1], node.pos[2]);
			}
			const [rx, ry, rz] = RotationDegreesUtils.resolveEulerRadians(node.rotDeg, node.rot);
			if (rx !== 0 || ry !== 0 || rz !== 0) {
				nodeGroup.rotation.set(rx, ry, rz);
			}
			if (node.scale) {
				nodeGroup.scale.set(node.scale[0], node.scale[1], node.scale[2]);
			}

			const args = node.templateArgs ?? {};
			if (node.interactable?.enabled || node.template === "interactable") {
				nodeGroup.userData.interactable = true;
				nodeGroup.userData.interactLabel =
					node.interactable?.label ??
					(typeof args.interactLabel === "string" ? args.interactLabel : node.label) ??
					"";
				nodeGroup.userData.outlineColor =
					node.interactable?.outlineColor ??
					(typeof args.outlineColor === "string" ? args.outlineColor : "#ffffff");
				nodeGroup.userData.routineId =
					node.interactable?.routineId ??
					(typeof args.routineId === "string" ? args.routineId : undefined);
			}

			// Decide attachment container at top level
			const targetParent = parent === rootGroup && node.role === "cover" ? coverGroup : parent;
			targetParent.add(nodeGroup);

			const tagSubMesh = (m: THREE.Mesh) => {
				m.userData.partSubPath = subPath;
				if (pathIndices.length === 1) {
					m.userData.partSubIndex = pathIndices[0];
				}
				if (node.id) {
					m.userData.routineTargetId = node.id;
				}
				if (nodeGroup.userData.interactable) {
					m.userData.interactable = true;
					m.userData.interactLabel = nodeGroup.userData.interactLabel;
					m.userData.outlineColor = nodeGroup.userData.outlineColor;
					m.userData.routineId = nodeGroup.userData.routineId;
				}
				collectMeshes.push(m);
			};

			if (node.template === "empty") {
				const proxyPivot = new THREE.Mesh(
					new THREE.OctahedronGeometry(0.022, 0),
					new THREE.MeshBasicMaterial({
						color: 0x22d3ee,
						wireframe: true,
						transparent: true,
						opacity: 0.72,
					}),
				);
				proxyPivot.userData.isEditorOnlyProxy = true;
				proxyPivot.visible = false;
				nodeGroup.add(proxyPivot);
				tagSubMesh(proxyPivot);
			} else if (node.template === "collider") {
				const size = args.size ?? [0.22, 0.22, 0.14];
				const proxyCol = new THREE.Mesh(
					new THREE.BoxGeometry(size[0], size[1], size[2]),
					new THREE.MeshBasicMaterial({
						color: 0x34d399,
						wireframe: true,
						transparent: true,
						opacity: 0.65,
					}),
				);
				proxyCol.userData.isEditorOnlyProxy = true;
				proxyCol.visible = false;
				nodeGroup.add(proxyCol);
				tagSubMesh(proxyCol);
			} else if (node.template === "interactable") {
				const size = args.size ?? [0.18, 0.18, 0.12];
				const proxyInteract = new THREE.Mesh(
					new THREE.BoxGeometry(size[0], size[1], size[2]),
					new THREE.MeshBasicMaterial({
						color: new THREE.Color(
							typeof args.outlineColor === "string" ? args.outlineColor : "#ffffff",
						),
						wireframe: true,
						transparent: true,
						opacity: 0.78,
					}),
				);
				proxyInteract.userData.isEditorOnlyProxy = true;
				proxyInteract.visible = false;
				nodeGroup.add(proxyInteract);
				tagSubMesh(proxyInteract);
			} else if (node.template === "rocker_switch") {
				const size = args.size ?? [0.056, 0.068, 0.022];
				const mat = resolveColorMaterial(
					args.color ?? args.material ?? "#ebe6dc",
					palette,
					args.roughness ?? 0.42,
					args.metalness ?? 0.06,
				);
				const bezelMat = resolveColorMaterial(args.bezelColor ?? "#252932", palette, 0.55, 0.12);
				const bezel = new THREE.Mesh(
					new THREE.BoxGeometry(size[0] * 1.14, size[1] * 1.14, Math.max(0.006, size[2] * 0.45)),
					bezelMat,
				);
				bezel.position.z = -size[2] * 0.28;
				nodeGroup.add(bezel);
				tagSubMesh(bezel);

				const paddle = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
				nodeGroup.add(paddle);
				tagSubMesh(paddle);

				handles.push({
					kind: "rocker_switch",
					pivot: paddle,
					rockerIndex: args.rockerIndex === 1 ? 1 : 0,
					flipAxis: args.flipAxis ?? "x",
					maxAngleRad: args.maxAngleRad ?? 0.24,
					signalBindingOut: node.signalBindingOut ?? "is_on",
				});
			} else if (node.template === "indicator_bulb") {
				const radius = args.radius ?? 0.012;
				const bezelMat = resolveColorMaterial(args.bezelColor ?? "steelBrushed", palette, 0.35, 0.7);
				const bezel = new THREE.Mesh(
					new THREE.CylinderGeometry(radius * 1.25, radius * 1.35, 0.008, 14),
					bezelMat,
				);
				bezel.rotation.x = Math.PI / 2;
				nodeGroup.add(bezel);
				tagSubMesh(bezel);

				const offCol = new THREE.Color(args.offColor ?? "#3a221d");
				const onCol = new THREE.Color(args.onColor ?? "#ff5924");
				const lensMat = new THREE.MeshStandardMaterial({
					color: offCol.clone(),
					emissive: 0x000000,
					emissiveIntensity: 0,
					roughness: 0.25,
					metalness: 0.05,
				});
				const lens = new THREE.Mesh(
					new THREE.SphereGeometry(radius, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
					lensMat,
				);
				lens.rotation.x = Math.PI / 2;
				lens.position.z = 0.003;
				nodeGroup.add(lens);
				tagSubMesh(lens);

				handles.push({
					kind: "indicator_bulb",
					lensMat,
					offColor: offCol,
					onColor: onCol,
					emissiveIntensity: args.emissiveIntensity ?? 2.0,
					thresholdV: args.thresholdV ?? 25,
					signalBindingIn: node.signalBindingIn ?? "is_on",
				});
			} else if (node.template === "housing_panel") {
				const size = args.size ?? [0.14, 0.14, 0.02];
				const mat = resolveColorMaterial(
					args.color ?? args.material ?? "plasticCheap",
					palette,
					args.roughness ?? 0.55,
					args.metalness ?? 0.1,
				);
				let panelGeo: THREE.BufferGeometry;
				if (args.shape === "cylinder") {
					const r = args.radius ?? size[0] * 0.5;
					const h = args.height ?? size[2];
					panelGeo = new THREE.CylinderGeometry(r, r, h, 20);
				} else if (args.shape === "dome") {
					const r = args.radius ?? size[0] * 0.5;
					panelGeo = new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
				} else {
					panelGeo = new THREE.BoxGeometry(size[0], size[1], size[2]);
				}
				const panel = new THREE.Mesh(panelGeo, mat);
				if (args.shape === "cylinder" || args.shape === "dome") {
					panel.rotation.x = Math.PI / 2;
				}
				nodeGroup.add(panel);
				tagSubMesh(panel);
			} else if (node.template === "terminal_block") {
				const mat = resolveColorMaterial(args.color ?? args.material ?? "#1c2028", palette, 0.6, 0.05);
				const size = args.size ?? [0.06, 0.026, 0.022];
				const block = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
				nodeGroup.add(block);
				tagSubMesh(block);
			} else if (node.template === "light_source") {
				const lightType: PartCatalogLoaderTypes.LightEmitterKind =
					(args.lightType as PartCatalogLoaderTypes.LightEmitterKind) ?? "point";
				const baseColor = new THREE.Color(args.color && !args.color.startsWith("$") ? args.color : "#ffcb80");
				const baseIntensity = typeof args.intensity === "number" ? args.intensity : 14.5;
				const distance = typeof args.distance === "number" ? args.distance : 14;
				const decay = typeof args.decay === "number" ? args.decay : 2;
				const angle = typeof args.angle === "number" ? args.angle : Math.PI / 4;
				const penumbra = typeof args.penumbra === "number" ? args.penumbra : 0.45;
				const ratedVoltage = typeof args.ratedVoltage === "number" ? args.ratedVoltage : 230;
				const dimThresholdV = typeof args.dimThresholdV === "number" ? args.dimThresholdV : 25;
				const watts = typeof args.watts === "number" ? args.watts : 40;
				const castShadowRequested = args.castShadow !== false;
				const flareEnabledRequested = args.flareEnabled !== false;
				const flareSize = typeof args.flareSize === "number" ? args.flareSize : 0.42;

				let light: THREE.PointLight | THREE.SpotLight | THREE.DirectionalLight;
				if (lightType === "spot") {
					const spot = new THREE.SpotLight(baseColor, 0, distance, angle, penumbra, decay);
					const tgt = args.targetOffset ?? [0, 0, 2.5];
					spot.target.position.set(tgt[0], tgt[1], tgt[2]);
					nodeGroup.add(spot.target);
					spot.shadow.mapSize.set(1024, 1024);
					spot.shadow.bias = -0.0005;
					light = spot;
				} else if (lightType === "directional") {
					const dir = new THREE.DirectionalLight(baseColor, 0);
					const tgt = args.targetOffset ?? [0, -1, 1.5];
					dir.target.position.set(tgt[0], tgt[1], tgt[2]);
					nodeGroup.add(dir.target);
					dir.shadow.mapSize.set(1024, 1024);
					dir.shadow.bias = -0.0005;
					light = dir;
				} else {
					const pt = new THREE.PointLight(baseColor, 0, distance, decay);
					pt.shadow.mapSize.set(1024, 1024);
					pt.shadow.bias = -0.0005;
					pt.shadow.normalBias = 0.028;
					pt.shadow.camera.near = 0.15;
					pt.shadow.camera.far = Math.max(4, distance);
					light = pt;
				}

				if (allowLights) {
					nodeGroup.add(light);
				}

				// Tiny pickable handle mesh for Part Studio (invisible in gameplay since light radius pick is unneeded)
				const proxyBulb = new THREE.Mesh(
					new THREE.SphereGeometry(0.018, 10, 8),
					new THREE.MeshBasicMaterial({
						color: baseColor,
						wireframe: true,
						transparent: true,
						opacity: 0.45,
					}),
				);
				proxyBulb.userData.isEditorOnlyProxy = true;
				proxyBulb.visible = false;
				nodeGroup.add(proxyBulb);
				tagSubMesh(proxyBulb);

				let flareSprite: THREE.Sprite | null = null;
				if (flareEnabledRequested) {
					const flareMat = new THREE.SpriteMaterial({
						map: getSharedFlareTexture(),
						color: new THREE.Color(args.flareColor ?? baseColor),
						transparent: true,
						opacity: 0,
						blending: THREE.AdditiveBlending,
						depthWrite: false,
						depthTest: true,
					});
					flareSprite = new THREE.Sprite(flareMat);
					flareSprite.scale.set(flareSize, flareSize, 1);
					flareSprite.visible = false;
					nodeGroup.add(flareSprite);
				}

				handles.push({
					kind: "light_source",
					lightType,
					light,
					flareSprite,
					baseColor,
					useInstalledBulb: Boolean(args.useInstalledBulb),
					ratedVoltage,
					dimThresholdV,
					baseIntensity,
					watts,
					castShadowRequested,
					flareEnabledRequested,
					flareSize,
					signalBindingIn: node.signalBindingIn ?? "voltage",
					worldPosition: new THREE.Vector3(),
				});
			}

			if (node.children && node.children.length > 0) {
				node.children.forEach((child, cIdx) => {
					buildNode(child, nodeGroup, [...pathIndices, cIdx]);
				});
			}
		};

		subparts.forEach((rootNode, rIdx) => {
			buildNode(rootNode, rootGroup, [rIdx]);
		});
		return handles;
	},

	syncSubparts(
		handles: PartSubpartEngineTypes.SubpartRuntimeHandle[],
		bus: PartSubpartEngineTypes.FixtureSignalBus,
		options: {
			allowShadowCast: boolean;
			allowLightEmission: boolean;
			shadowMapSize: number;
			flaresEnabled: boolean;
			flareIntensity: number;
			exploded: boolean;
		},
	): void {
		if (handles.length === 0) return;

		// Pass 1: Process signal outputs from interactive rockers
		for (const h of handles) {
			if (h.kind !== "rocker_switch") continue;
			const active = h.rockerIndex === 1 ? bus.right_rocker : bus.left_rocker;
			bus[h.signalBindingOut] = active;
			const angle = active ? -h.maxAngleRad : h.maxAngleRad;
			if (h.flipAxis === "y") {
				h.pivot.rotation.y = angle;
			} else if (h.flipAxis === "z") {
				h.pivot.rotation.z = angle;
			} else {
				h.pivot.rotation.x = angle;
			}
		}

		// Pass 2: Process indicators and light emitters driven by the signal bus
		for (const h of handles) {
			if (h.kind === "indicator_bulb") {
				const rawVal = bus[h.signalBindingIn];
				let activeRatio = 0;
				if (!options.exploded) {
					if (typeof rawVal === "boolean") {
						activeRatio = rawVal ? 1 : 0;
					} else if (typeof rawVal === "number") {
						activeRatio = rawVal >= h.thresholdV ? Math.min(1.2, rawVal / 230) : 0;
					}
				}
				if (activeRatio > 0.02) {
					h.lensMat.color.copy(h.onColor);
					h.lensMat.emissive.copy(h.onColor);
					h.lensMat.emissiveIntensity = h.emissiveIntensity * activeRatio;
				} else {
					h.lensMat.color.copy(h.offColor);
					h.lensMat.emissive.setHex(0x000000);
					h.lensMat.emissiveIntensity = 0;
				}
			} else if (h.kind === "light_source") {
				let outputFactor = 0;
				if (!options.exploded) {
					if (h.useInstalledBulb) {
						outputFactor = bus.bulb_brightness;
						if (bus.bulb_color) {
							h.baseColor.set(bus.bulb_color);
						}
					} else {
						const sig = bus[h.signalBindingIn];
						outputFactor = PartSubpartUtils.computeSignalDimFactor(
							sig,
							h.ratedVoltage,
							h.dimThresholdV,
						);
					}
				}

				const wattScale = h.useInstalledBulb
					? Math.sqrt(Math.max(5, bus.bulb_watts) / 60)
					: Math.sqrt(Math.max(5, h.watts) / 60);
				const effectiveWattScale = Math.min(2.1, Math.max(0.4, wattScale));

				h.light.color.copy(h.baseColor);
				if (options.allowLightEmission && outputFactor > 0.02) {
					h.light.intensity = outputFactor * h.baseIntensity * effectiveWattScale;
					const canShadow = options.allowShadowCast && h.castShadowRequested;
					if (h.light.castShadow !== canShadow) {
						h.light.castShadow = canShadow;
					}
					if (canShadow && h.light.shadow.mapSize.x !== options.shadowMapSize) {
						h.light.shadow.mapSize.set(options.shadowMapSize, options.shadowMapSize);
						h.light.shadow.map?.dispose();
						h.light.shadow.map = null;
					}
				} else {
					h.light.intensity = 0;
					h.light.castShadow = false;
				}

				if (h.flareSprite) {
					const showFlare =
						options.flaresEnabled && h.flareEnabledRequested && outputFactor > 0.05 && !options.exploded;
					h.flareSprite.visible = showFlare;
					if (showFlare) {
						const mat = h.flareSprite.material as THREE.SpriteMaterial;
						mat.color.copy(h.baseColor);
						mat.opacity = Math.min(0.85, outputFactor * options.flareIntensity * 0.95);
						const scale = h.flareSize * (0.6 + 0.55 * Math.min(1.4, outputFactor));
						h.flareSprite.scale.set(scale, scale, 1);
					}
				}
			}
		}
	},
};
