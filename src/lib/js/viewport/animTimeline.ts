export type CallbackMethod = ((time: number) => void) & { post?(): void };

export interface TimelineEvent {
	startTime: number;
	endTime: number;
	func: CallbackMethod;
}

export function map(x: number, a: number, y: number) {
	return a + x * (y - a);
}

export function saturate(x: number) {
	return x < 0 ? 0 : x > 1 ? 1 : x;
}

export class Timeline {
	protected events: TimelineEvent[] = [];
	protected running = false;
	protected startNow = 0;			// Current-date millis
	protected lastFrameTime = 0;	// Timeline seconds
	protected maxTime = 0;			// Timeline seconds
	protected cursorTime = 0;		// Timeline seconds

	at(seconds: number) {
		this.cursorTime = seconds;
		return this;
	}

	wait(seconds: number) {
		this.cursorTime += seconds;
		return this;
	}

	stagger(staggerAmount: number, ...adds: { length: number, delay?: number, cb: CallbackMethod }[]) {
		for (let i=0; i<adds.length; i++) {
			const add = adds[i];
			this.add({ length: add.length, delay: (add.delay ?? 0) + staggerAmount * i }, add.cb);
		}
		return this;
	}

	add({ length, delay }: { length?: number, delay?: number }, cb: CallbackMethod) {
		delay ??= 0;
		length ??= 0;
		if (length < 0) throw 'whoops';
		return this._event(this.cursorTime + delay, this.cursorTime + length + delay, cb);
	}

	clear(forceToEnd: boolean=true) {
		this.stop(forceToEnd);
		this.running = false;
		this.events.length = 0;
	}

	_event(startTime: number, endTime: number, func: (time: number) => void) {
		return this._add_event({
			startTime,
			endTime,
			func
		});
	}

	protected _add_event(t: TimelineEvent) {
		this.events.push(t);
		this.maxTime = Math.max(this.maxTime, t.endTime);
		return this;
	}

	start() {
		this.startNow = Date.now();
		this.lastFrameTime = -1;
		this.running = true;
	}

	stop(forceToEnd=false) {
		this.running = false;

		if (forceToEnd) {
			const cmpTime = this.lastFrameTime;
			for (const track of this.events) {
				if (cmpTime > track.endTime) continue;
				track.func(1);
				track.func.post?.();
			}
		}
	}

	/** @returns Returns true if any updates were made, otherwise false. */
	frame(): boolean {
		if (!this.running) return false;

		const time = (Date.now() - this.startNow) / 1000;
		if (this.lastFrameTime > this.maxTime) { this.running = false; return false; }

		let hit = false;
		for (let i=0; i<this.events.length; i++) {
			const track = this.events[i];
			if (time < track.startTime || this.lastFrameTime > track.endTime) continue;

			const trackTime = (time - track.startTime) / (track.endTime - track.startTime);
			track.func(saturate(trackTime));

			if (time >= track.endTime) {
				track.func.post?.();
			}

			hit = true;
		}
		this.lastFrameTime = time;
		return hit;
	}
}
