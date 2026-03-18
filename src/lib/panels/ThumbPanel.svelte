<script lang='ts'>
	import Panel from '$lib/components/Panel.svelte';
	import { getVImageDataUrl } from '$lib/js/utils/canvas';
	import { VImageData, type Vtf } from 'vtf-js';

	const { vtf }: { vtf: Vtf } = $props();
	const image = $derived(vtf.thumb!.image ?? VImageData.blank(0, 0, Uint8Array));
	const imageUrl = $derived(getVImageDataUrl(image, false));
</script>

<Panel title='vtf &rarr; thumbnail'>
	<div class="pgrid">
		<div class="pgrid-row">
			<span>size</span>
			<span class="thumb">
				{image.width} x {image.height}
			</span>
		</div>
		{#if imageUrl}
		<div class="pgrid-row">
			<span>preview</span>
			<span class="thumb">
				<img src={imageUrl} alt="Extracted vtf thumbnail." />
			</span>
		</div>
		{/if}
	</div>
</Panel>

<style>
	span.thumb {
		display: flex;

		img {
			height: 20px;
			max-width: 160px;
			image-rendering: pixelated;
		}
	}
</style>
