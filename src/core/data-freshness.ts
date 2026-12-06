import { Signal, signal, WritableSignal } from '@angular/core';

/**
 * Data older than this is shown as stale. The backend polls each service once
 * a minute, so this allows for two missed polls.
 */
export const STALE_AFTER_MILLISECONDS = 3 * 60 * 1000;

/**
 * Remembers when the data behind each widget was fetched by the backend, from
 * websocket messages and from snapshot headers on REST responses.
 */
export class DataFreshness {

    private static readonly _RECORDED_AT = new Map<string, WritableSignal<Date | null>>();

    public static record(key: string, recordedAt: Date): void {
        if (Number.isNaN(recordedAt.getTime())) {
            return;
        }

        const current = this.signalFor(key);
        const previous = current();

        if (previous === null || recordedAt.getTime() >= previous.getTime()) {
            current.set(recordedAt);
        }
    }

    public static recordedAt(key: string): Signal<Date | null> {
        return this.signalFor(key).asReadonly();
    }

    public static isStale(recordedAt: Date | null, now: number, staleAfter: number = STALE_AFTER_MILLISECONDS): boolean {
        return recordedAt !== null && now - recordedAt.getTime() > staleAfter;
    }

    public static reset(): void {
        this._RECORDED_AT.clear();
    }

    private static signalFor(key: string): WritableSignal<Date | null> {
        let value = this._RECORDED_AT.get(key);

        if (!value) {
            value = signal<Date | null>(null);
            this._RECORDED_AT.set(key, value);
        }

        return value;
    }
}
