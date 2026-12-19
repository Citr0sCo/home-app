import { DataFreshness, describeAge } from './data-freshness';

describe('DataFreshness', () => {

    beforeEach(() => DataFreshness.reset());

    it('keeps the newest time recorded for a key', () => {
        DataFreshness.record('key', new Date('2026-12-06T12:00:10Z'));
        DataFreshness.record('key', new Date('2026-12-06T12:00:00Z'));

        expect(DataFreshness.recordedAt('key')()).toEqual(new Date('2026-12-06T12:00:10Z'));
    });

    it('ignores invalid dates', () => {
        DataFreshness.record('key', new Date('not a date'));

        expect(DataFreshness.recordedAt('key')()).toBeNull();
    });

    it('treats data as stale only after the threshold', () => {
        const recordedAt = new Date('2026-12-06T12:00:00Z');

        expect(DataFreshness.isStale(null, recordedAt.getTime() + 600000)).toBe(false);
        expect(DataFreshness.isStale(recordedAt, recordedAt.getTime() + 180000)).toBe(false);
        expect(DataFreshness.isStale(recordedAt, recordedAt.getTime() + 180001)).toBe(true);
    });
});

describe('describeAge', () => {
    const recordedAt = new Date('2026-12-06T12:00:00Z');
    const after = (seconds: number): number => recordedAt.getTime() + seconds * 1000;

    it('describes how long ago the data was recorded', () => {
        expect(describeAge(recordedAt, after(3))).toBe('just now');
        expect(describeAge(recordedAt, after(45))).toBe('45 seconds ago');
        expect(describeAge(recordedAt, after(60))).toBe('1 minute ago');
        expect(describeAge(recordedAt, after(3 * 60 + 20))).toBe('3 minutes ago');
        expect(describeAge(recordedAt, after(2 * 3600))).toBe('2 hours ago');
        expect(describeAge(recordedAt, after(3 * 86400))).toBe('3 days ago');
    });

    it('treats a time slightly in the future as just now', () => {
        expect(describeAge(recordedAt, after(-5))).toBe('just now');
    });
});
