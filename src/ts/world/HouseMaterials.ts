import * as THREE from "three";

export interface HouseMaterialPalette {
	woodFloor: THREE.MeshStandardMaterial;
	stairOak: THREE.MeshStandardMaterial;
	tileKitchen: THREE.MeshStandardMaterial;
	tileBath: THREE.MeshStandardMaterial;
	tileBathWall: THREE.MeshStandardMaterial;
	concreteBasement: THREE.MeshStandardMaterial;
	concreteWall: THREE.MeshStandardMaterial;
	wallpaperWarm: THREE.MeshStandardMaterial;
	wallpaperHall: THREE.MeshStandardMaterial;
	plasterCeiling: THREE.MeshStandardMaterial;
	trimWood: THREE.MeshStandardMaterial;
	exteriorSiding: THREE.MeshStandardMaterial;
	nightLawn: THREE.MeshStandardMaterial;
	rugFabric: THREE.MeshStandardMaterial;
	bedQuilt: THREE.MeshStandardMaterial;
	bedLinen: THREE.MeshStandardMaterial;
	windowGlass: THREE.MeshPhysicalMaterial;
	plasticCheap: THREE.MeshStandardMaterial;
	brassPolished: THREE.MeshPhysicalMaterial;
	goldExquisite: THREE.MeshPhysicalMaterial;
	ironRustic: THREE.MeshStandardMaterial;
	copperTerminal: THREE.MeshStandardMaterial;
	steelBrushed: THREE.MeshStandardMaterial;
	frostedDome: THREE.MeshPhysicalMaterial;
	charredSoot: THREE.MeshStandardMaterial;
	flashlightCookie: THREE.CanvasTexture;
	disposables: Array<{ dispose: () => void }>;
}

function makeWoodPlankTexture(baseHex: string, grainHex: string, maxAnisotropy: number): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = baseHex;
	ctx.fillRect(0, 0, 256, 256);

	const plankH = 32;
	for (let row = 0; row < 8; row++) {
		const y = row * plankH;
		ctx.fillStyle = row % 2 === 0 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.03)";
		ctx.fillRect(0, y, 256, plankH);

		ctx.strokeStyle = grainHex;
		ctx.lineWidth = 1;
		for (let g = 0; g < 6; g++) {
			ctx.beginPath();
			const gy = y + 4 + g * 4.5;
			ctx.moveTo(0, gy);
			ctx.bezierCurveTo(80, gy + (g % 2 === 0 ? 2 : -2), 170, gy - 1.5, 256, gy);
			ctx.stroke();
		}

		ctx.fillStyle = "rgba(18, 12, 8, 0.55)";
		ctx.fillRect(0, y, 256, 2);
		const seamX = ((row * 97) % 200) + 28;
		ctx.fillRect(seamX, y, 2, plankH);
	}

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.wrapS = THREE.RepeatWrapping;
	tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(3.5, 3.5);
	tex.anisotropy = maxAnisotropy;
	return tex;
}

function makeTileTexture(baseA: string, baseB: string, grout: string, maxAnisotropy: number): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext("2d")!;
	const step = 64;
	for (let y = 0; y < 4; y++) {
		for (let x = 0; x < 4; x++) {
			ctx.fillStyle = (x + y) % 2 === 0 ? baseA : baseB;
			ctx.fillRect(x * step, y * step, step, step);
		}
	}
	ctx.strokeStyle = grout;
	ctx.lineWidth = 3;
	for (let i = 0; i <= 4; i++) {
		ctx.beginPath();
		ctx.moveTo(i * step, 0);
		ctx.lineTo(i * step, 256);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(0, i * step);
		ctx.lineTo(256, i * step);
		ctx.stroke();
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.wrapS = THREE.RepeatWrapping;
	tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(3, 3);
	tex.anisotropy = maxAnisotropy;
	return tex;
}

function makeConcreteTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = baseHex;
	ctx.fillRect(0, 0, 256, 256);

	for (let i = 0; i < 650; i++) {
		const x = (i * 73) % 256;
		const y = (i * 139) % 256;
		ctx.fillStyle = i % 2 === 0 ? "rgba(0,0,0,0.09)" : "rgba(255,255,255,0.04)";
		ctx.fillRect(x, y, 3, 3);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.wrapS = THREE.RepeatWrapping;
	tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(3, 3);
	tex.anisotropy = maxAnisotropy;
	return tex;
}

