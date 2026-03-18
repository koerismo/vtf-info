import { Vector3, type Vector3Like } from 'three';

export function lerpf(f: number, a: number, b: number): number {
	return a * (1 - f) + b * f;
}

interface WritableVector3Like {
	x: number;
	y: number;
	z: number;
}

type AnyVector3Like = Vector3Like | WritableVector3Like;

export function lerpv<T extends WritableVector3Like>(
	f: number,
	a: AnyVector3Like,
	b: AnyVector3Like,
	out?: T | Vector3,
): T | Vector3 {
	out ??= new Vector3();
	const q = 1 - f;
	out.x = a.x * q + b.x * f;
	out.y = a.y * q + b.y * f;
	out.z = a.z * q + b.z * f;
	return out;
}
