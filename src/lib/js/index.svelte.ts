import { VFormats, Vtf } from 'vtf-js';
import { registerResourceType } from 'vtf-js/resources';

import { VKeyValuesResource } from './vtf/kv.ts';
import { VCrcResource } from './vtf/crc.ts';
import { Viewport } from './viewport.ts';

import { VFakeData } from './utils/fakedata.ts';
import { getFaceCount } from 'vtf-js/utils';
import './vtf/bcn.ts';
import './vtf/zstd.ts';
import { Targa } from './utils/tga.ts';

import CatVtf from '$lib/assets/godot-icon.vtf?url';

registerResourceType(VKeyValuesResource, VKeyValuesResource.tag);
registerResourceType(VCrcResource, VCrcResource.tag);

export const enum ExportableReturn {
	Ok = 0,
	ErrIncompatibleFormat,
	ErrCannotDecode,
	ErrUnknown,
}

export class App {
	public vtf: Vtf|undefined = $state();
	public fileName: string|undefined = $state();
	public fileSize: number|undefined = $state();
	
	constructor() {
		setTimeout(() => this.loadTestImage(), 200);
	}

	async decodeFile(file: File) {
		const buf = await file.arrayBuffer();
		try {
			return await Vtf.decode(buf, false);
		}
		catch (e) {
			console.error('Failed to decode vtf! trying just header...', e);
			const header = await Vtf.decode(buf, true);
			const data = new VFakeData(header.width,header.height, header.mipmaps, header.frames, getFaceCount(header), header.slices);
			return new Vtf(data, {
				version: header.version,
				format: header.format,
				bump_scale: header.bump_scale,
				reflectivity: header.reflectivity,
				flags: header.flags
			});
		}
	}

	async loadFromFile(file: File) {
		this.vtf = await this.decodeFile(file);
		this.fileSize = file.size;
		this.fileName = file.name;

		const vp = Viewport.currentViewport;
		if (vp) {
			vp.teardownFile();
			vp.setupFile(this.vtf);
		}
	}

	async loadTestImage() {
		const req = await fetch(CatVtf);
		const file = new File([await req.blob()], 'test_vtf');
		await this.loadFromFile(file);
	}

	canExportFileTga(): ExportableReturn {
		if (!this.vtf)
			return ExportableReturn.ErrUnknown;
		if (this.vtf.format === VFormats.BC6H || this.vtf.format === VFormats.BC7)
			return ExportableReturn.ErrCannotDecode;
		return ExportableReturn.Ok;
	}

	async exportFileTga() {
		if (!this.vtf) throw Error('whoops');
		const img = this.vtf.data.getImage(0, 0, 0, 0);
		if (!(img.data instanceof Uint8Array)) throw Error('Cannot TGAify non-uint8 image!');
		const tga = new Targa(img.convert(Uint8Array));
		const data = tga.save();

		const a = document.createElement('a');
		a.download = this.fileName!.replace(/\.vtf$/, '.tga');
		a.href = URL.createObjectURL(new Blob([data], { type: 'image/tga' }));
		a.click();
		setTimeout(() => {
			URL.revokeObjectURL(a.href);
			a.remove();
		}, 30_000);
	}
}

export const app = new App();