function makeWallpaperTexture(baseHex: string, stripeHex: string, maxAnisotropy: number): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = baseHex;
	ctx.fillRect(0, 0, 256, 256);

	ctx.fillStyle = stripeHex;
	for (let x = 0; x < 256; x += 32) {
		ctx.fillRect(x, 0, 12, 256);
	}
	ctx.fillStyle = "rgba(255, 245, 220, 0.05)";
	for (let y = 16; y < 256; y += 32) {
		for (let x = 16; x < 256; x += 32) {
			ctx.beginPath();
			ctx.arc(x, y, 3, 0, Math.PI * 2);
			ctx.fill();
		}
	}

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.wrapS = THREE.RepeatWrapping;
	tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(3, 1.5);
	tex.anisotropy = maxAnisotropy;
	return tex;
}

function makeRugTexture(maxAnisotropy: number): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = "#5c2521";
	ctx.fillRect(0, 0, 256, 256);

	ctx.strokeStyle = "#b58b4a";
	ctx.lineWidth = 10;
	ctx.strokeRect(18, 18, 220, 220);

	ctx.strokeStyle = "#2b3b42";
	ctx.lineWidth = 4;
	ctx.strokeRect(34, 34, 188, 188);

	ctx.fillStyle = "#916b35";
	ctx.beginPath();
	ctx.arc(128, 128, 36, 0, Math.PI * 2);
	ctx.fill();

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.anisotropy = maxAnisotropy;
	return tex;
}

function makeFlashlightCookieTexture(): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = "#000000";
	ctx.fillRect(0, 0, 256, 256);

	// Outer incandescent spill ring + filament hotspot + parabolic reflector rings
	const outer = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
	outer.addColorStop(0.0, "#ffffff");
	outer.addColorStop(0.24, "#fff2cf");
	outer.addColorStop(0.42, "#ffd18c");
	outer.addColorStop(0.55, "#593e22");
	outer.addColorStop(0.7, "#b5844c");
	outer.addColorStop(0.84, "#382614");
	outer.addColorStop(1.0, "#000000");
	ctx.fillStyle = outer;
	ctx.fillRect(0, 0, 256, 256);

	// Subtle filament shadow notch & uneven vintage bulb reflector caustics
	ctx.strokeStyle = "rgba(40, 22, 10, 0.28)";
	ctx.lineWidth = 6;
	ctx.beginPath();
	ctx.arc(128, 128, 62, 0.3, 1.8);
	ctx.stroke();

	ctx.strokeStyle = "rgba(255, 240, 200, 0.25)";
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.arc(128, 128, 86, 2.2, 4.9);
	ctx.stroke();

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

