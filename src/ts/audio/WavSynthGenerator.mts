import fs from "node:fs";
import path from "node:path";

const SAMPLE_RATE = 44100;

function writeWavFile(filePath: string, samples: Float32Array): void {
	const numSamples = samples.length;
	const buffer = Buffer.alloc(44 + numSamples * 2);

	buffer.write("RIFF", 0);
	buffer.writeUInt32LE(36 + numSamples * 2, 4);
	buffer.write("WAVE", 8);
	buffer.write("fmt ", 12);
	buffer.writeUInt32LE(16, 16); // PCM subchunk size
	buffer.writeUInt16LE(1, 20); // Linear PCM
	buffer.writeUInt16LE(1, 22); // Mono
	buffer.writeUInt32LE(SAMPLE_RATE, 24);
	buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
	buffer.writeUInt16LE(2, 32);
	buffer.writeUInt16LE(16, 34);
	buffer.write("data", 36);
	buffer.writeUInt32LE(numSamples * 2, 40);

	for (let i = 0; i < numSamples; i++) {
		const clamped = Math.max(-1, Math.min(1, samples[i]));
		buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
	}

	fs.writeFileSync(filePath, buffer);
}

function makeSeededRand(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (s * 1664525 + 1013904223) >>> 0;
		return s / 0xffffffff;
	};
}

function synthSwitchClick(on: boolean, rand: () => number): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.09);
	const out = new Float32Array(len);
	const baseF = on ? 1420 : 1080;
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		const env1 = Math.exp(-t * 95);
		const snap = Math.sin(2 * Math.PI * (baseF + 600 * Math.exp(-t * 140)) * t) * 0.55;
		const spring = Math.sin(2 * Math.PI * (on ? 410 : 320) * t) * Math.exp(-t * 55) * 0.35;
		const noise = (rand() * 2 - 1) * Math.exp(-t * 180) * 0.35;
		out[i] = (snap * env1 + spring + noise) * 0.85;
	}
	return out;
}

function synthScrewTurn(rand: () => number): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.24);
	const out = new Float32Array(len);
	const clicks = [0.0, 0.068, 0.138];
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		let sample = 0;
		for (let c = 0; c < clicks.length; c++) {
			const dt = t - clicks[c];
			if (dt >= 0 && dt < 0.055) {
				const f = 540 + c * 95;
				const env = Math.exp(-dt * 95);
				const ratchet = Math.sin(2 * Math.PI * f * dt) + 0.4 * Math.sin(2 * Math.PI * f * 2.1 * dt);
				const scrape = (rand() * 2 - 1) * 0.25 * Math.exp(-dt * 120);
				sample += (ratchet * 0.36 + scrape) * env;
			}
		}
		out[i] = sample * 0.8;
	}
	return out;
}

function synthHammerThud(rand: () => number): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.22);
	const out = new Float32Array(len);
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		const pitch = 62 + 165 * Math.exp(-t * 70);
		const body = Math.sin(2 * Math.PI * pitch * t) * Math.exp(-t * 22) * 0.72;
		const wallRes = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 38) * 0.28;
		const impact = (rand() * 2 - 1) * Math.exp(-t * 135) * 0.45;
		out[i] = Math.tanh((body + wallRes + impact) * 1.15) * 0.88;
	}
	return out;
}

function synthWireSnap(rand: () => number): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.065);
	const out = new Float32Array(len);
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.exp(-t * 130);
		const ping = Math.sin(2 * Math.PI * 1650 * t) * 0.5 + Math.sin(2 * Math.PI * 2480 * t) * 0.3;
		const crisp = (rand() * 2 - 1) * Math.exp(-t * 210) * 0.4;
		out[i] = (ping * env + crisp) * 0.78;
	}
	return out;
}

function synthMultimeterBeep(): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.11);
	const out = new Float32Array(len);
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		const attack = Math.min(1, t / 0.005);
		const release = Math.min(1, Math.max(0, (0.105 - t) / 0.018));
		const tone = Math.sin(2 * Math.PI * 2048 * t) * 0.55 + Math.sin(2 * Math.PI * 4096 * t) * 0.1;
		out[i] = tone * attack * release * 0.75;
	}
	return out;
}

function synthExplosion(rand: () => number): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.65);
	const out = new Float32Array(len);
	let lp = 0;
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		const rawNoise = rand() * 2 - 1;
		const cutoff = 0.04 + 0.35 * Math.exp(-t * 12);
		lp = lp + cutoff * (rawNoise - lp);
		const boom = Math.sin(2 * Math.PI * (48 + 90 * Math.exp(-t * 25)) * t) * Math.exp(-t * 6.5) * 0.6;
		const crackle = (rand() > 0.94 ? (rand() * 2 - 1) * 0.8 : 0) * Math.exp(-t * 5);
		const arc = Math.sin(2 * Math.PI * 100 * t) * Math.exp(-t * 16) * 0.28;
		out[i] = Math.tanh((lp * Math.exp(-t * 4.5) * 1.7 + boom + crackle + arc)) * 0.9;
	}
	return out;
}

