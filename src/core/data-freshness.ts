import { Signal, signal, WritableSignal } from '@angular/core';

/**
 * Data older than this is shown as stale. The backend polls each service once
 * a minute, so this allows for two missed polls.
 */
export const STALE_AFTER_MILLISECONDS = 3 * 60 * 1000;

/** "just now", "45 seconds ago", "3 minutes ago", "2 hours ago". */
export const describeAge = (recordedAt: Date, now: number): string => {
    const seconds = Math.max(0, Math.floor((now - recordedAt.getTime()) / 1000));
    const plural = (value: number, unit: string): string => `${value} ${unit}${value === 1 ? '' : 's'} ago`;

    if (seconds < 10) {
        return 'just now';
    }
    if (seconds < 60) {
        return plural(seconds, 'second');
    }
    if (seconds < 3600) {
        return plural(Math.floor(seconds / 60), 'minute');
    }
    if (seconds < 86400) {
        return plural(Math.floor(seconds / 3600), 'hour');
    }

    return plural(Math.floor(seconds / 86400), 'day');
};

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
