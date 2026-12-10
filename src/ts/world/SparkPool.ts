import * as THREE from "three";

interface SparkParticle {
	active: boolean;
	age: number;
	lifetime: number;
	px: number;
	py: number;
	pz: number;
	vx: number;
	vy: number;
	vz: number;
	scale: number;
	isSmoke: boolean;
}

const MAX_PARTICLES = 120;

export class SparkPool {
	public readonly mesh: THREE.InstancedMesh;
	private readonly particles: SparkParticle[] = [];
	private cursor = 0;
	private readonly dummy = new THREE.Object3D();
	private readonly tmpColor = new THREE.Color();

	constructor() {
		const geo = new THREE.OctahedronGeometry(0.035, 0);
		const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
		this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
		this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		this.mesh.frustumCulled = false;

		for (let i = 0; i < MAX_PARTICLES; i++) {
			this.particles.push({
				active: false,
				age: 0,
				lifetime: 0.5,
				px: 0,
				py: -50,
				pz: 0,
				vx: 0,
				vy: 0,
				vz: 0,
				scale: 0,
				isSmoke: false,
			});
			this.dummy.position.set(0, -50, 0);
			this.dummy.scale.setScalar(0);
			this.dummy.updateMatrix();
			this.mesh.setMatrixAt(i, this.dummy.matrix);
			this.mesh.setColorAt(i, this.tmpColor.setHex(0xffb44c));
		}
		this.mesh.instanceMatrix.needsUpdate = true;
		if (this.mesh.instanceColor) {
			this.mesh.instanceColor.needsUpdate = true;
		}
	}

	public emitBurst(x: number, y: number, z: number, count: number, smoke = false): void {
		for (let i = 0; i < count; i++) {
			const p = this.particles[this.cursor];
			this.cursor = (this.cursor + 1) % MAX_PARTICLES;

			p.active = true;
			p.age = 0;
			p.lifetime = smoke ? 0.9 + Math.random() * 0.6 : 0.35 + Math.random() * 0.35;
			p.px = x + (Math.random() - 0.5) * 0.1;
			p.py = y + (Math.random() - 0.5) * 0.1;
			p.pz = z + (Math.random() - 0.5) * 0.1;
			p.vx = (Math.random() - 0.5) * (smoke ? 0.6 : 3.2);
			p.vy = smoke ? 0.6 + Math.random() * 0.9 : 0.8 + Math.random() * 2.8;
			p.vz = (Math.random() - 0.5) * (smoke ? 0.6 : 3.2);
			p.scale = smoke ? 1.8 : 0.8 + Math.random() * 0.8;
			p.isSmoke = smoke;
		}
	}

	public update(dt: number): void {
		let dirty = false;
		for (let i = 0; i < MAX_PARTICLES; i++) {
			const p = this.particles[i];
			if (!p.active) {
				continue;
			}
			dirty = true;
			p.age += dt;
			if (p.age >= p.lifetime) {
				p.active = false;
				this.dummy.position.set(0, -50, 0);
				this.dummy.scale.setScalar(0);
				this.dummy.updateMatrix();
				this.mesh.setMatrixAt(i, this.dummy.matrix);
				continue;
			}

			if (!p.isSmoke) {
				p.vy -= 9.5 * dt;
			}
			p.px += p.vx * dt;
			p.py += p.vy * dt;
			p.pz += p.vz * dt;

			const lifeT = p.age / p.lifetime;
			const s = p.scale * (1 - lifeT);
			this.dummy.position.set(p.px, p.py, p.pz);
			this.dummy.scale.setScalar(Math.max(0.01, s));
			this.dummy.rotation.set(p.age * 7, p.age * 5, 0);
			this.dummy.updateMatrix();
			this.mesh.setMatrixAt(i, this.dummy.matrix);

			if (p.isSmoke) {
				this.tmpColor.setHex(0x454952);
			} else {
				this.tmpColor.setHex(lifeT < 0.35 ? 0xfff3b8 : 0xff7b29);
			}
			this.mesh.setColorAt(i, this.tmpColor);
		}
		if (dirty) {
			this.mesh.instanceMatrix.needsUpdate = true;
			if (this.mesh.instanceColor) {
				this.mesh.instanceColor.needsUpdate = true;
			}
		}
	}

	public dispose(): void {
		this.mesh.geometry.dispose();
		(this.mesh.material as THREE.Material).dispose();
	}
}
