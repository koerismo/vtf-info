import type { VDataCollection } from 'vtf-js';
import * as Three from 'three';

// import type { EasingFunction } from 'svelte/transition';
// import { map, type CallbackMethod } from './animTimeline.js';
// import { quartInOut } from 'svelte/easing';

import type { ViewportSliceMesh } from '../viewport.js';
import type { VCollected, VCollectedFace } from './texLoader.js';
import { getMipLayout } from './getMipLayout.js';
import { DEG2RAD } from 'three/src/math/MathUtils.js';

export interface ViewportLayout {
	setup(
		data: VDataCollection,
		meshes: VCollected<ViewportSliceMesh>,
		coords: VCollectionCoords,
	): {
		scale: number;
		offset: Three.Vector3Like;
		angle: Three.Euler;
	};
}

export interface VCollectionCoords {
	mip: number;
	frame: number;
	face: number;
	slice: number;
}


class SingleFaceLayout {
	setupHelper(data: VDataCollection, meshes: VCollected<ViewportSliceMesh>, coords: VCollectionCoords) {
		const faceCount = data.getFaceCount();
		for (let i=0; i<faceCount; i++) {
			if (!meshes.faces[i]) { console.warn('Missing face meshes for the given envmap! THIS IS AN UNIMPLEMENTED FEATURE!'); break }
			if (i === coords.face) this.setupFace(data, meshes.faces[i], coords);
			else this.clearFace(meshes.faces[i]);
		}
	}

	setupFace(data: VDataCollection, face: VCollectedFace<ViewportSliceMesh>, coords: VCollectionCoords) {
		throw 'Not implemented!';
	}

	clearFace(face: VCollectedFace<ViewportSliceMesh>) {
		for (let mipIdx = 0; mipIdx < face.mips.length; mipIdx++) {
			const mip = face.mips[mipIdx];
			for (const slice of mip.slices) {
				slice.visible = false;
			}
		}
	}
}

export class StandardViewportLayout
	extends SingleFaceLayout
	implements ViewportLayout
{
	setup(
		data: VDataCollection,
		meshes: VCollected<ViewportSliceMesh>,
		coords: VCollectionCoords,
	) {

		this.setupHelper(data, meshes, coords);
		return {
			scale: 1 / Math.max.apply(null, data.getSize()),
			offset: new Three.Vector3(0, 0, 0),
			angle: new Three.Euler(0, 0, 0),
		};
	}

	setupFace(data: VDataCollection, face: VCollectedFace<ViewportSliceMesh>, coords: VCollectionCoords) {
		for (let mipIdx = 0; mipIdx < face.mips.length; mipIdx++) {
			const mip = face.mips[mipIdx];

			for (let sliceIdx = 0; sliceIdx < mip.slices.length; sliceIdx++) {
				const slice = mip.slices[sliceIdx];

				slice.visible = (coords.slice === sliceIdx) && (mipIdx === 0);
				slice.position.set(0, 0, 0);
				slice.matrixWorldNeedsUpdate = true;
			}
		}
	}
}

export class MipsViewportLayout
	extends SingleFaceLayout
	implements ViewportLayout
{
	setup(
		data: VDataCollection,
		meshes: VCollected<ViewportSliceMesh>,
		coords: VCollectionCoords,
	) {
		this.setupHelper(data, meshes, coords);
		const [width, height] = data.getSize();

		return {
			scale: 1 / Math.max(width * 1.5, height),
			offset: new Three.Vector3(width * -0.25, 0),
			angle: new Three.Euler(0, 0, 0),
		}
	}

	setupFace(data: VDataCollection, face: VCollectedFace<ViewportSliceMesh>, coords: VCollectionCoords) {
		const [width, height] = data.getSize();
		const positions = getMipLayout(
			width,
			height,
			data.getMipmapCount(),
			4,
		);

		for (let mipIdx = 0; mipIdx < face.mips.length; mipIdx++) {
			const mip = face.mips[mipIdx];
			const pos = positions[mipIdx].getCenter();

			for (let sliceIdx = 0; sliceIdx < mip.slices.length; sliceIdx++) {
				const slice = mip.slices[sliceIdx];
				slice.visible = (coords.slice === sliceIdx);
				slice.position.set(pos.x - width / 2, height - pos.y - height / 2, 0);
				slice.scale.set(1, 1, 1);
			}
		}
	}
}

export class SlicesViewportLayout
	extends SingleFaceLayout
	implements ViewportLayout
{
	setup(
		data: VDataCollection,
		meshes: VCollected<ViewportSliceMesh>,
		coords: VCollectionCoords,
	): {
		scale: number;
		offset: Three.Vector3Like;
		angle: Three.Euler;
	} {
		this.setupHelper(data, meshes, coords);
		return {
			scale: 0.9 / Math.max.apply(null, data.getSize()),
			offset: new Three.Vector3(0, 0, 0),
			angle: new Three.Euler(-20 * DEG2RAD, 30 * DEG2RAD, 0.0, 'YXZ'),
		}
	}

	/*
		const count = slices.length;
		const spacing = Math.min(0.15, 1.5 / count);
		const startZ = (count-1) / 2 * spacing;

		for (let i=0; i<count; i++) {
			const tint = remap(i, 0, count, 0.15, 0.4) ** 2.2;
			const mat = this.makeSliceMaterial(slices[i], flags, tint);
			const plane = this.makeSlicePlane(startZ + i * -spacing, aspect, mat);
			this.slicePlanes.push(plane);
		}
	*/

	setupFace(
		data: VDataCollection,
		face: VCollectedFace<ViewportSliceMesh>,
		coords: VCollectionCoords,
	): void {
		const sliceCount = data.getSliceCount();
		const spacing = Math.min(0.15, 1.5 / sliceCount) * Math.min(...data.getSize());
		const startZ = (sliceCount - 1) / 2 * spacing;

		for (let mipIdx = 0; mipIdx < face.mips.length; mipIdx++) {
			const mip = face.mips[mipIdx];

			for (let sliceIdx = 0; sliceIdx < mip.slices.length; sliceIdx++) {
				const slice = mip.slices[sliceIdx];
				const visible = (mipIdx === coords.mip);

				slice.visible = visible;
				if (!visible) continue;
	
				
				slice.position.set(0, 0, startZ - sliceIdx * spacing);
				slice.matrixWorldNeedsUpdate = true;
			}
		}
	}
}