function synthElectricShock(rand: () => number): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.55);
	const out = new Float32Array(len);
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.min(1, t / 0.01) * Math.exp(-t * 3.8);
		const mains50 = Math.sin(2 * Math.PI * 50 * t) * 0.35;
		const harm100 = Math.sin(2 * Math.PI * 100 * t + 1.5 * Math.sin(2 * Math.PI * 300 * t)) * 0.45;
		const zaps = ((rand() * 2 - 1) * (0.4 + 0.6 * Math.abs(Math.sin(2 * Math.PI * 100 * t)))) * 0.55;
		out[i] = Math.tanh((mains50 + harm100 + zaps) * env * 1.4) * 0.88;
	}
	return out;
}

function synthSuccessChime(): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.95);
	const out = new Float32Array(len);
	const notes = [
		{ f: 523.25, t0: 0.0 },
		{ f: 659.25, t0: 0.09 },
		{ f: 783.99, t0: 0.18 },
		{ f: 1046.5, t0: 0.28 },
	];
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		let s = 0;
		for (const n of notes) {
			const dt = t - n.t0;
			if (dt >= 0) {
				const env = Math.min(1, dt / 0.008) * Math.exp(-dt * 4.8);
				s += (Math.sin(2 * Math.PI * n.f * dt) + 0.25 * Math.sin(2 * Math.PI * n.f * 2 * dt)) * env * 0.28;
			}
		}
		out[i] = Math.tanh(s) * 0.85;
	}
	return out;
}

function synthDoorOpen(rand: () => number): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.62);
	const out = new Float32Array(len);
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		let sample = 0;
		if (t < 0.08) {
			sample += Math.sin(2 * Math.PI * 760 * t) * Math.exp(-t * 85) * 0.45;
			sample += (rand() * 2 - 1) * Math.exp(-t * 110) * 0.35;
		}
		if (t > 0.07) {
			const ct = t - 0.07;
			const creakFreq = 195 + 45 * Math.sin(ct * 14);
			const pulse = Math.sin(2 * Math.PI * 26 * ct) > 0.1 ? 1.0 : 0.35;
			const env = Math.sin(Math.min(1, ct / 0.5) * Math.PI);
			sample += Math.sin(2 * Math.PI * creakFreq * ct) * pulse * env * 0.24;
			sample += Math.sin(2 * Math.PI * (creakFreq * 2.02) * ct) * pulse * env * 0.1;
		}
		out[i] = Math.tanh(sample * 1.1) * 0.82;
	}
	return out;
}

function synthFootstep(rand: () => number): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.12);
	const out = new Float32Array(len);
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		const wood = Math.sin(2 * Math.PI * (115 - 45 * t * 10) * t) * Math.exp(-t * 48) * 0.5;
		const scuff = (rand() * 2 - 1) * Math.exp(-t * 75) * 0.32;
		out[i] = (wood + scuff) * 0.72;
	}
	return out;
}

function synthCableTag(rand: () => number): Float32Array {
	const len = Math.floor(SAMPLE_RATE * 0.12);
	const out = new Float32Array(len);
	for (let i = 0; i < len; i++) {
		const t = i / SAMPLE_RATE;
		const zip = Math.sin(2 * Math.PI * (2100 + 800 * Math.sin(t * 180)) * t) * Math.exp(-t * 70) * 0.32;
		const click = (rand() * 2 - 1) * Math.exp(-t * 160) * 0.3;
		out[i] = (zip + click) * 0.78;
	}
	return out;
}

export function main(): void {
	const outDir = path.resolve(process.cwd(), "src/wav");
	fs.mkdirSync(outDir, { recursive: true });
	const rand = makeSeededRand(20260303);

	const clips: Array<[string, Float32Array]> = [
		["switch_on.wav", synthSwitchClick(true, rand)],
		["switch_off.wav", synthSwitchClick(false, rand)],
		["screw_turn.wav", synthScrewTurn(rand)],
		["hammer_thud.wav", synthHammerThud(rand)],
		["wire_snap.wav", synthWireSnap(rand)],
		["multimeter_beep.wav", synthMultimeterBeep()],
		["explosion.wav", synthExplosion(rand)],
		["electric_shock.wav", synthElectricShock(rand)],
		["success_chime.wav", synthSuccessChime()],
		["door_open.wav", synthDoorOpen(rand)],
		["footstep.wav", synthFootstep(rand)],
		["cable_tag.wav", synthCableTag(rand)],
	];

	for (const [name, data] of clips) {
		writeWavFile(path.join(outDir, name), data);
	}
	console.log(`Generated ${clips.length} WAV clips in ${outDir}`);
}

main();