export const HouseMaterials = {
	create(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean): HouseMaterialPalette {
		const maxAniso = renderer.capabilities.getMaxAnisotropy();
		const woodTex = makeWoodPlankTexture("#68472e", "rgba(38, 22, 12, 0.35)", maxAniso);
		const stairTex = makeWoodPlankTexture("#785235", "rgba(32, 18, 10, 0.38)", maxAniso);
		const kitchenTileTex = makeTileTexture("#8a7e6e", "#766a5c", "#3a352f", maxAniso);
		const bathTileTex = makeTileTexture("#8fb0ba", "#d9e3e6", "#455861", maxAniso);
		const concreteTex = makeConcreteTexture("#4a4d52", maxAniso);
		const wallTexA = makeWallpaperTexture("#4d4942", "rgba(0,0,0,0.08)", maxAniso);
		const wallTexB = makeWallpaperTexture("#3d4649", "rgba(255,255,255,0.04)", maxAniso);
		const rugTex = makeRugTexture(maxAniso);
		const flashlightCookie = makeFlashlightCookieTexture();

		const woodFloor = new THREE.MeshStandardMaterial({
			color: 0xffffff,
			map: woodTex,
			roughness: 0.72,
			metalness: 0.04,
		});
		const stairOak = new THREE.MeshStandardMaterial({
			color: 0xffffff,
			map: stairTex,
			roughness: 0.65,
			metalness: 0.05,
		});
		const tileKitchen = new THREE.MeshStandardMaterial({
			color: 0xffffff,
			map: kitchenTileTex,
			roughness: 0.45,
			metalness: 0.05,
		});
		const tileBath = new THREE.MeshStandardMaterial({
			color: 0xffffff,
			map: bathTileTex,
			roughness: 0.32,
			metalness: 0.08,
		});
		const tileBathWall = new THREE.MeshStandardMaterial({
			color: 0xc2d5db,
			roughness: 0.38,
			metalness: 0.05,
		});
		const concreteBasement = new THREE.MeshStandardMaterial({
			color: 0xffffff,
			map: concreteTex,
			roughness: 0.92,
			metalness: 0.02,
		});
		const concreteWall = new THREE.MeshStandardMaterial({
			color: 0x575b61,
			map: concreteTex,
			roughness: 0.94,
			metalness: 0.02,
		});
		const wallpaperWarm = new THREE.MeshStandardMaterial({
			color: 0xffffff,
			map: wallTexA,
			roughness: 0.88,
			metalness: 0.02,
		});
		const wallpaperHall = new THREE.MeshStandardMaterial({
			color: 0xffffff,
			map: wallTexB,
			roughness: 0.86,
			metalness: 0.02,
		});
		const plasterCeiling = new THREE.MeshStandardMaterial({
			color: 0xd8d3c9,
			roughness: 0.92,
			metalness: 0.0,
		});
		const trimWood = new THREE.MeshStandardMaterial({
			color: 0x3b281c,
			roughness: 0.56,
			metalness: 0.06,
		});
		const exteriorSiding = new THREE.MeshStandardMaterial({
			color: 0x2c343d,
			roughness: 0.85,
			metalness: 0.05,
		});
		const nightLawn = new THREE.MeshStandardMaterial({
			color: 0x1a261f,
			roughness: 0.95,
			metalness: 0.0,
		});
		const rugFabric = new THREE.MeshStandardMaterial({
			color: 0xffffff,
			map: rugTex,
			roughness: 0.94,
			metalness: 0.0,
		});
		const bedQuilt = new THREE.MeshStandardMaterial({
			color: 0x6f3941,
			roughness: 0.88,
			metalness: 0.02,
		});
		const bedLinen = new THREE.MeshStandardMaterial({
			color: 0xe6dfd3,
			roughness: 0.85,
			metalness: 0.0,
		});
		const windowGlass = new THREE.MeshPhysicalMaterial({
			color: 0xa6c4de,
			roughness: 0.12,
			metalness: 0.05,
			transparent: true,
			opacity: isSoftwareGl ? 0.35 : 0.45,
			depthWrite: false,
		});
		const plasticCheap = new THREE.MeshStandardMaterial({
			color: 0xe5dfd1,
			roughness: 0.55,
			metalness: 0.04,
		});
		const brassPolished = new THREE.MeshPhysicalMaterial({
			color: 0xd8ad4f,
			roughness: 0.2,
			metalness: 0.92,
			anisotropy: 0.75,
		});
		const goldExquisite = new THREE.MeshPhysicalMaterial({
			color: 0xf7ca48,
			roughness: 0.14,
			metalness: 0.96,
			anisotropy: 0.85,
			clearcoat: 0.7,
		});
		const ironRustic = new THREE.MeshStandardMaterial({
			color: 0x2f3338,
			roughness: 0.68,
			metalness: 0.78,
		});
		const copperTerminal = new THREE.MeshStandardMaterial({
			color: 0xc97343,
			roughness: 0.28,
			metalness: 0.9,
		});
		const steelBrushed = new THREE.MeshStandardMaterial({
			color: 0x7e8792,
			roughness: 0.35,
			metalness: 0.85,
		});
		const frostedDome = new THREE.MeshPhysicalMaterial({
			color: 0xf6efe2,
			roughness: 0.32,
			metalness: 0.0,
			transparent: true,
			opacity: isSoftwareGl ? 0.58 : 0.72,
			depthWrite: false,
		});
		const charredSoot = new THREE.MeshStandardMaterial({
			color: 0x161414,
			roughness: 0.96,
			metalness: 0.05,
		});

		const disposables: Array<{ dispose: () => void }> = [
			woodTex,
			stairTex,
			kitchenTileTex,
			bathTileTex,
			concreteTex,
			wallTexA,
			wallTexB,
			rugTex,
			flashlightCookie,
			woodFloor,
			stairOak,
			tileKitchen,
			tileBath,
			tileBathWall,
			concreteBasement,
			concreteWall,
			wallpaperWarm,
			wallpaperHall,
			plasterCeiling,
			trimWood,
			exteriorSiding,
			nightLawn,
			rugFabric,
			bedQuilt,
			bedLinen,
			windowGlass,
			plasticCheap,
			brassPolished,
			goldExquisite,
			ironRustic,
			copperTerminal,
			steelBrushed,
			frostedDome,
			charredSoot,
		];

		return {
			woodFloor,
			stairOak,
			tileKitchen,
			tileBath,
			tileBathWall,
			concreteBasement,
			concreteWall,
			wallpaperWarm,
			wallpaperHall,
			plasterCeiling,
			trimWood,
			exteriorSiding,
			nightLawn,
			rugFabric,
			bedQuilt,
			bedLinen,
			windowGlass,
			plasticCheap,
			brassPolished,
			goldExquisite,
			ironRustic,
			copperTerminal,
			steelBrushed,
			frostedDome,
			charredSoot,
			flashlightCookie,
			disposables,
		};
	},
};
